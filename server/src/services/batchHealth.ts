import { createHash } from 'node:crypto';
import { Prisma, type BatchHealthPrediction, type BatchHealthRisk, type WeaningRecord } from '@prisma/client';
import { z } from 'zod';
import prisma from '../config/db';
import { healthPolicy, healthModelUrl, inferenceTimeoutMs, type HealthPolicy } from '../config/batchHealth';
import { batchHealthFeatures, explainBatchAlert } from './batchHealthExplanation';
import { logBatchHealthAssessment, type ModelFailure } from './batchHealthFallbackLog';

type WeaningIndicators = Pick<WeaningRecord,
  'id' | 'litter_id' | 'farrow_id' | 'piglets_weaned' | 'mortality' | 'feed_consumption' | 'average_weight'>;

export function calculateBatchIndicators(records: WeaningIndicators[]) {
  const cohorts = new Map<string, WeaningIndicators>();
  for (const row of records) {
    const key = row.litter_id?.trim() ? `litter:${row.litter_id.trim()}`
      : row.farrow_id ? `farrow:${row.farrow_id}` : `record:${row.id}`;
    if (!cohorts.has(key)) cohorts.set(key, row);
  }

  const latest = [...cohorts.values()];
  const validCount = (value: number) => Number.isSafeInteger(value) && value >= 0;
  const weaned = latest.every(row => validCount(row.piglets_weaned))
    ? latest.reduce((sum, row) => sum + row.piglets_weaned, 0) : null;
  const deaths = latest.every(row => validCount(row.mortality))
    ? latest.reduce((sum, row) => sum + row.mortality, 0) : null;
  const cohortSize = weaned !== null && deaths !== null ? weaned + deaths : 0;
  const hasFeed = latest.every(row => row.feed_consumption !== null && Number.isFinite(row.feed_consumption) && row.feed_consumption >= 0);
  const weighedCohorts = latest.filter(row => row.piglets_weaned > 0);
  const hasWeights = weighedCohorts.every(row => Number.isFinite(row.average_weight) && row.average_weight > 0);
  const finite = (value: number) => Number.isFinite(value) ? value : null;
  return {
    mortalityPercent: cohortSize > 0 && deaths !== null ? (deaths / cohortSize) * 100 : null,
    feedKgPerWeanedPiglet: weaned && hasFeed
      ? finite(latest.reduce((sum, row) => sum + (row.feed_consumption ?? 0), 0) / weaned) : null,
    averageWeightKg: weaned && hasWeights
      ? finite(weighedCohorts.reduce((sum, row) => sum + row.average_weight * row.piglets_weaned, 0) / weaned) : null,
  };
}

type Indicators = ReturnType<typeof calculateBatchIndicators>;
type Indicator = keyof Indicators;

export function evaluateThresholds(indicators: Indicators, policy: HealthPolicy) {
  const signals: { indicator: Indicator; severity: Exclude<BatchHealthRisk, 'NORMAL'> }[] = [];
  const missing: Indicator[] = [];
  for (const indicator of batchHealthFeatures) {
    const value = indicators[indicator];
    if (value === null) {
      missing.push(indicator);
      continue;
    }
    const { atRisk, critical } = policy[indicator];
    const higherIsWorse = indicator === 'mortalityPercent';
    const meets = (threshold: number) => higherIsWorse ? value >= threshold : value <= threshold;
    if (meets(critical)) signals.push({ indicator, severity: 'CRITICAL' });
    else if (meets(atRisk)) signals.push({ indicator, severity: 'AT_RISK' });
  }

  let risk: BatchHealthRisk | null;
  if (signals.some(signal => signal.severity === 'CRITICAL')) risk = 'CRITICAL';
  else if (signals.length) risk = 'AT_RISK';
  else risk = missing.length ? null : 'NORMAL';
  return { risk, signals, missing };
}

const inferenceSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ready'),
    risk: z.enum(['NORMAL', 'AT_RISK', 'CRITICAL']),
    modelVersion: z.string().trim().min(1).max(160),
    explanationTrace: z.unknown().optional(),
  }),
  z.object({ status: z.enum(['retraining', 'unavailable']) }),
]);

type ModelResult = ({ ok: false } & ModelFailure) | {
  ok: true;
  risk: BatchHealthRisk;
  modelVersion: string;
  explanationTrace?: unknown;
};

