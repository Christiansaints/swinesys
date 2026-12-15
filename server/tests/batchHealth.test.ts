import assert from 'node:assert/strict';
import { test } from 'node:test';
import { healthPolicySchema } from '../src/config/batchHealth';
import { calculateBatchIndicators, dailyModelObservations, evaluateThresholds } from '../src/services/batchHealth';
import { checkBatchHealthModel } from '../src/services/batchHealthModel';

// Fictional cutoffs exercise comparisons only. They are not installed as a farm policy.
const policy = {
  revision: 'comparison-test', basis: 'Test fixture only',
  mortalityPercent: { atRisk: 10, critical: 20 },
  feedKgPerWeanedPiglet: { atRisk: 3, critical: 1 },
  averageWeightKg: { atRisk: 4, critical: 2 },
};
const observation = {
  id: 'record', litter_id: 'litter', farrow_id: null, weaning_date: new Date('2025-02-02'),
  piglets_weaned: 8, mortality: 0, feed_consumption: 32, average_weight: 5,
};

test('complete measurements and recorded zero mortality can be classified low risk', () => {
  const indicators = calculateBatchIndicators([observation]);
  assert.deepEqual(indicators, { mortalityPercent: 0, feedConsumptionKg: 32, feedKgPerWeanedPiglet: 4, averageWeightKg: 5, weightChangeKg: null });
  assert.equal(evaluateThresholds(indicators, policy).risk, 'NORMAL');
});

test('missing feed or weight yields insufficient data even when another indicator breaches a limit', () => {
  for (const row of [
    { ...observation, feed_consumption: null, mortality: 2 },
    { ...observation, average_weight: 0, mortality: 2 },
    { ...observation, feed_consumption: -1, mortality: 2 },
    { ...observation, average_weight: Number.NaN, mortality: 2 },
  ]) {
    const result = evaluateThresholds(calculateBatchIndicators([row]), policy);
    assert.equal(result.risk, null);
    assert.ok(result.findings.some(finding => finding.level === 'missing'));
    assert.ok(result.findings.some(finding => finding.level === 'critical'));
  }
});

test('recorded zero feed is measured and an inclusive warning boundary is moderate risk', () => {
  const zero = calculateBatchIndicators([{ ...observation, feed_consumption: 0 }]);
  assert.equal(zero.feedKgPerWeanedPiglet, 0);
  assert.equal(evaluateThresholds(zero, policy).risk, 'CRITICAL');
  const warning = calculateBatchIndicators([{ ...observation, piglets_weaned: 9, mortality: 1, feed_consumption: 36 }]);
  assert.equal(warning.mortalityPercent, 10);
  const result = evaluateThresholds(warning, policy);
  assert.equal(result.risk, 'AT_RISK');
  assert.equal(result.findings[0].threshold, 10);
});

test('highest triggered severity wins and serial dated weights use the same cohort', () => {
  const latest = { ...observation, mortality: 2, average_weight: 4 };
  const earlier = { ...observation, id: 'prior', weaning_date: new Date('2025-02-01'), average_weight: 3 };
  const indicators = calculateBatchIndicators([latest, earlier]);
  assert.equal(indicators.mortalityPercent, 20);
  assert.equal(indicators.weightChangeKg, 1);
  assert.equal(indicators.feedConsumptionKg, 32);
  const result = evaluateThresholds(indicators, policy);
  assert.equal(result.risk, 'CRITICAL');
  assert.deepEqual(result.findings.map(finding => finding.level), ['critical', 'warning']);
});

test('absent records, unusable denominators, or missing policy never produce low risk', () => {
  const empty = calculateBatchIndicators([]);
  assert.ok(Object.values(empty).every(value => value === null));
  assert.equal(evaluateThresholds(empty, policy).risk, null);
  const invalid = calculateBatchIndicators([{ ...observation, piglets_weaned: -1 }]);
  assert.equal(invalid.mortalityPercent, null);
  assert.equal(evaluateThresholds(invalid, policy).risk, null);
  assert.equal(evaluateThresholds(calculateBatchIndicators([observation])).risk, null);
});

