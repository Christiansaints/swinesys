import 'dotenv/config';
import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

test('authentication routes enforce quotas and preserve refresh rotation and reuse detection', async t => {
  const databaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'Set TEST_DATABASE_URL or DATABASE_URL to run the PostgreSQL integration test');

  const schema = `auth_test_${randomBytes(8).toString('hex')}`;
  const isolatedUrl = new URL(databaseUrl);
  isolatedUrl.searchParams.set('schema', schema);
  const admin = new PrismaClient({ datasourceUrl: databaseUrl });
  t.after(() => admin.$disconnect());
  await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  t.after(() => admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`));
  const fixture = new PrismaClient({ datasourceUrl: isolatedUrl.toString() });
  t.after(() => fixture.$disconnect());
  await fixture.$executeRaw`
    CREATE TABLE "User" (
      id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL, username TEXT NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL, phone_number TEXT, address TEXT,
      profile_image TEXT, account_status TEXT NOT NULL, created_at TIMESTAMP NOT NULL,
      updated_at TIMESTAMP NOT NULL
    )
  `;
  const migration = spawnSync(process.execPath, [
    require.resolve('prisma/build/index.js'), 'db', 'execute',
    '--file', 'prisma/refresh-sessions.sql', '--url', isolatedUrl.toString(),
  ], { encoding: 'utf8' });
  assert.equal(migration.status, 0, 'Refresh session SQL must apply to an existing database');
  const featureMigration = spawnSync(process.execPath, [
    require.resolve('prisma/build/index.js'), 'db', 'execute',
    '--file', 'prisma/auth-limits-batch-health.sql', '--url', isolatedUrl.toString(),
  ], { encoding: 'utf8' });
  assert.equal(featureMigration.status, 0, 'Rate limit and prediction SQL must apply to an existing database');

  const browserOrigin = 'https://app.example.test';
  const signingKey = randomBytes(32).toString('hex');
  process.env.DATABASE_URL = isolatedUrl.toString();
  process.env.FRONTEND_ORIGINS = browserOrigin;
  process.env.NODE_ENV = 'production';
  process.env.JWT_SECRET = signingKey;
  process.env.AUTH_TRUST_PROXY = '';
  process.env.AUTH_LOGIN_PAIR_MAX = '4';
  process.env.AUTH_REFRESH_SESSION_MAX = '2';
  process.env.AUTH_LOGOUT_IP_MAX = '2';
  process.env.AUTH_ME_IP_MAX = '20';
  const { default: app } = await import('../src/app');
  const { default: db } = await import('../src/config/db');
  t.after(() => db.$disconnect());
  await db.user.create({
    data: {
      username: 'rotation-test',
      password_hash: await bcrypt.hash('test-password', 4),
      full_name: 'Rotation Test',
      email: 'rotation@example.test',
      role: 'STAFF',
    },
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  function auth(
    path: string,
    { cookie, token, body, origin = browserOrigin, forwardedFor }:
      { cookie?: string; token?: string; body?: object; origin?: string; forwardedFor?: string } = {},
  ) {
    const headers = new Headers({ Origin: origin });
    if (cookie) headers.set('Cookie', cookie);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (body) headers.set('Content-Type', 'application/json');
    if (forwardedFor) headers.set('X-Forwarded-For', forwardedFor);
    return fetch(`http://127.0.0.1:${address.port}/api/auth/${path}`, {
      method: path === 'me' ? 'GET' : 'POST',
      headers,
      body: body && JSON.stringify(body),
    });
  }

  function getCookie(response: Response) {
    const header = response.headers.get('set-cookie');
    assert.ok(header);
    assert.match(header, /^__Host-swinesys-refresh=/);
    assert.match(header, /; HttpOnly/);
    assert.match(header, /; Secure/);
    assert.match(header, /; SameSite=Strict/);
    assert.match(header, /; Path=\/;/);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return header.split(';')[0];
  }

  async function login() {
    const response = await auth('login', { body: { username: 'rotation-test', password: 'test-password' } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), browserOrigin);
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
    return { cookie: getCookie(response), expires: response.headers.get('set-cookie')?.match(/Expires=[^;]+/)?.[0],
      ...await response.json() };
  }

  const first = await login();
  const independent = await login();
  const claims = jwt.decode(first.token);
  assert.ok(claims && typeof claims !== 'string' && claims.exp && claims.iat);
  assert.equal(claims.exp - claims.iat, 900);
  const expiredAccess = jwt.sign(
    { sid: first.sessionId, id: first.user.id, exp: Math.floor(Date.now() / 1000) - 1 },
    signingKey,
  );
  assert.equal((await auth('me', { token: expiredAccess })).status, 401);
  assert.equal((await auth('refresh', { cookie: first.cookie, origin: 'https://unknown.example.test' })).status, 403);

  const refresh = await auth('refresh', first);
  assert.equal(refresh.status, 200);
  const rotated = { cookie: getCookie(refresh), ...await refresh.json() };
  assert.equal(rotated.sessionId, first.sessionId);
  assert.notEqual(rotated.cookie, first.cookie);
  assert.ok(first.expires);
  assert.equal(refresh.headers.get('set-cookie')?.match(/Expires=[^;]+/)?.[0], first.expires);
  const tokens = await db.refreshToken.findMany({ where: { session_id: first.sessionId } });
  assert.equal(tokens.length, 2);
  assert.equal(tokens.filter(token => token.used_at).length, 1);
  assert.ok(tokens.every(token => /^[a-f0-9]{64}$/.test(token.token_hash)));
  assert.equal((await auth('me', rotated)).status, 200);

  assert.equal((await auth('refresh', first)).status, 401);
  assert.equal((await auth('refresh', rotated)).status, 401);
  assert.equal((await auth('me', first)).status, 401);
  assert.equal((await auth('me', rotated)).status, 401);
  assert.equal((await auth('me', independent)).status, 200);

  const concurrent = await login();
  const attempts = await Promise.all([auth('refresh', concurrent), auth('refresh', concurrent)]);
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 401]);
  const winner = attempts.find(response => response.ok)!;
  assert.equal((await auth('me', await winner.json())).status, 401);

  const expired = await login();
  await db.refreshSession.update({ where: { id: expired.sessionId }, data: { expires_at: new Date(0) } });
  assert.equal((await auth('refresh', expired)).status, 401);
  assert.equal((await auth('me', expired)).status, 401);

  const logout = await auth('logout', independent);
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie') ?? '', /Expires=Thu, 01 Jan 1970/);
  assert.equal((await auth('me', independent)).status, 401);
  assert.equal((await auth('refresh', independent)).status, 401);

  const limited = await login();
  const onceRotated = await auth('refresh', limited);
  assert.equal(onceRotated.status, 200);
  const twiceRotated = await auth('refresh', { cookie: getCookie(onceRotated) });
  assert.equal(twiceRotated.status, 200);
  const current = { cookie: getCookie(twiceRotated), ...await twiceRotated.json() };
  const throttled = await auth('refresh', current);
  assert.equal(throttled.status, 429);
  assert.equal(throttled.headers.get('set-cookie'), null);
  assert.equal((await auth('me', current)).status, 200);
  assert.equal((await auth('refresh', limited)).status, 401);
  assert.equal((await auth('me', current)).status, 401);

  const badCredentials = {
    username: 'rotation-test',
    password: 'wrong-password',
  };
  const attemptsAtLogin = await Promise.all(
    Array.from({ length: 6 }, (_, index) => auth('login', {
      body: { ...badCredentials, username: index % 2 ? badCredentials.username.toUpperCase() : badCredentials.username },
      forwardedFor: `192.0.2.${index + 1}`,
    })),
  );
  assert.deepEqual(attemptsAtLogin.map(response => response.status).sort(), [401, 401, 401, 401, 429, 429]);
  const overLimit = attemptsAtLogin.find(response => response.status === 429)!;
  const retryAfter = Number(overLimit.headers.get('retry-after'));
  assert.ok(retryAfter > 0 && retryAfter <= 300);
  assert.equal(overLimit.headers.get('cache-control'), 'no-store');
  assert.equal((await overLimit.json()).retryAfter, retryAfter);
  await db.user.create({
    data: {
      username: 'another-account',
      password_hash: await bcrypt.hash('another-password', 4),
      full_name: 'Another Account',
      email: 'another@example.test',
      role: 'STAFF',
    },
  });
  assert.equal((await auth('login', { body: { username: 'another-account', password: 'another-password' } })).status, 200);
  assert.equal((await auth('setup')).status, 404);
  assert.equal((await auth('logout')).status, 200);
  assert.equal((await auth('logout')).status, 429);

  await db.authRateLimit.updateMany({ data: { expires_at: new Date(0) } });
  const recovered = await login();
  assert.equal((await auth('me', recovered)).status, 200);
  const profiles = await Promise.all(Array.from({ length: 20 }, () => auth('me', recovered)));
  assert.equal(profiles.filter(response => response.status === 200).length, 19);
  assert.equal(profiles.filter(response => response.status === 429).length, 1);
});
