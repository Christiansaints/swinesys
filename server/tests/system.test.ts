import 'dotenv/config';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { parseBreedingCycles } from '../../src/lib/breedingConfig';
import { canReplayEntry, syncOfflineEntries, type OfflineEntry } from '../../src/lib/offlineEntries';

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

test('offline replay waits for a queued parent and blocks a child of a conflicted parent', async () => {
  const parent: OfflineEntry = { id: 'parent', path: '/weaning', data: {}, ownerId: 'staff-a', createdAt: 1 };
  const child: OfflineEntry = { ...parent, id: 'child', path: '/health', dependsOn: parent.id };
  assert.ok(canReplayEntry({ ...child, path: '/health/existing', method: 'DELETE', revision: 0 }));
  assert.ok(!canReplayEntry({ ...child, path: '/users/existing', method: 'DELETE', revision: 0 }));
  assert.ok(!canReplayEntry({ ...child, path: '/health/existing', method: 'PUT' }));
  for (const code of [201, 409]) {
    const entries = new Map([[child.id, { ...child }], [parent.id, { ...parent }]]);
    const sent: string[] = [];
    const storage = {
      list: async () => [...entries.values()],
      save: async (entry: OfflineEntry) => { entries.set(entry.id, entry); return entry.id; },
      remove: async (id: string) => { entries.delete(id); },
    };
    await syncOfflineEntries('staff-a', async ({ id }) => {
      sent.push(id);
      return id === parent.id ? code : 201;
    }, storage);
    assert.deepEqual(sent, code === 201 ? ['parent', 'child'] : ['parent']);
    assert.equal(entries.get('child')?.review, code === 201 ? undefined : true);
  }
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
  process.env.PRIVACY_CONTROLLER_NAME = 'Test Farm Operator';
  process.env.PRIVACY_CONTACT_EMAIL = 'privacy@example.test';
  process.env.PRIVACY_RETENTION_NOTICE = 'Synthetic retention notice.';
  const notice = await fetch(base + '/privacy-notice');
  assert.equal(notice.status, 200);
  assert.equal(notice.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await notice.json(), {
    controller: 'Test Farm Operator', contact: 'privacy@example.test', retention: 'Synthetic retention notice.',
  });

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

  assert.deepEqual((await request('/analytics/dashboard', 200)).recentActivities, []);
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
  const farrowLoss = await request(`/farrow/${farrowing.id}`, 200, 'PUT', { mortality: 3, total_left: 99 });
  assert.equal(farrowLoss.total_left, 5);
  const syncedDraft = (await request('/weaning', 200)).find((row: { id: string }) => row.id === weaning.id);
  assert.equal(syncedDraft.total_left, 5);
  assert.equal(syncedDraft.piglets_weaned, 5);
  assert.equal(syncedDraft.farrow_mortality, 3);
  const withMissingFeed = await request('/health/batch-predictions', 200, 'POST', { batchNumber: weaning.batch_number });
  assert.equal(withMissingFeed.indicators.feedKgPerWeanedPiglet, null);
  assert.equal(withMissingFeed.reason, 'no_completed_observations');
  const enteredWeaning = {
    farrow_id: farrowing.id, sow_id: sow.id, batch_number: weaning.batch_number,
    weaning_date: '2025-11-08', average_weight: 5.8, piglets_weaned: 6, feed_consumption: 0,
  };
  assert.equal((await request('/weaning', 200, 'POST', enteredWeaning)).id, weaning.id);
  await request('/weaning', 409, 'POST', enteredWeaning);
  const withRecordedZero = await request('/health/batch-predictions', 200, 'POST', { batchNumber: weaning.batch_number });
  assert.equal(withRecordedZero.indicators.feedKgPerWeanedPiglet, 0);
  assert.equal(withRecordedZero.assessmentStatus, 'configuration_required');
  assert.equal(withRecordedZero.predictionMethod, 'rule_based');
  assert.equal(withRecordedZero.modelAvailability, 'not_configured');
  assert.equal(withRecordedZero.riskClassification, 'insufficient_data');
  const batch = weaning.batch_number;
  const historyPath = '/health/batch-predictions/history?batch=' + encodeURIComponent(batch);
  assert.equal((await fetch(base + historyPath)).status, 401);
  assert.equal((await request(historyPath, 200)).rows.at(-1).risk, null);
  assert.deepEqual((await request(historyPath + '&to=2025-01-01', 200)).rows, []);
  await request(historyPath + '&from=2025-01-02&to=2025-01-01', 400);
  await db.batchHealthPrediction.updateMany({
    where: { batch_number: batch, risk: null },
    data: { recorded_at: new Date('2025-11-08T00:00:00Z') },
  });
  const assessment = await db.batchHealthPrediction.create({
    data: { batch_number: batch, risk: 'AT_RISK', source: 'RULE_BASED',
      indicators: { mortalityPercent: 0 }, evidence: {}, fingerprint: 'system-fixture',
      recorded_at: new Date('2025-11-09T00:00:00Z'), checked_at: new Date('2025-11-09T00:00:00Z') },
  });
  const staff = await db.user.create({
    data: { full_name: 'System Staff Fixture', email: 'system-staff@example.test', username: 'system-staff',
      role: 'STAFF', password_hash: await bcrypt.hash('staff-fixture-password', 4) },
  });
  const staffLogin = await fetch(base + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: staff.username, password: 'staff-fixture-password' }),
  });
  assert.equal(staffLogin.status, 200);
  const staffHeaders = { Authorization: 'Bearer ' + (await staffLogin.json()).token, 'Content-Type': 'application/json' };
  assert.equal((await fetch(base + historyPath, { headers: staffHeaders })).status, 200);
  const clinical = { batch_number: batch, assessment_id: assessment.id, symptoms: 'Fixture observation',
    treatment_date: '2025-11-10', purpose: 'Fixture purpose', comments: 'Fixture comment', recovery_status: 'Recovering' };
  await request('/health', 400, 'POST', { ...clinical, assessment_id: withRecordedZero.id });
  await request('/health', 400, 'POST', { ...clinical, batch_number: 'unknown-batch' });
  const clinicalResponse = await fetch(base + '/health', {
    method: 'POST', headers: staffHeaders, body: JSON.stringify(clinical),
  });
  assert.equal(clinicalResponse.status, 201);
  const linkedTreatment = await clinicalResponse.json();
  assert.equal(linkedTreatment.assessment.recorded_at, '2025-11-09T00:00:00.000Z');
  assert.equal(linkedTreatment.purpose, clinical.purpose);
  assert.equal(linkedTreatment.comments, clinical.comments);
  const timelinePath = '/health/batch-timeline?batch=' + encodeURIComponent(batch);
  const futureDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const futureEvent = await request('/piglet-history', 201, 'POST', {
    batch_id: batch, event_type: 'DEATH', quantity: 1, event_date: futureDate, notes: 'Future-dated fixture',
  });
  for (const path of [timelinePath, timelinePath + '&from=' + futureDate + '&to=' + futureDate]) {
    const result = await request(path, 200);
    assert.ok(!result.rows.some((row: { data: { id: string } }) => row.data.id === futureEvent.id));
  }
  assert.equal((await db.pigletHistory.findUniqueOrThrow({ where: { id: futureEvent.id } })).notes, 'Future-dated fixture');
  await request('/piglet-history/' + futureEvent.id, 204, 'DELETE');
  const timeline = await request(timelinePath + '&to=2025-12-31', 200);
  const deathEvent = timeline.rows.find((row: { kind: string }) => row.kind === 'piglet_event');
  assert.match(deathEvent.data.notes, /Farrowing mortality/);
  assert.doesNotMatch(deathEvent.data.notes, /\[farrow:/);
  assert.deepEqual(timeline.rows.slice(-2).map((row: { kind: string }) => row.kind), ['assessment', 'treatment']);
  assert.equal(timeline.rows.at(-1).data.symptoms, clinical.symptoms);
  assert.equal((await request('/analytics/notifications', 200))[0].source, 'RULE_BASED');
  const policyEndpoint = '/health/batch-health-policy';
  const policy = {
    revision: 'system-fixture-v1', basis: 'Integration test fixture only',
    mortalityPercent: { atRisk: 10, critical: 20 },
    feedKgPerWeanedPiglet: { atRisk: 3, critical: 1 },
    averageWeightKg: { atRisk: 4, critical: 2 },
  };
  assert.equal((await fetch(base + policyEndpoint, { headers: staffHeaders })).status, 403);
  assert.equal((await fetch(base + policyEndpoint, { method: 'PUT', headers: staffHeaders, body: JSON.stringify(policy) })).status, 403);
  await request(policyEndpoint, 400, 'PUT', { ...policy, basis: '' });
  const active = await request(policyEndpoint, 200, 'PUT', policy);
  assert.equal(active.source, 'settings');
  const critical = await request('/health/batch-predictions', 200, 'POST', { batchNumber: batch });
  assert.equal(critical.riskClassification, 'high_risk');
  assert.equal(critical.evidence.policyVersionId, active.versionId);
  assert.equal(critical.healthObservations[0].symptoms, clinical.symptoms);
  await request(`/weaning/${weaning.id}`, 200, 'PUT', { feed_consumption: null });
  const incomplete = await request('/health/batch-predictions', 200, 'POST', { batchNumber: batch });
  assert.equal(incomplete.assessmentStatus, 'insufficient_data');
  assert.equal(incomplete.healthIndicators.feedKgPerWeanedPiglet, null);
  await request(`/weaning/${weaning.id}`, 200, 'PUT', { feed_consumption: 24, average_weight: 0 });
  assert.equal((await request('/health/batch-predictions', 200, 'POST', { batchNumber: batch })).riskClassification, 'insufficient_data');
  await request(`/weaning/${weaning.id}`, 200, 'PUT', { average_weight: 5.8 });
  assert.equal((await request('/health/batch-predictions', 200, 'POST', { batchNumber: batch })).riskClassification, 'low_risk');
  await request(policyEndpoint, 200, 'PUT', { ...policy, revision: 'system-fixture-v2', feedKgPerWeanedPiglet: { atRisk: 4, critical: 1 } });
  const moderate = await request('/health/batch-predictions', 200, 'POST', { batchNumber: batch });
  assert.equal(moderate.riskClassification, 'moderate_risk');
  const ruleAlert = (await request('/analytics/notifications', 200)).find((record: { id: string }) => record.id === moderate.id);
  assert.equal(ruleAlert.evidence.findings[0].indicator, 'feedKgPerWeanedPiglet');
  assert.equal(ruleAlert.evidence.explanation, null);
  const configured = await request(policyEndpoint, 200);
  assert.deepEqual(configured.audit.map((row: { policy: { revision: string } }) => row.policy.revision), ['system-fixture-v2', 'system-fixture-v1']);
  assert.equal(configured.audit[0].created_by_username, 'system-test');
  assert.equal((await db.batchHealthPrediction.findUniqueOrThrow({ where: { id: critical.id } })).risk, 'CRITICAL');
  await db.farmBatch.create({ data: { number: 'registered-without-observations' } });
  const empty = await request('/health/batch-predictions', 200, 'POST', { batchNumber: 'registered-without-observations' });
  assert.equal(empty.assessmentStatus, 'insufficient_data');
  assert.equal(empty.reason, 'no_completed_observations');
  const scheduledDate = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const scheduled = await request('/weaning', 201, 'POST', {
    sow_id: sow.id, batch_number: 'future-weaning-observation', weaning_date: scheduledDate,
    piglets_weaned: 10, mortality: 0, feed_consumption: 50, average_weight: 5,
  });
  const futureAssessment = await request('/health/batch-predictions', 200, 'POST', { batchNumber: scheduled.batch_number });
  assert.equal(futureAssessment.assessmentStatus, 'insufficient_data');
  assert.equal(futureAssessment.reason, 'future_weaning_date');
  assert.equal(futureAssessment.evidence.nextWeaningDate, scheduledDate);
  assert.equal(futureAssessment.healthIndicators.averageWeightKg, null);
  await request(`/weaning/${scheduled.id}`, 204, 'DELETE');
  assert.equal((await request('/health/batches', 200))[0], batch);
  assert.ok((await request('/analytics/search?q=Fixture', 200)).some((row: { id: string }) => row.id === linkedTreatment.id));

  const aiBatch = 'model-integration-fixture';
  const aiRows = Array.from({ length: 30 }, (_, day) => ({
    batch_number: aiBatch, sow_id: sow.id, weaning_date: new Date(Date.UTC(2025, 8, 1 + day)),
    average_weight: 5, piglets_weaned: 10, mortality: 0, feed_consumption: 50,
  }));
  await db.weaningRecord.createMany({ data: aiRows.slice(0, 29) });
  const modelUrl = new URL('https://model.example.test/assess');
  process.env.BATCH_HEALTH_LSTM_URL = modelUrl.href;
  const realFetch = globalThis.fetch;
  let modelCalls = 0;
  let offline = false;
  const mockFetch = t.mock.method(globalThis, 'fetch', (input: string | URL | Request, init?: RequestInit) => {
    if (input.toString() !== modelUrl.href) return realFetch(input, init);
    modelCalls += 1;
    if (offline) return Promise.resolve(new Response(null, { status: 503 }));
    const features = ['mortalityPercent', 'feedKgPerWeanedPiglet', 'averageWeightKg'];
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.observations.length, 30);
    const matrix = payload.observations.map((day: Record<string, number>) => features.map(feature => day[feature]));
    const zero = matrix.map(() => [0, 0, 0]);
    const gradients = Array.from({ length: 17 }, () => matrix.map(() => [0, 0.1, 0.2]));
    return Promise.resolve(Response.json({
      status: 'ready', risk: 'AT_RISK', modelVersion: 'system-test-model',
      explanationTrace: {
        targetRisk: 'AT_RISK', modelVersion: 'system-test-model', baselineId: 'test-baseline',
        features, input: matrix, baseline: zero, gradients, scoreAtInput: 45, scoreAtBaseline: 0,
      },
    }));
  });
  try {
    const checkModel = () => request('/health/batch-predictions', 200, 'POST', { batchNumber: aiBatch });
    assert.equal((await checkModel()).modelAvailability, 'insufficient_history');
    assert.equal(modelCalls, 0);
    await db.weaningRecord.create({ data: aiRows[29] });
    const classified = await checkModel();
    assert.equal(classified.source, 'LSTM');
    assert.equal(classified.evidence.explanation.contributions[0].feature, 'averageWeightKg');
    const modelAlert = (await request('/analytics/notifications', 200))
      .find((record: { id: string }) => record.id === classified.id);
    const storedFactors = modelAlert.evidence.explanation.contributions;
    assert.equal(modelAlert.evidence.explanation.method, 'INTEGRATED_GRADIENTS');
    assert.deepEqual(storedFactors.map((item: { feature: string }) => item.feature),
      ['averageWeightKg', 'feedKgPerWeanedPiglet', 'mortalityPercent']);
    assert.ok(Math.abs(storedFactors[0].contribution - 30) < 1e-9);
    assert.ok(Math.abs(storedFactors[1].contribution - 15) < 1e-9);
    offline = true;
    const fallback = await checkModel();
    assert.equal(fallback.modelAvailability, 'unavailable');
    assert.equal(fallback.source, 'RULE_BASED');
    assert.equal(fallback.risk, 'NORMAL');
    offline = false;
    assert.equal((await checkModel()).source, 'LSTM');
    const modelHistory = await request('/health/batch-predictions/history?batch=' + aiBatch, 200);
    assert.deepEqual(modelHistory.rows.map((row: { source: string }) => row.source),
      ['RULE_BASED', 'LSTM', 'RULE_BASED', 'LSTM']);
  } finally {
    mockFetch.mock.restore();
    process.env.BATCH_HEALTH_LSTM_URL = '';
    await db.weaningRecord.deleteMany({ where: { batch_number: aiBatch } });
  }

  const treatmentPath = base + '/health/' + linkedTreatment.id;
  const edit = (authorization: typeof headers, key: string, revision: number) => fetch(treatmentPath, {
    method: 'PUT', headers: { ...authorization, 'Idempotency-Key': key, 'If-Match': '"' + revision + '"' },
    body: JSON.stringify({ comments: 'Offline revision' }),
  });
  const editKey = 'e5116693-3910-4039-a9ce-7372f53eedce';
  assert.equal((await edit(staffHeaders, editKey, 0)).status, 200);
  for (let i = 0; i < 20; i++) {
    if ((await db.offlineSubmission.findUnique({ where: { id: editKey } }))?.status_code === 200) break;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal((await edit(staffHeaders, editKey, 0)).status, 204);
  assert.equal((await edit(headers, editKey, 0)).status, 409);
  assert.equal((await edit(staffHeaders, '577fb5bf-2c85-49f0-a8c1-3c0f76813925', 0)).status, 409);
  assert.equal((await fetch(treatmentPath, { method: 'DELETE', headers: staffHeaders })).status, 403);
  assert.equal((await fetch(treatmentPath, { method: 'DELETE', headers: { ...headers, 'If-Match': '"0"' } })).status, 409);
  assert.equal((await fetch(treatmentPath, { method: 'DELETE', headers: { ...headers, 'If-Match': '"1"' } })).status, 204);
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
  const corrected = await request(`/farrow/${farrowing.id}`, 200, 'PUT', { mortality: 1 });
  assert.equal(corrected.total_left, 7);
  const syncedFinal = (await request('/weaning', 200)).find((row: { id: string }) => row.id === weaning.id);
  assert.equal(syncedFinal.farrow_mortality, 1);
  assert.equal(syncedFinal.mortality, 2);
  assert.equal(syncedFinal.total_left, 5);
  const history = await db.pigletHistory.findFirstOrThrow({ where: { batch_id: farrowing.litter_id, event_type: 'DEATH' } });
  assert.equal(history.quantity, 1);
  assert.equal(history.event_date.toISOString().slice(0, 10), '2025-09-25');
  await request(`/farrow/${farrowing.id}`, 204, 'DELETE');
  assert.equal((await db.weaningRecord.findUniqueOrThrow({ where: { id: weaning.id } })).farrow_id, null);
  await request(`/weaning/${weaning.id}`, 204, 'DELETE');
  await request(`/mating/${mating.id}`, 204, 'DELETE');

  const stockNow = Date.now();
  const stockDate = (daysAgo: number) => new Date(stockNow - daysAgo * 86_400_000);
  const stockBatch = 'stock-stage-fixture';
  const stockObservation = {
    sow_id: sow.id, batch_number: stockBatch, piglets_weaned: 10, total_left: 10, mortality: 0, average_weight: 5,
  };
  await db.weaningRecord.createMany({ data: [
    { ...stockObservation, weaning_date: stockDate(15), maturity_due_date: stockDate(-90) },
    { ...stockObservation, weaning_date: stockDate(75), maturity_due_date: stockDate(-15) },
    { ...stockObservation, weaning_date: stockDate(120), maturity_due_date: stockDate(10) },
    { ...stockObservation, weaning_date: stockDate(100), remarks: 'Autogenerated from farrowing record' },
    { ...stockObservation, weaning_date: stockDate(-15) },
  ] });
  const growerPlan = await db.feedingCategory.create({ data: {
    category_name: 'Growers', quantity_per_pig: 1.25, feed_type: 'Fixture feed',
  } });
  const stockSale = await request('/sales', 201, 'POST', {
    buyer_name: 'Stock Fixture', pig_id: stockBatch, category: 'growers', quantity: 2,
    weight: 10, price_per_kg: 1, payment_status: 'Paid', sale_date: stockDate(1).toISOString(),
  });
  try {
    const [production, feeding, availability] = await Promise.all([
      request('/analytics/production', 200), request('/feeding-monitor/summary', 200),
      request('/analytics/availability', 200),
    ]);
    const expected = { weaners: 10, growers: 8, maturedPigs: 10 };
    assert.deepEqual(production.currentStock, expected);
    assert.deepEqual(availability, { weaners: 10, growers: 8, 'matured pigs': 10, 'spent breeders': 0 });
    const feedingGrowers = feeding.rows.find((row: { category_name: string }) => row.category_name === 'Growers');
    const feedingMatured = feeding.rows.find((row: { category_name: string }) => row.category_name === 'Matured Pigs');
    assert.equal(feedingGrowers.number_of_pigs, expected.growers);
    assert.equal(feedingMatured.number_of_pigs, expected.maturedPigs);
    assert.equal(feedingMatured.quantity_per_pig, growerPlan.quantity_per_pig);
    assert.equal(feedingMatured.feed_type, growerPlan.feed_type);
    await request(`/feeding-monitor/categories/${growerPlan.id}`, 200, 'PUT', { manual_pig_count: 12 });
    const overridden = (await request('/feeding-monitor/summary', 200)).rows
      .find((row: { category_name: string }) => row.category_name === 'Growers');
    assert.equal(overridden.number_of_pigs, 12);
    assert.equal(overridden.automatic_pig_count, expected.growers);
  } finally {
    await request(`/sales/${stockSale.id}`, 204, 'DELETE');
    await db.weaningRecord.deleteMany({ where: { batch_number: stockBatch } });
  }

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
  await request(`/sales/${sale.id}`, 200, 'PUT', { total_amount: 99999, price_per_kg: 12.5 });
  assert.equal((await db.financialRecord.findUnique({ where: { reference_id: sale.id } }))?.amount, 250);
  await request(`/sales/${sale.id}`, 400, 'PUT', { quantity: -1 });
  assert.equal((await request('/analytics/production', 200)).productionData[0].revenue, 250);
  await request(`/sales/${sale.id}`, 204, 'DELETE');
  assert.equal(await db.financialRecord.findUnique({ where: { reference_id: sale.id } }), null);

  await request('/auth/password', 400, 'POST', { currentPassword: 'incorrect', newPassword: 'replacement-password' });
  await request('/auth/password', 204, 'POST', { currentPassword: 'original-password', newPassword: 'replacement-password' });
  await request('/auth/me', 401);
  assert.equal((await fetch(base + '/auth/refresh', { method: 'POST', headers: { Cookie: formerCookie } })).status, 401);
  assert.equal((await login('original-password')).status, 401);
  assert.equal((await login('replacement-password')).status, 200);

  const readinessUrl = `http://127.0.0.1:${address.port}/healthz`;
  await db.$executeRaw`ALTER TABLE "FarmBatch" RENAME TO "_FarmBatch_readiness_fixture"`;
  try {
    assert.equal((await fetch(readinessUrl)).status, 503);
    const health = await fetch(base + '/health/batches', {
      headers: { Authorization: 'Bearer ' + (await (await login('replacement-password')).json()).token },
    });
    assert.equal(health.status, 503);
    assert.deepEqual(await health.json(), { error: 'The database schema needs an update before this page can load.' });
  } finally {
    await db.$executeRaw`ALTER TABLE "_FarmBatch_readiness_fixture" RENAME TO "FarmBatch"`;
  }
  assert.equal((await fetch(readinessUrl)).status, 200);
});
