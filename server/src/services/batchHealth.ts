import { createHash } from 'node:crypto';
import { Prisma, type BatchHealthRisk, type BatchHealthSource, type WeaningRecord } from '@prisma/client';
import prisma from '../config/db';
import type { HealthPolicy } from '../config/batchHealth';
import { currentBatchHealthPolicy } from './batchHealthPolicy';
import { weaningDraftRemarks } from './breedingLifecycle';
import { checkBatchHealthModel, type ModelObservation } from './batchHealthModel';

type WeaningObservation = Pick<WeaningRecord,
  'id' | 'litter_id' | 'farrow_id' | 'weaning_date' | 'piglets_weaned' | 'mortality' | 'feed_consumption' | 'average_weight'>;

function cohortKey(row: WeaningObservation) {
  if (row.litter_id?.trim()) return 'litter:' + row.litter_id.trim();
  return row.farrow_id ? 'farrow:' + row.farrow_id : 'record:' + row.id;
}

export function calculateBatchIndicators(records: WeaningObservation[]) {
  const cohorts = new Map<string, WeaningObservation[]>();
  for (const record of records) {
    const key = cohortKey(record);
    const cohort = cohorts.get(key);
    if (cohort) cohort.push(record);
    else cohorts.set(key, [record]);
  }

  const latest = [...cohorts.values()].map(rows => rows[0]);
  const validCount = (value: number) => Number.isSafeInteger(value) && value >= 0;
  const weaned = latest.length && latest.every(row => validCount(row.piglets_weaned))
    ? latest.reduce((sum, row) => sum + row.piglets_weaned, 0) : null;
  const deaths = latest.length && latest.every(row => validCount(row.mortality))
    ? latest.reduce((sum, row) => sum + row.mortality, 0) : null;
  const cohortSize = weaned !== null && deaths !== null ? weaned + deaths : 0;
  const finite = (value: number) => Number.isFinite(value) ? value : null;
  const hasFeed = latest.length && latest.every(row => row.feed_consumption !== null &&
    Number.isFinite(row.feed_consumption) && row.feed_consumption >= 0);
  const feedConsumptionKg = hasFeed
    ? finite(latest.reduce((sum, row) => sum + (row.feed_consumption ?? 0), 0)) : null;
  const weighedCohorts = latest.filter(row => row.piglets_weaned > 0);
  const validWeight = (row: WeaningObservation) => Number.isFinite(row.average_weight) && row.average_weight > 0;
  const hasWeights = weighedCohorts.every(validWeight);
  const weightChanges = weighedCohorts.map(row => {
    const previous = cohorts.get(cohortKey(row))?.find(candidate => candidate.weaning_date < row.weaning_date);
    return previous && validWeight(previous) ? (row.average_weight - previous.average_weight) * row.piglets_weaned : null;
  });
  return {
    mortalityPercent: cohortSize > 0 && deaths !== null ? (deaths / cohortSize) * 100 : null,
    feedConsumptionKg,
    feedKgPerWeanedPiglet: weaned && feedConsumptionKg !== null ? finite(feedConsumptionKg / weaned) : null,
    averageWeightKg: weaned && hasWeights
      ? finite(weighedCohorts.reduce((sum, row) => sum + row.average_weight * row.piglets_weaned, 0) / weaned) : null,
    weightChangeKg: weaned && hasWeights && weightChanges.every(value => value !== null)
      ? finite(weightChanges.reduce((sum, value) => sum + value, 0) / weaned) : null,
  };
}

const rules = [
  { key: 'mortalityPercent', label: 'Mortality', unit: '%', direction: 'above' },
  { key: 'feedKgPerWeanedPiglet', label: 'Feed per weaned piglet', unit: ' kg', direction: 'below' },
  { key: 'averageWeightKg', label: 'Average weaning weight', unit: ' kg', direction: 'below' },
] as const;

