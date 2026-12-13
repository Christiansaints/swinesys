import 'dotenv/config';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import { explainBatchAlert } from '../src/services/batchHealthExplanation';

const testPolicy = {
  revision: 'test-policy',
  basis: 'Synthetic fixtures for boundary tests only',
  mortalityPercent: { atRisk: 10, critical: 20 },
  feedKgPerWeanedPiglet: { atRisk: 3, critical: 1 },
  averageWeightKg: { atRisk: 4, critical: 2 },
};

function lstmFixtureTrace() {
  const features = ['mortalityPercent', 'feedKgPerWeanedPiglet', 'averageWeightKg'];
  const weights = [2, -1, 0.3];
  const input = [[0.2, 0.1, 0], [0.5, 0.25, 0]];
  const baseline = [[0, 0, 0], [0, 0, 0]];
  // A single LSTM cell with sigmoid gates fixed at 0.5 and the final hidden state as the target logit.
  const forward = (alpha: number) => {
    const candidates = input.map(row => Math.tanh(row.reduce((sum, value, feature) => sum + alpha * value * weights[feature], 0)));
    const state = candidates.reduce((memory, candidate) => 0.5 * memory + 0.5 * candidate, 0);
    const hidden = Math.tanh(state);
    const gradients = candidates.map((candidate, step) => {
      const influence = 0.25 * (1 - hidden ** 2) * (1 - candidate ** 2) * 0.5 ** (candidates.length - step - 1);
      return weights.map(weight => influence * weight);
    });
    return { score: 0.5 * hidden, gradients };
  };
  return {
    targetRisk: 'CRITICAL',
    modelVersion: 'test-v2',
    baselineId: 'fixture-reference',
    features,
    input,
    baseline,
    scoreAtInput: forward(1).score,
    scoreAtBaseline: forward(0).score,
    gradients: Array.from({ length: 33 }, (_, index) => forward(index / 32).gradients),
  };
}

test('Integrated Gradients attributes the selected LSTM score over the input sequence', () => {
  const trace = lstmFixtureTrace();
  const explanation = explainBatchAlert(trace, 'CRITICAL', 'test-v2');
  assert.ok(explanation);
  assert.equal(explanation.method, 'INTEGRATED_GRADIENTS');
  assert.equal(explanation.targetRisk, 'CRITICAL');
  assert.deepEqual(explanation.contributions.map(item => item.feature), trace.features);
  assert.ok(explanation.contributions[0].contribution > 0);
  assert.ok(explanation.contributions[1].contribution < 0);
  assert.equal(explanation.contributions[2].contribution, 0);
  assert.ok(explanation.completenessError < 0.0001);
  assert.equal(explainBatchAlert(trace, 'AT_RISK', 'test-v2'), null);
  assert.equal(explainBatchAlert(trace, 'CRITICAL', 'different-model'), null);
  assert.equal(explainBatchAlert({ ...trace, baseline: [[0, 0, 0]] }, 'CRITICAL', 'test-v2'), null);
  assert.equal(explainBatchAlert({ ...trace, scoreAtInput: 10 }, 'CRITICAL', 'test-v2'), null);
});