async function tryModel(batchNumber: string, indicators: Indicators, url: URL | null | undefined, timeoutMs: number): Promise<ModelResult> {
  if (!url) return { ok: false, reason: 'model_not_configured', modelAvailability: 'not_configured' };
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batchNumber, indicators }),
      signal,
      redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return {
        ok: false, reason: 'model_unavailable', modelAvailability: 'unavailable',
        errorDetails: { code: 'HTTP_ERROR', httpStatus: response.status },
      };
    }
    const raw: unknown = await response.json().catch(error => {
      if (error instanceof SyntaxError) return null;
      throw error;
    });
    const parsed = inferenceSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false, reason: 'model_invalid_output', modelAvailability: 'invalid_response',
        errorDetails: { code: 'INVALID_PREDICTION' },
      };
    }
    if (parsed.data.status === 'retraining') {
      return { ok: false, reason: 'model_retraining', modelAvailability: 'retraining' };
    }
    if (parsed.data.status !== 'ready') {
      return { ok: false, reason: 'model_unavailable', modelAvailability: 'unavailable' };
    }
    return { ok: true, risk: parsed.data.risk, modelVersion: parsed.data.modelVersion, explanationTrace: parsed.data.explanationTrace };
  } catch {
    return {
      ok: false, reason: 'model_unavailable', modelAvailability: 'unavailable',
      errorDetails: { code: signal.aborted ? 'TIMEOUT' : 'REQUEST_FAILED' },
    };
  }
}

export async function resolveBatchHealth(
  batchNumber: string,
  indicators: Indicators,
  policy: HealthPolicy | null | undefined = healthPolicy,
  url: URL | null | undefined = healthModelUrl,
  timeoutMs = inferenceTimeoutMs,
) {
  const model = await tryModel(batchNumber, indicators, url, timeoutMs);
  if (model.ok) {
    const explanation = model.risk === 'NORMAL' ? undefined
      : explainBatchAlert(model.explanationTrace, model.risk, model.modelVersion);
    return {
      risk: model.risk,
      source: 'LSTM',
      evidence: { modelVersion: model.modelVersion, ...(explanation !== undefined ? { explanation } : {}) },
    } as const;
  }
  if (!policy) {
    const batchReference = logBatchHealthAssessment(batchNumber, model, null, indicators, 'thresholds_not_configured');
    return { risk: null, reason: 'thresholds_not_configured', fallbackReason: model.reason, batchReference } as const;
  }

  const rules = evaluateThresholds(indicators, policy);
  const batchReference = logBatchHealthAssessment(batchNumber, model, rules.risk, indicators,
    rules.risk ? 'classified' : 'insufficient_indicators');
  if (!rules.risk) {
    return { risk: null, reason: 'insufficient_indicators', fallbackReason: model.reason, batchReference, missing: rules.missing } as const;
  }
  return {
    risk: rules.risk,
    source: 'RULE_BASED',
    evidence: { reason: model.reason, batchReference, policy, signals: rules.signals, missing: rules.missing },
  } as const;
}

type Assessment = Extract<Awaited<ReturnType<typeof resolveBatchHealth>>, { source: string }>;

async function savePrediction(batchNumber: string, indicators: Indicators, assessment: Assessment, checkedAt: Date) {
  const data = { ...assessment, indicators, batch_number: batchNumber, checked_at: checkedAt };
  const fingerprint = createHash('sha256').update(JSON.stringify({ ...assessment, indicators })).digest('hex');
  return prisma.$transaction(async tx => {
    // Keep history for changes and serialize updates of the same batch across API instances.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${batchNumber}, 0))`;
    const latest = await tx.batchHealthPrediction.findFirst({
      where: { batch_number: batchNumber },
      orderBy: [{ checked_at: 'desc' }, { recorded_at: 'desc' }, { id: 'desc' }],
    });
    if (latest && latest.checked_at > checkedAt) return latest;
    if (latest?.fingerprint === fingerprint) {
      return tx.batchHealthPrediction.update({ where: { id: latest.id }, data: { checked_at: checkedAt } });
    }
    return tx.batchHealthPrediction.create({ data: { ...data, fingerprint } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

function publicPrediction({ id, risk, source, indicators, evidence, recorded_at, checked_at }: BatchHealthPrediction) {
  return { id, risk, source, indicators, evidence, recorded_at, checked_at };
}

async function runAssessment(batchNumber: string) {
  const checkedAt = new Date();
  const rows = await prisma.weaningRecord.findMany({
    where: { batch_number: batchNumber },
    orderBy: [{ weaning_date: 'desc' }, { created_at: 'desc' }, { id: 'desc' }],
    select: {
      id: true, litter_id: true, farrow_id: true, piglets_weaned: true, mortality: true,
      feed_consumption: true, average_weight: true,
    },
  });
  if (!rows.length) return null;
  const indicators = calculateBatchIndicators(rows);
  const outcome = await resolveBatchHealth(batchNumber, indicators);
  if (outcome.risk === null) return { ...outcome, source: null, indicators, checked_at: checkedAt };
  return publicPrediction(await savePrediction(batchNumber, indicators, outcome, checkedAt));
}

const inFlight = new Map<string, ReturnType<typeof runAssessment>>();

export function assessBatchHealth(batchNumber: string) {
  const pending = inFlight.get(batchNumber);
  if (pending) return pending;
  const assessment = runAssessment(batchNumber).finally(() => inFlight.delete(batchNumber));
  inFlight.set(batchNumber, assessment);
  return assessment;
}