export function dailyModelObservations(records: WeaningObservation[]): ModelObservation[] {
  const byDate = new Map<string, WeaningObservation[]>();
  for (const row of records) {
    const date = row.weaning_date.toISOString().slice(0, 10);
    const entries = byDate.get(date);
    if (entries) entries.push(row);
    else byDate.set(date, [row]);
  }
  return [...byDate.entries()].sort(([left], [right]) => left.localeCompare(right)).flatMap(([date, rows]) => {
    const { mortalityPercent, feedKgPerWeanedPiglet, averageWeightKg } = calculateBatchIndicators(rows);
    if (mortalityPercent === null || feedKgPerWeanedPiglet === null || averageWeightKg === null) return [];
    return [{ date, mortalityPercent, feedKgPerWeanedPiglet, averageWeightKg }];
  });
}

type Indicators = ReturnType<typeof calculateBatchIndicators>;
type Finding = {
  indicator: typeof rules[number]['key'];
  level: 'warning' | 'critical' | 'missing';
  observedValue: number | null;
  threshold: number | null;
  message: string;
};

export function evaluateThresholds(indicators: Indicators, policy?: HealthPolicy) {
  const findings: Finding[] = [];
  for (const { key, label, unit, direction } of rules) {
    const value = indicators[key];
    if (value === null) {
      findings.push({ indicator: key, level: 'missing', observedValue: null, threshold: null,
        message: label + ' needs a complete, usable recording.' });
      continue;
    }
    if (!policy) continue;
    const { atRisk, critical } = policy[key];
    const reached = (limit: number) => direction === 'above' ? value >= limit : value <= limit;
    const level = reached(critical) ? 'critical' : reached(atRisk) ? 'warning' : null;
    if (level) {
      const threshold = level === 'critical' ? critical : atRisk;
      findings.push({ indicator: key, level, observedValue: value, threshold,
        message: label + ' is ' + (direction === 'above' ? 'at or above' : 'at or below') +
          ' the farm’s ' + level + ' threshold of ' + threshold + unit + '.' });
    }
  }
  const incomplete = findings.some(finding => finding.level === 'missing');
  const risk: BatchHealthRisk | null = !policy || incomplete ? null
    : findings.some(finding => finding.level === 'critical') ? 'CRITICAL'
    : findings.length ? 'AT_RISK' : 'NORMAL';
  return { risk, findings, incomplete };
}