test('invalid directions, out-of-range values, and missing approval are rejected', () => {
  assert.equal(healthPolicySchema.safeParse(policy).success, true);
  for (const invalid of [
    { ...policy, mortalityPercent: { atRisk: 20, critical: 10 } },
    { ...policy, mortalityPercent: { atRisk: 10, critical: 101 } },
    { ...policy, feedKgPerWeanedPiglet: { atRisk: 1, critical: 1 } },
    { ...policy, averageWeightKg: { atRisk: 2, critical: 0 } },
    { ...policy, basis: '' },
  ]) assert.equal(healthPolicySchema.safeParse(invalid).success, false);
});

test('AI history counts only distinct complete observation dates and keeps their actual order', () => {
  const complete = { ...observation, weaning_date: new Date('2025-02-10') };
  const missing = { ...observation, weaning_date: new Date('2025-02-11'), feed_consumption: null };
  assert.deepEqual(dailyModelObservations([complete, { ...complete, id: 'duplicate' }, missing, observation])
    .map(day => day.date), ['2025-02-02', '2025-02-10']);
});

test('AI checks the latest 30 complete dates, validates alert factors and exposes service failures', async t => {
  const observations = dailyModelObservations(Array.from({ length: 31 }, (_, day) => ({
    ...observation, weaning_date: new Date(Date.UTC(2025, 0, 1 + day)),
  })));
  const endpoint = new URL('https://model.example/assess');
  const features = ['mortalityPercent', 'feedKgPerWeanedPiglet', 'averageWeightKg'] as const;
  const input = observations.slice(1).map(record => features.map(feature => record[feature]));
  const baseline = input.map(() => [0, 0, 0]);
  const gradients = Array.from({ length: 17 }, () => input.map(() => [0, 0.1, 0.2]));
  const trace = {
    targetRisk: 'AT_RISK', modelVersion: 'test-model', baselineId: 'example', features, input, baseline, gradients,
    scoreAtInput: 42, scoreAtBaseline: 0,
  };
  const valid = { status: 'ready', risk: 'AT_RISK', modelVersion: 'test-model', explanationTrace: trace };
  let modelResponse = () => Response.json(valid);
  const request = t.mock.method(globalThis, 'fetch', async (_url: URL, init: RequestInit) => {
    assert.deepEqual(JSON.parse(String(init.body)), { schemaVersion: 1, observations: observations.slice(1) });
    assert.equal(init.redirect, 'error');
    return modelResponse();
  });
  assert.equal((await checkBatchHealthModel(observations.slice(0, 29), endpoint)).status, 'insufficient_history');
  assert.equal(request.mock.callCount(), 0);
  const result = await checkBatchHealthModel(observations, endpoint);
  assert.equal(result.status, 'ready');
  if (result.status === 'ready') {
    assert.equal(result.from, '2025-01-02');
    assert.deepEqual(result.explanation?.contributions.map(row => row.feature),
      ['averageWeightKg', 'feedKgPerWeanedPiglet', 'mortalityPercent']);
  }
  modelResponse = () => Response.json({ ...valid, explanationTrace: { ...trace, input: baseline } });
  assert.equal((await checkBatchHealthModel(observations, endpoint)).status, 'invalid_explanation');
  modelResponse = () => Response.json({ status: 'retraining' });
  assert.equal((await checkBatchHealthModel(observations, endpoint)).status, 'retraining');
  modelResponse = () => new Response(null, { status: 503 });
  assert.equal((await checkBatchHealthModel(observations, endpoint)).status, 'unavailable');
  modelResponse = () => new Response('not JSON');
  assert.equal((await checkBatchHealthModel(observations, endpoint)).status, 'invalid_response');
  modelResponse = () => { throw new DOMException('Test timeout', 'TimeoutError'); };
  assert.equal((await checkBatchHealthModel(observations, endpoint)).status, 'timeout');
});
