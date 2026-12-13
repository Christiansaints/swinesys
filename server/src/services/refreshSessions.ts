import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Prisma, type RefreshSession, type User } from '@prisma/client';
import jwt from 'jsonwebtoken';
import prisma from '../config/db';
import { jwtSecret } from '../config/auth';

const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const accessLifetimeSeconds = 15 * 60;

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function findCurrentRefreshSessionId(secret: string) {
  const refresh = await prisma.refreshToken.findUnique({
    where: { token_hash: hashToken(secret) },
    select: { session_id: true, used_at: true },
  });
  // A spent token still needs to reach rotation's reuse detection.
  return refresh && !refresh.used_at ? refresh.session_id : undefined;
}

function newToken() {
  const secret = randomBytes(32).toString('base64url');
  return { secret, token_hash: hashToken(secret) };
}

function credentials(session: RefreshSession, user: Pick<User, 'id' | 'username' | 'role'>, secret: string) {
  const remainingSeconds = Math.max(0, Math.floor((session.expires_at.getTime() - Date.now()) / 1000));
  return {
    token: jwt.sign(
      { id: user.id, username: user.username, role: user.role, sid: session.id },
      jwtSecret,
      { algorithm: 'HS256', expiresIn: Math.min(accessLifetimeSeconds, remainingSeconds), jwtid: randomUUID() },
    ),
    sessionId: session.id,
    secret,
    expiresAt: session.expires_at,
  };
}

async function revokeSession(tx: Prisma.TransactionClient, id: string, now: Date) {
  await tx.refreshSession.updateMany({ where: { id, revoked_at: null }, data: { revoked_at: now } });
}

export async function createRefreshSession(user: User, previousSecret?: string) {
  return prisma.$transaction(async tx => {
    const [current] = await tx.$queryRaw<Pick<User, 'password_hash' | 'account_status'>[]>`
      SELECT "password_hash", "account_status" FROM "User" WHERE "id" = ${user.id} FOR UPDATE
    `;
    if (current?.account_status !== 'ACTIVE' || current.password_hash !== user.password_hash) return null;
    const now = new Date();
    await tx.refreshSession.deleteMany({ where: { user_id: user.id, expires_at: { lte: now } } });
    if (previousSecret) {
      const previous = await tx.refreshToken.findUnique({ where: { token_hash: hashToken(previousSecret) } });
      if (previous) await revokeSession(tx, previous.session_id, now);
    }

    const refresh = newToken();
    const session = await tx.refreshSession.create({
      data: {
        user_id: user.id,
        expires_at: new Date(now.getTime() + sessionLifetime),
        tokens: { create: { token_hash: refresh.token_hash } },
      },
    });
    return credentials(session, user, refresh.secret);
  });
}

export async function rotateRefreshToken(secret: string) {
  const tokenHash = hashToken(secret);
  return prisma.$transaction(async tx => {
    // Serialize refreshes and revocation on the session row across server instances.
    const [session] = await tx.$queryRaw<RefreshSession[]>`
      SELECT s.* FROM "RefreshSession" s
      JOIN "RefreshToken" t ON t."session_id" = s."id"
      WHERE t."token_hash" = ${tokenHash}
      FOR UPDATE OF s
    `;

    const now = new Date();
    if (!session || session.revoked_at || session.expires_at <= now) return null;

    // Read token state after locking so a concurrent rotation's commit is visible.
    const refresh = await tx.refreshToken.findUniqueOrThrow({ where: { token_hash: tokenHash } });
    const user = await tx.user.findUnique({ where: { id: session.user_id } });
    if (refresh.used_at || user?.account_status !== 'ACTIVE') {
      await revokeSession(tx, session.id, now);
      return null;
    }

    const next = newToken();
    await tx.refreshToken.update({ where: { token_hash: tokenHash }, data: { used_at: now } });
    await tx.refreshToken.create({ data: { token_hash: next.token_hash, session_id: session.id } });
    return credentials(session, user, next.secret);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

export async function revokeRefreshSession(secret: string, expectedSessionId?: string) {
  return prisma.$transaction(async tx => {
    const refresh = await tx.refreshToken.findUnique({ where: { token_hash: hashToken(secret) } });
    if (refresh && expectedSessionId && refresh.session_id !== expectedSessionId) return false;
    if (refresh) await revokeSession(tx, refresh.session_id, new Date());
    return true;
  });
}