async function saveAssessment(batchNumber: string, indicators: Indicators, risk: BatchHealthRisk | null,
  source: BatchHealthSource | null, evidence: Prisma.InputJsonValue, checkedAt: Date) {
  const fingerprint = createHash('sha256').update(JSON.stringify({ risk, source, indicators, evidence })).digest('hex');
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${batchNumber}, 0))`;
    await tx.farmBatch.upsert({ where: { number: batchNumber }, create: { number: batchNumber }, update: {} });
    const latest = await tx.batchHealthPrediction.findFirst({
      where: { batch_number: batchNumber },
      orderBy: [{ checked_at: 'desc' }, { recorded_at: 'desc' }, { id: 'desc' }],
    });
    if (latest && latest.checked_at > checkedAt) return undefined;
    if (latest?.fingerprint === fingerprint) {
      return tx.batchHealthPrediction.update({ where: { id: latest.id }, data: { checked_at: checkedAt } });
    }
    return tx.batchHealthPrediction.create({
      data: { batch_number: batchNumber, risk, source, indicators, evidence, fingerprint, checked_at: checkedAt },
    });
  });
}

async function runAssessment(batchNumber: string) {
  const checkedAt = new Date();
  const [rows, known, configuration] = await Promise.all([
    prisma.weaningRecord.findMany({
      where: { batch_number: batchNumber },
      orderBy: [{ weaning_date: 'desc' }, { created_at: 'desc' }, { id: 'desc' }],
      select: {
        id: true, litter_id: true, farrow_id: true, weaning_date: true, piglets_weaned: true, mortality: true,
        feed_consumption: true, average_weight: true, remarks: true,
      },
    }),
    prisma.farmBatch.findUnique({ where: { number: batchNumber }, select: { number: true } }),
    currentBatchHealthPolicy(),
  ]);
  if (!rows.length && !known) return null;
  const observations = rows.filter(row => row.weaning_date <= checkedAt && row.remarks !== weaningDraftRemarks);
  const nextWeaningDate = observations.length ? null
    : rows.filter(row => row.weaning_date > checkedAt).at(-1)?.weaning_date.toISOString().slice(0, 10) ?? null;
  const indicators = calculateBatchIndicators(observations);
  const model = await checkBatchHealthModel(dailyModelObservations(observations));
  const rulesResult = evaluateThresholds(indicators, configuration?.policy);
  const { incomplete } = rulesResult;
  const modelReady = model.status === 'ready';
  const risk = modelReady ? model.risk : rulesResult.risk;
  const source = modelReady ? 'LSTM' : risk === null ? null : 'RULE_BASED';
  const findings = modelReady ? [] : rulesResult.findings;
  const reason = modelReady ? null : nextWeaningDate ? 'future_weaning_date'
    : !observations.length ? 'no_completed_observations'
    : !configuration ? 'policy_not_configured'
    : incomplete ? 'insufficient_indicators' : null;
  const recommendations = modelReady
    ? [risk === 'NORMAL' ? 'Continue recording routine observations.' : 'Review the contributing measurements and follow the farm’s escalation procedure.']
    : [
    ...(!configuration ? ['Ask an administrator to save the farm’s approved assessment thresholds.'] : []),
    ...(nextWeaningDate ? ['If weaning has already occurred, correct the date in Weaning Records and enter the actual feed consumption when available.']
      : !observations.length ? ['Complete a dated weaning record for this batch.']
      : incomplete ? ['Review the missing weaning measurements and complete the original records.'] : []),
    ...(findings.some(finding => finding.level === 'critical') ? ['Flag the recorded critical deviation for review under your farm’s escalation procedure.']
      : findings.some(finding => finding.level === 'warning') ? ['Review the warning-level measurements against the original records and follow the farm’s monitoring procedure.'] : []),
    ...(risk === 'NORMAL' ? ['Continue recording measurements using the farm’s regular observation period.'] : []),
  ];
  const healthObservations = await prisma.healthRecord.findMany({
    where: { batch_number: batchNumber, treatment_date: { lte: checkedAt }, symptoms: { not: null } },
    orderBy: [{ treatment_date: 'desc' }, { id: 'desc' }],
    take: 5,
    select: { treatment_date: true, symptoms: true },
  }).then(records => records.flatMap(row => row.symptoms?.trim()
    ? [{ date: row.treatment_date.toISOString(), symptoms: row.symptoms.trim() }] : []));
  const evidence = {
    reason, nextWeaningDate, findings, recommendations,
    policyRevision: modelReady ? null : configuration?.policy.revision ?? null,
    policyVersionId: modelReady ? null : configuration?.versionId ?? null,
    policy: modelReady ? null : configuration?.policy ?? null,
    modelAvailability: model.status,
    modelHistory: { availableDays: model.availableDays, requiredDays: model.requiredDays },
    ...(modelReady ? { modelVersion: model.version, modelWindow: { from: model.from, through: model.through },
      explanation: model.explanation } : {}),
  };
  const stored = await saveAssessment(batchNumber, indicators, risk, source, evidence, checkedAt);
  const riskClassification = risk === 'NORMAL' ? 'low_risk' : risk === 'AT_RISK' ? 'moderate_risk'
    : risk === 'CRITICAL' ? 'high_risk' : 'insufficient_data';
  return {
    success: true, predictionMethod: modelReady ? 'lstm' : 'rule_based', modelAvailability: model.status,
    assessmentStatus: risk !== null ? 'completed' : !configuration ? 'configuration_required' : 'insufficient_data',
    riskClassification, healthIndicators: indicators, findings, recommendations, healthObservations,
    assessedAt: checkedAt, policyRevision: evidence.policyRevision,
    // Keep the established response fields for callers that display assessment history.
    id: stored?.id ?? null, risk, source, indicators, reason, evidence,
    checked_at: checkedAt, recorded_at: stored?.recorded_at ?? checkedAt,
  };
}

const inFlight = new Map<string, ReturnType<typeof runAssessment>>();

export function assessBatchHealth(batchNumber: string) {
  const pending = inFlight.get(batchNumber);
  if (pending) return pending;
  const assessment = runAssessment(batchNumber).finally(() => inFlight.delete(batchNumber));
  inFlight.set(batchNumber, assessment);
  return assessment;
}
