import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request, RequestHandler, Response } from 'express';
import prisma from '../config/db';
import { jwtSecret } from '../config/auth';
import { integerEnv } from '../config/integerEnv';

export const trustedAuthProxies = (process.env.AUTH_TRUST_PROXY ?? '').split(',').map(value => value.trim()).filter(Boolean);
for (const proxy of trustedAuthProxies) {
  const [address, prefix, extra] = proxy.split('/');
  const family = isIP(address);
  if (!family || extra !== undefined ||
      (prefix !== undefined && (!/^\d+$/.test(prefix) || Number(prefix) < 1 || Number(prefix) > (family === 4 ? 32 : 128)))) {
    throw new Error('AUTH_TRUST_PROXY must contain explicit proxy IP addresses or CIDR ranges');
  }
}

function policy(name: string, max: number, window: number) {
  return {
    max: integerEnv(`AUTH_${name}_MAX`, max, 1, 100_000),
    windowSeconds: integerEnv(`AUTH_${name}_WINDOW_SECONDS`, window, 1, 86_400),
  };
}

const policies = {
  loginNetwork: policy('LOGIN_IP', 120, 300),
  loginPair: policy('LOGIN_PAIR', 8, 300),
  loginAccount: policy('LOGIN_ACCOUNT', 40, 300),
  refreshNetwork: policy('REFRESH_IP', 120, 60),
  refreshSession: policy('REFRESH_SESSION', 30, 60),
  profile: policy('ME_IP', 300, 60),
  logout: policy('LOGOUT_IP', 120, 60),
  password: policy('PASSWORD_IP', 30, 300),
  setup: policy('SETUP_IP', 10, 300),
};

type Scope = keyof typeof policies;
type Reservation = { key: string; expiresAt: Date };
let nextCleanup = 0;

function clientNetwork(req: Request) {
  const ip = (req.ip ?? req.socket.remoteAddress ?? '').split('%')[0];
  if (isIP(ip) !== 6) return ip || 'unknown';
  const canonical = new URL(`http://[${ip}]`).hostname.slice(1, -1);
  if (canonical.startsWith('::ffff:')) {
    const bytes = canonical.slice('::ffff:'.length).split(':').map(part => Number.parseInt(part, 16));
    return bytes.flatMap(word => [word >> 8, word & 255]).join('.');
  }
  const [left, right] = canonical.split('::');
  const leading = left ? left.split(':') : [];
  const trailing = right ? right.split(':') : [];
  const groups = right === undefined ? leading : [...leading, ...Array(8 - leading.length - trailing.length).fill('0'), ...trailing];
  return `${groups.slice(0, 4).join(':')}::/64`;
}

function cleanupExpired() {
  if (Date.now() < nextCleanup) return;
  nextCleanup = Date.now() + 60_000;
  void prisma.authRateLimit.deleteMany({ where: { expires_at: { lte: new Date() } } })
    .catch(error => console.error('Failed to clear expired authentication counters', error));
}

async function reserve(scope: Scope, identity: string): Promise<Reservation | number> {
  cleanupExpired();
  const key = createHmac('sha256', jwtSecret).update(JSON.stringify([scope, identity])).digest('hex');
  const { max, windowSeconds } = policies[scope];
  // Use the database clock and reserve before authentication to cap concurrent attempts.
  const [row] = await prisma.$queryRaw<{ expires_at: Date }[]>`
    INSERT INTO "AuthRateLimit" ("key", "hits", "expires_at")
    VALUES (${key}, 1, timezone('UTC', statement_timestamp()) + ${windowSeconds} * interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "hits" = CASE WHEN "AuthRateLimit"."expires_at" <= timezone('UTC', statement_timestamp())
                    THEN 1 ELSE "AuthRateLimit"."hits" + 1 END,
      "expires_at" = CASE WHEN "AuthRateLimit"."expires_at" <= timezone('UTC', statement_timestamp())
                          THEN EXCLUDED."expires_at" ELSE "AuthRateLimit"."expires_at" END
    WHERE "AuthRateLimit"."hits" < ${max} OR "AuthRateLimit"."expires_at" <= timezone('UTC', statement_timestamp())
    RETURNING "expires_at"
  `;
  if (row) return { key, expiresAt: row.expires_at };
  const [blocked] = await prisma.$queryRaw<{ seconds: number }[]>`
    SELECT GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("expires_at" - timezone('UTC', statement_timestamp())))))::int AS seconds
    FROM "AuthRateLimit" WHERE "key" = ${key}
  `;
  return blocked?.seconds ?? 1;
}

function sendRateLimit(res: Response, seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  const wait = seconds < 60 ? `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`
    : `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  res.set('Retry-After', String(seconds)).status(429).json({
    error: `Too many authentication requests. Please try again in ${wait}.`,
    code: 'AUTH_RATE_LIMITED',
    retryAfter: seconds,
  });
}

async function release(reservation: Reservation) {
  await prisma.authRateLimit.updateMany({
    where: { key: reservation.key, expires_at: reservation.expiresAt, hits: { gt: 0 } },
    data: { hits: { decrement: 1 } },
  });
}

const loginRefunds = new WeakMap<Response, () => Promise<void>>();

export async function refundSuccessfulLogin(res: Response) {
  await loginRefunds.get(res)?.();
}

export function limitAuth(scope: Scope, identity: (req: Request) => string | undefined | Promise<string | undefined> = clientNetwork): RequestHandler {
  return async (req, res, next) => {
    const value = await identity(req);
    if (value !== undefined) {
      const result = await reserve(scope, value);
      if (typeof result === 'number') {
        sendRateLimit(res, result);
        return;
      }
    }
    next();
  };
}

export const limitLoginFailures: RequestHandler = async (req, res, next) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  if (!username || username.length > 256) {
    next();
    return;
  }
  const pair = await reserve('loginPair', JSON.stringify([clientNetwork(req), username]));
  if (typeof pair === 'number') {
    sendRateLimit(res, pair);
    return;
  }
  let account: Reservation | number;
  try {
    account = await reserve('loginAccount', username);
  } catch (error) {
    await release(pair);
    throw error;
  }
  if (typeof account === 'number') {
    await release(pair);
    sendRateLimit(res, account);
    return;
  }
  const refund = async () => {
    loginRefunds.delete(res);
    await Promise.all([release(pair), release(account)]).catch(error => {
      console.error('Failed to release authentication counters', error);
    });
  };
  loginRefunds.set(res, refund);
  res.once('finish', () => {
    if (res.statusCode !== 401 && res.statusCode !== 403) void loginRefunds.get(res)?.();
  });
  next();
};