test('batch alerts log sanitized fallbacks and persist only validated model explanations', async t => {
  const databaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'Set TEST_DATABASE_URL or DATABASE_URL for the PostgreSQL integration test');
  const schema = `batch_test_${randomBytes(8).toString('hex')}`;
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

  const fixture = new PrismaClient({ datasourceUrl: isolatedUrl.toString() });
  t.after(() => fixture.$disconnect());
  await fixture.$executeRaw`
    CREATE TABLE "User" (
      id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL, username TEXT NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL, phone_number TEXT, address TEXT, profile_image TEXT,
      account_status TEXT NOT NULL, created_at TIMESTAMP NOT NULL, updated_at TIMESTAMP NOT NULL
    )
  `;
  await fixture.$executeRaw`
    CREATE TABLE "WeaningRecord" (
      id TEXT PRIMARY KEY, batch_number TEXT NOT NULL, litter_id TEXT, farrow_id TEXT,
      weaning_date TIMESTAMP NOT NULL, created_at TIMESTAMP NOT NULL, piglets_weaned INTEGER NOT NULL,
      mortality INTEGER NOT NULL, feed_consumption DOUBLE PRECISION, average_weight DOUBLE PRECISION NOT NULL
    )
  `;
  for (const file of ['prisma/refresh-sessions.sql', 'prisma/auth-limits-batch-health.sql']) {
    const migration = spawnSync(process.execPath, [
      require.resolve('prisma/build/index.js'), 'db', 'execute', '--file', file, '--url', isolatedUrl.toString(),
    ], { encoding: 'utf8' });
    assert.equal(migration.status, 0, `${file} must apply to an existing database`);
  }
  await fixture.$executeRaw`
    INSERT INTO "WeaningRecord" VALUES
    ('older', 'batch-a', 'litter-a', NULL, '2025-01-01', '2025-01-01', 2, 8, 1, 1),
    ('current', 'batch-a', 'litter-a', NULL, '2025-01-02', '2025-01-02', 8, 2, 32, 5),
    ('missing', 'batch-b', 'litter-b', NULL, '2025-01-01', '2025-01-01', 10, 0, NULL, 0)
  `;

  let mode = 'retraining';
  let modelRequest: unknown;
  const model = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    modelRequest = JSON.parse(body);
    if (mode === 'timeout') {
      await new Promise(resolve => setTimeout(resolve, 1_100));
    }
    if (mode === 'unavailable') {
      res.writeHead(503).end('private-provider-error');
      return;
    }
    let prediction: object;
    if (mode === 'retraining') prediction = { status: 'retraining' };
    else if (mode === 'invalid') prediction = { status: 'ready', risk: 'private-payload', modelVersion: 'test-v2' };
    else if (mode === 'explain') prediction = { status: 'ready', risk: 'CRITICAL', modelVersion: 'test-v2', explanationTrace: lstmFixtureTrace() };
    else if (mode === 'wrong-target') prediction = { status: 'ready', risk: 'AT_RISK', modelVersion: 'test-v2', explanationTrace: lstmFixtureTrace() };
    else if (mode === 'no-explanation') prediction = { status: 'ready', risk: 'AT_RISK', modelVersion: 'test-v2' };
    else prediction = { status: 'ready', risk: 'NORMAL', modelVersion: 'test-v2' };
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(
      prediction,
    ));
  });
  model.listen(0, '127.0.0.1');
  await once(model, 'listening');
  t.after(() => new Promise<void>(resolve => model.close(() => resolve())));
  const modelAddress = model.address();
  assert.ok(modelAddress && typeof modelAddress !== 'string');

  process.env.DATABASE_URL = isolatedUrl.toString();
  process.env.NODE_ENV = 'production';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.BATCH_HEALTH_LSTM_URL = `http://127.0.0.1:${modelAddress.port}/predict`;
  process.env.BATCH_HEALTH_LSTM_TIMEOUT_MS = '800';
  process.env.BATCH_HEALTH_THRESHOLDS = JSON.stringify(testPolicy);

  const { default: app } = await import('../src/app');
  const { default: db } = await import('../src/config/db');
  const { createRefreshSession } = await import('../src/services/refreshSessions');
  const { parseHealthPolicy } = await import('../src/config/batchHealth');
  const { evaluateThresholds, resolveBatchHealth } = await import('../src/services/batchHealth');
  t.after(() => db.$disconnect());

  assert.throws(() => parseHealthPolicy(JSON.stringify({ ...testPolicy, mortalityPercent: { atRisk: 20, critical: 10 } })));
  assert.throws(() => parseHealthPolicy(JSON.stringify({ ...testPolicy, feedKgPerWeanedPiglet: { atRisk: 1, critical: 2 } })));
  assert.throws(() => parseHealthPolicy(JSON.stringify({ ...testPolicy, mortalityPercent: { atRisk: 80, critical: 101 } })));
  assert.equal(evaluateThresholds({ mortalityPercent: 10, feedKgPerWeanedPiglet: 4, averageWeightKg: 5 }, testPolicy).risk, 'AT_RISK');
  assert.equal(evaluateThresholds({ mortalityPercent: 0, feedKgPerWeanedPiglet: 3, averageWeightKg: 5 }, testPolicy).risk, 'AT_RISK');
  assert.equal(evaluateThresholds({ mortalityPercent: 0, feedKgPerWeanedPiglet: 4, averageWeightKg: 2 }, testPolicy).risk, 'CRITICAL');
  assert.equal(evaluateThresholds({ mortalityPercent: 0, feedKgPerWeanedPiglet: 4, averageWeightKg: 5 }, testPolicy).risk, 'NORMAL');

  const user = await db.user.create({
    data: { username: 'staff', password_hash: 'fixture', full_name: 'Staff', email: 'staff@example.test', role: 'STAFF' },
  });
  const session = await createRefreshSession(user);
  assert.ok(session);
  const { token } = session;
  const api = app.listen(0, '127.0.0.1');
  await once(api, 'listening');
  t.after(() => new Promise<void>(resolve => api.close(() => resolve())));
  const address = api.address();
  assert.ok(address && typeof address !== 'string');
  const endpoint = `http://127.0.0.1:${address.port}/api/health/batch-predictions`;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  assert.equal((await fetch(endpoint)).status, 401);
  assert.deepEqual(await (await fetch(endpoint, { headers })).json(), ['batch-a', 'batch-b']);

  async function assess(batchNumber = 'batch-a') {
    const response = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ batchNumber }) });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json();
  }

  const indicators = { mortalityPercent: 20, feedKgPerWeanedPiglet: 4, averageWeightKg: 5 };
  const logs = t.mock.method(console, 'info', () => {});
  const warnings = t.mock.method(console, 'warn', () => {});
  const unconfigured = await resolveBatchHealth('batch-a', indicators, null, null);
  const nextCheck = await resolveBatchHealth('batch-a', { ...indicators, averageWeightKg: 5.8 }, null, null);
  assert.equal(unconfigured.risk, null);
  assert.equal(unconfigured.reason, 'thresholds_not_configured');
  assert.deepEqual(nextCheck, unconfigured);
  assert.equal(warnings.mock.callCount(), 1);
  assert.equal(logs.mock.callCount(), 0);
  const missingConfiguration = JSON.parse(String(warnings.mock.calls[0].arguments[0]));
  assert.equal(missingConfiguration.event, 'batch_health_unavailable');
  assert.equal(missingConfiguration.predictionMethod, null);
  assert.equal(missingConfiguration.riskClassification, null);
  assert.equal(missingConfiguration.modelAvailability, 'not_configured');
  assert.equal(missingConfiguration.batchReference, unconfigured.batchReference);

  const fallback = await assess();
  assert.deepEqual(fallback.indicators, indicators);
  assert.equal(fallback.source, 'RULE_BASED');
  assert.equal(fallback.risk, 'CRITICAL');
  assert.equal(fallback.evidence.reason, 'model_retraining');
  assert.deepEqual(modelRequest, { batchNumber: 'batch-a', indicators });
  assert.equal((await assess()).id, fallback.id);

  const incomplete = await assess('batch-b');
  assert.equal(incomplete.risk, null);
  assert.equal(incomplete.reason, 'insufficient_indicators');
  assert.deepEqual(incomplete.missing, ['feedKgPerWeanedPiglet', 'averageWeightKg']);

  mode = 'invalid';
  assert.equal((await assess()).evidence.reason, 'model_invalid_output');
  mode = 'unavailable';
  assert.equal((await assess()).evidence.reason, 'model_unavailable');
  mode = 'timeout';
  assert.equal((await assess()).source, 'RULE_BASED');
  mode = 'ready';
  const restored = await assess();
  assert.equal(restored.source, 'LSTM');
  assert.equal(restored.risk, 'NORMAL');
  assert.equal(restored.evidence.modelVersion, 'test-v2');
  assert.equal((await db.batchHealthPrediction.findUniqueOrThrow({ where: { id: fallback.id } })).source, 'RULE_BASED');
  assert.equal((await db.batchHealthPrediction.findUniqueOrThrow({ where: { id: restored.id } })).source, 'LSTM');

  mode = 'explain';
  const explained = await assess();
  assert.equal(explained.source, 'LSTM');
  assert.equal(explained.risk, 'CRITICAL');
  assert.equal(explained.evidence.explanation.method, 'INTEGRATED_GRADIENTS');
  assert.equal(explained.evidence.explanation.contributions[0].feature, 'mortalityPercent');
  assert.equal(explained.evidence.explanationTrace, undefined);
  assert.deepEqual((await db.batchHealthPrediction.findUniqueOrThrow({ where: { id: explained.id } })).evidence, explained.evidence);

  for (const withoutExplanation of ['wrong-target', 'no-explanation']) {
    mode = withoutExplanation;
    const alert = await assess();
    assert.equal(alert.risk, 'AT_RISK');
    assert.equal(alert.source, 'LSTM');
    assert.equal(alert.evidence.explanation, null);
  }

  const lines = logs.mock.calls.map(call => String(call.arguments[0]));
  const entries = lines.filter(line => line.startsWith('{"event":"batch_health_fallback"')).map(line => JSON.parse(line));
  assert.equal(entries.length, 6);
  const [retraining, repeated, unclassified, invalid, httpFailure, timeout] = entries;
  assert.match(retraining.batchReference, /^[a-f0-9]{64}$/);
  assert.equal(retraining.batchReference, fallback.evidence.batchReference);
  assert.equal(retraining.batchReference, repeated.batchReference);
  assert.equal(unclassified.batchReference, incomplete.batchReference);
  assert.notEqual(unclassified.batchReference, retraining.batchReference);
  assert.equal(unclassified.riskClassification, null);
  assert.equal(unclassified.assessmentStatus, 'insufficient_indicators');
  assert.equal(retraining.modelAvailability, 'retraining');
  assert.equal(retraining.reason, 'model_retraining');
  assert.equal(retraining.riskClassification, 'CRITICAL');
  assert.equal(retraining.predictionMethod, 'RULE_BASED');
  assert.deepEqual(retraining.healthIndicators, indicators);
  assert.equal(new Date(retraining.timestamp).toISOString(), retraining.timestamp);
  assert.deepEqual(invalid.errorDetails, { code: 'INVALID_PREDICTION' });
  assert.deepEqual(httpFailure.errorDetails, { code: 'HTTP_ERROR', httpStatus: 503 });
  assert.deepEqual(timeout.errorDetails, { code: 'TIMEOUT' });
  for (const sensitive of [token, 'batch-a', 'private-provider-error', 'private-payload', user.email]) {
    assert.ok(lines.every(line => !line.includes(sensitive)));
  }
});
