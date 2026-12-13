import 'dotenv/config';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { parseBreedingCycles } from '../../src/lib/breedingConfig';
import { syncOfflineEntries, type OfflineEntry } from '../../src/lib/offlineEntries';

test('offline queue replays one account in order and retains entries that need review or retry', async () => {
  const entry = (id: string, ownerId: string, createdAt: number): OfflineEntry =>
    ({ id, ownerId, createdAt, path: '/health', data: {} });
  const entries = new Map([
    ['retry', entry('retry', 'staff-a', 3)],
    ['done', entry('done', 'staff-a', 1)],
    ['review', entry('review', 'staff-a', 2)],
    ['other', entry('other', 'staff-b', 0)],
  ]);
  const storage = {
    list: async (ownerId?: string) => [...entries.values()].filter(row => row.ownerId === ownerId),
    save: async (row: OfflineEntry) => { entries.set(row.id, row); return row.id; },
    remove: async (id: string) => { entries.delete(id); },
  };
  const attempted: string[] = [];
  const complete = await syncOfflineEntries('staff-a', async ({ id }) => {
    attempted.push(id);
    return id === 'done' ? 204 : id === 'review' ? 409 : 503;
  }, storage);
  assert.equal(complete, false);
  assert.deepEqual(attempted, ['done', 'review', 'retry']);
  assert.equal(entries.has('done'), false);
  assert.equal(entries.get('review')?.review, true);
  assert.equal(entries.has('other'), true);
  assert.equal(await syncOfflineEntries('staff-a', async ({ id }) => {
    assert.equal(id, 'retry');
    return 201;
  }, storage), true);
  assert.deepEqual([...entries.keys()], ['review', 'other']);
});

