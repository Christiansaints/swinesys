import { createHmac } from 'node:crypto';
import type { BatchHealthRisk } from '@prisma/client';
import { jwtSecret } from '../config/auth';
import type { batchHealthFeatures } from './batchHealthExplanation';

export type ModelFailure =
  | { reason: 'model_not_configured'; modelAvailability: 'not_configured' }
  | { reason: 'model_retraining'; modelAvailability: 'retraining' }
  | { reason: 'model_unavailable'; modelAvailability: 'unavailable'; errorDetails?: (
      | { code: 'HTTP_ERROR'; httpStatus: number }
      | { code: 'TIMEOUT' | 'REQUEST_FAILED' }
    ) }
  | { reason: 'model_invalid_output'; modelAvailability: 'invalid_response'; errorDetails: { code: 'INVALID_PREDICTION' } };

type Indicators = Record<(typeof batchHealthFeatures)[number], number | null>;

function getBatchReference(batchNumber: string) {
  return createHmac('sha256', jwtSecret)
    .update('batch-health-fallback\0').update(batchNumber).digest('hex');
}

let missingConfigurationLogged = false;

export function logBatchHealthAssessment(
  batchNumber: string,
  failure: ModelFailure,
  risk: BatchHealthRisk | null,
  indicators: Indicators,
  assessmentStatus: 'classified' | 'insufficient_indicators' | 'thresholds_not_configured',
) {
  const batchReference = getBatchReference(batchNumber);
  const unavailable = assessmentStatus === 'thresholds_not_configured';
  if (unavailable && failure.reason === 'model_not_configured') {
    if (missingConfigurationLogged) return batchReference;
    missingConfigurationLogged = true;
  }
  const { mortalityPercent, feedKgPerWeanedPiglet, averageWeightKg } = indicators;
  const line = JSON.stringify({
    event: unavailable ? 'batch_health_unavailable' : 'batch_health_fallback',
    timestamp: new Date().toISOString(),
    batchReference,
    reason: failure.reason,
    modelAvailability: failure.modelAvailability,
    predictionMethod: unavailable ? null : 'RULE_BASED',
    riskClassification: risk,
    assessmentStatus,
    healthIndicators: { mortalityPercent, feedKgPerWeanedPiglet, averageWeightKg },
    ...('errorDetails' in failure ? { errorDetails: failure.errorDetails } : {}),
  });
  if (unavailable) console.warn(line);
  else console.info(line);
  return batchReference;
}