test('settings and animal records save, malformed input is handled, and passwords can be changed', async t => {
  const databaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(databaseUrl);
  const schema = `system_test_${randomBytes(8).toString('hex')}`;
  const isolatedUrl = new URL(databaseUrl);
  isolatedUrl.searchParams.set('schema', schema);
  const admin = new PrismaClient({ datasourceUrl: databaseUrl });
  await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  t.after(async () => {
    try {
      await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await admin.$disconnect();
    }
  });

  const migration = spawnSync(process.execPath, [
    require.resolve('prisma/build/index.js'), 'migrate', 'deploy',
  ], { env: { ...process.env, DATABASE_URL: isolatedUrl.toString() } });
  assert.equal(migration.status, 0, 'Prisma must initialize the isolated test schema');
  process.env.DATABASE_URL = isolatedUrl.toString();
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.BATCH_HEALTH_LSTM_URL = '';
  process.env.BATCH_HEALTH_THRESHOLDS = '';

  const { default: app } = await import('../src/app');
  const { default: db } = await import('../src/config/db');
  t.after(() => db.$disconnect());
  await db.user.create({
    data: {
      username: 'system-test', full_name: 'System Test', email: 'system@example.test', role: 'ADMIN',
      password_hash: await bcrypt.hash('original-password', 4),
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}/api`;
  assert.equal((await fetch(`http://127.0.0.1:${address.port}/healthz`)).status, 200);

  async function login(password: string) {
    return fetch(`${base}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'system-test', password }),
    });
  }

  const malformed = await fetch(`${base}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: 'The request could not be read. Check that it contains valid JSON.' });

  const loginResponse = await login('original-password');
  assert.equal(loginResponse.status, 200);
  const { token } = await loginResponse.json();
  const formerCookie = loginResponse.headers.get('set-cookie')?.split(';')[0];
  assert.ok(formerCookie);
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  async function request(path: string, status: number, method = 'GET', body?: object) {
    const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
    assert.equal(response.status, status, `${method} ${path}`);
    return status === 204 ? undefined : response.json();
  }

  assert.equal(await request('/settings', 200), null);
  assert.equal((await request('/settings', 200, 'PUT', { farmName: 'Test Farm', farmCapacity: 0 })).farmName, 'Test Farm');
  const cycles = parseBreedingCycles('[{"id":"maturity","days":"invalid"},{"id":"weaning","days":45}]');
  assert.deepEqual(cycles.map(row => row.days), ['50', '45', '150', '114']);
  await request('/settings', 200, 'PUT', { notifSales: true, breedingCycleConfig: JSON.stringify(cycles) });
  await request('/settings', 400, 'PUT', { breedingCycleConfig: 'invalid' });
  const saved = await request('/settings', 200);
  assert.equal(saved.farmCapacity, 0);
  assert.equal(saved.notifSales, true);
  assert.deepEqual(JSON.parse(saved.breedingCycleConfig), cycles);

  const [sow, boar, otherSow] = await Promise.all([
    request('/breeding-stock', 201, 'POST', { pig_id: 'CLIENT-SOW', breed: 'Test', gender: 'SOW', birth_date: '2025-01-01' }),
    request('/breeding-stock', 201, 'POST', { breed: 'Test', gender: 'BOAR', birth_date: '2025-01-01' }),
    request('/breeding-stock', 201, 'POST', { breed: 'Test', gender: 'SOW', birth_date: '2025-01-01' }),
  ]);
  assert.match(sow.pig_id, /^SOW-[A-F0-9]{12}$/);
  assert.match(boar.pig_id, /^BOAR-[A-F0-9]{12}$/);
  assert.notEqual(sow.pig_id, otherSow.pig_id);
  const editedSow = await request(`/breeding-stock/${sow.id}`, 200, 'PUT', { pig_id: 'CLIENT-RENAME', notes: 'Updated' });
  assert.equal(editedSow.pig_id, sow.pig_id);
  const treatment = await request('/health', 201, 'POST', { administered_to: sow.pig_id, medication: 'Test' });
  assert.equal(treatment.pig_id, sow.id);
  await request(`/health/${treatment.id}`, 204, 'DELETE');
  const submissionId = '7e8814ef-b535-4ece-95c7-99e30a34a764';
  const offlineRequest = (medication: string) => fetch(base + '/health', {
    method: 'POST',
    headers: { ...headers, 'Idempotency-Key': submissionId },
    body: JSON.stringify({ administered_to: sow.pig_id, medication }),
  });
  const sent = await offlineRequest('Offline fixture');
  assert.equal(sent.status, 201);
  const { id: syncedTreatment } = await sent.json();
  for (let i = 0; i < 20; i++) {
    const receipt = await db.offlineSubmission.findUnique({ where: { id: submissionId } });
    if (receipt?.status_code === 201) break;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal((await offlineRequest('Offline fixture')).status, 204);
  assert.equal((await offlineRequest('Different entry')).status, 409);
  assert.equal(await db.healthRecord.count({ where: { medication: 'Offline fixture' } }), 1);
  await request(`/health/${syncedTreatment}`, 204, 'DELETE');
  const mating = await request('/mating', 201, 'POST', {
    sow_id: sow.pig_id, boar_id: boar.id, mating_date: '2025-06-01', pregnancy_status: 'Pending',
  });
  await request(`/mating/${mating.id}`, 200, 'PUT', { pregnancy_status: 'Confirmed', expected_farrow_date: '2025-09-23' });
  const farrowing = (await request('/farrow', 200)).find((row: { mating_id?: string }) => row.mating_id === mating.id);
  assert.ok(farrowing);
  await request(`/mating/${mating.id}`, 200, 'PUT', { expected_farrow_date: '2025-09-24' });
  const rescheduled = await request(`/farrow/${farrowing.id}`, 200);
  assert.equal(rescheduled.farrow_date.slice(0, 10), '2025-09-24');
  assert.equal(rescheduled.weaning_due_date.slice(0, 10), '2025-11-08');
  const enteredFarrow = {
    mating_id: mating.id, sow_id: sow.id, farrow_date: '2025-09-24',
    total_born: 8, born_alive: 7, stillborn: 1, weak_piglets: 0, male_piglets: 3, female_piglets: 4,
  };
  assert.equal((await request('/farrow', 200, 'POST', enteredFarrow)).id, farrowing.id);
  await request('/farrow', 409, 'POST', enteredFarrow);
  const weaning = await db.weaningRecord.findFirstOrThrow({ where: { farrow_id: farrowing.id } });
  assert.equal(weaning.feed_consumption, null);
  const withMissingFeed = await request('/health/batch-predictions', 200, 'POST', { batchNumber: weaning.batch_number });
  assert.equal(withMissingFeed.indicators.feedKgPerWeanedPiglet, null);
  const enteredWeaning = {
    farrow_id: farrowing.id, sow_id: sow.id, batch_number: weaning.batch_number,
    weaning_date: '2025-11-08', average_weight: 5.8, piglets_weaned: 6, feed_consumption: 0,
  };
  assert.equal((await request('/weaning', 200, 'POST', enteredWeaning)).id, weaning.id);
  await request('/weaning', 409, 'POST', enteredWeaning);
  const withRecordedZero = await request('/health/batch-predictions', 200, 'POST', { batchNumber: weaning.batch_number });
  assert.equal(withRecordedZero.indicators.feedKgPerWeanedPiglet, 0);
  await request(`/farrow/${farrowing.id}`, 200, 'PUT', { sow_id: sow.id, farrow_date: '2025-09-25' });
  const updatedWeaning = await db.weaningRecord.findUniqueOrThrow({ where: { id: weaning.id } });
  assert.equal(updatedWeaning.date_born?.toISOString().slice(0, 10), '2025-09-25');
  assert.equal(updatedWeaning.piglets_weaned, 6);
  assert.equal(updatedWeaning.total_left, 6);
  await Promise.all([
    request(`/weaning/${weaning.id}`, 200, 'PUT', { piglets_weaned: 7 }),
    request(`/weaning/${weaning.id}`, 200, 'PUT', { mortality: 2 }),
  ]);
  assert.equal((await db.weaningRecord.findUniqueOrThrow({ where: { id: weaning.id } })).total_left, 5);
  const history = await db.pigletHistory.findFirstOrThrow({ where: { batch_id: farrowing.litter_id, event_type: 'DEATH' } });
  assert.equal(history.quantity, 1);
  assert.equal(history.event_date.toISOString().slice(0, 10), '2025-09-25');
  await request(`/farrow/${farrowing.id}`, 204, 'DELETE');
  assert.equal((await db.weaningRecord.findUniqueOrThrow({ where: { id: weaning.id } })).farrow_id, null);
  await request(`/weaning/${weaning.id}`, 204, 'DELETE');
  await request(`/mating/${mating.id}`, 204, 'DELETE');

  const performance = await request('/performance', 201, 'POST', {
    pig_id: sow.pig_id, current_weight: 75, daily_gain: '', feed_intake: '', health_score: '',
  });
  assert.equal(performance.daily_gain, null);
  assert.equal(performance.health_score, null);
  assert.equal((await request(`/performance/${performance.id}`, 200, 'PUT', { daily_gain: 0 })).daily_gain, 0);
  await request(`/performance/${performance.id}`, 204, 'DELETE');
  await request(`/breeding-stock/${sow.id}`, 204, 'DELETE');
  await request(`/breeding-stock/${boar.id}`, 204, 'DELETE');
  await request(`/breeding-stock/${otherSow.id}`, 204, 'DELETE');

  const expense = await request('/financials', 201, 'POST', {
    transaction_type: 'Expense', category: 'Feeds', description: 'Test cost',
    amount: 50, transaction_date: '2025-06-01', quantity: '', unit_price: '',
  });
  assert.equal(expense.quantity, null);
  await request(`/financials/${expense.id}`, 204, 'DELETE');
  const sale = await request('/sales', 201, 'POST', {
    buyer_name: 'Test Buyer', pig_id: 'TEST-BATCH', category: 'Pig Sales', quantity: 1, weight: 20,
    price_per_kg: 10, total_amount: 200, payment_status: 'Paid', sale_date: '2025-06-01',
  });
  assert.equal((await db.financialRecord.findUnique({ where: { reference_id: sale.id } }))?.amount, 200);
  await request(`/sales/${sale.id}`, 200, 'PUT', { total_amount: 250 });
  assert.equal((await db.financialRecord.findUnique({ where: { reference_id: sale.id } }))?.amount, 250);
  await request(`/sales/${sale.id}`, 204, 'DELETE');
  assert.equal(await db.financialRecord.findUnique({ where: { reference_id: sale.id } }), null);

  await request('/auth/password', 400, 'POST', { currentPassword: 'incorrect', newPassword: 'replacement-password' });
  await request('/auth/password', 204, 'POST', { currentPassword: 'original-password', newPassword: 'replacement-password' });
  await request('/auth/me', 401);
  assert.equal((await fetch(base + '/auth/refresh', { method: 'POST', headers: { Cookie: formerCookie } })).status, 401);
  assert.equal((await login('original-password')).status, 401);
  assert.equal((await login('replacement-password')).status, 200);
});
