export const riskLabels = { NORMAL: 'Low Risk', AT_RISK: 'Moderate Risk', CRITICAL: 'High Risk' } as const;
export type AssessmentFinding = { indicator: string; level: 'warning' | 'critical' | 'missing'; message: string };
export type AssessmentEvidence = {
  reason?: string;
  nextWeaningDate?: string | null;
  findings?: AssessmentFinding[] | null;
  modelVersion?: string | null;
  modelAvailability?: string;
  modelHistory?: { availableDays: number; requiredDays: number };
  modelWindow?: { from: string; through: string };
  explanation?: {
    method: 'INTEGRATED_GRADIENTS';
    contributions: { feature: string; contribution: number }[];
  } | null;
};

export type Assessment = {
  id: string;
  risk: keyof typeof riskLabels | null;
  source: 'LSTM' | 'RULE_BASED' | null;
  indicators?: Record<string, number | null>;
  evidence?: AssessmentEvidence;
  recorded_at: string;
  checked_at?: string;
};
export const riskLabel = (value: Assessment['risk']) => value ? riskLabels[value] : 'Insufficient Data';
export const methodLabel = (value: Assessment['source']) => value === 'LSTM' ? 'LSTM' : value === 'RULE_BASED' ? 'Rule-based' : 'Unavailable';
export const healthHistoryChanged = 'swinesys-health-history-changed';

export function modelStatusMessage(evidence: AssessmentEvidence | undefined) {
  switch (evidence?.modelAvailability) {
    case 'ready':
      return evidence.modelVersion && 'Model version ' + evidence.modelVersion;
    case 'insufficient_history':
      return evidence.modelHistory && `AI needs ${evidence.modelHistory.requiredDays} days of complete batch data. ${evidence.modelHistory.availableDays} days are available.`;
    case 'not_configured':
    case 'invalid_configuration':
      return 'AI inference has not been configured for this installation.';
    case 'retraining':
      return 'AI model retraining is in progress.';
    case 'invalid_response':
    case 'invalid_explanation':
      return 'The AI response could not be validated.';
    case 'timeout':
    case 'unavailable':
      return 'The AI service is unavailable. SwineSys will try again on the next check.';
  }
}

export function unavailableReason(evidence: Assessment['evidence']) {
  switch (evidence?.reason) {
    case 'future_weaning_date':
      return evidence.nextWeaningDate
        ? 'The recorded weaning date is in the future (' + evidence.nextWeaningDate + ').'
        : 'The recorded weaning date is in the future.';
    case 'policy_not_configured':
      return 'An administrator needs to save approved batch health thresholds.';
    case 'thresholds_not_configured':
      return 'No approved thresholds were available for this earlier assessment.';
    case 'no_completed_observations':
      return 'No completed weaning observations.';
    case 'insufficient_indicators':
      return 'More recorded indicators are needed.';
    default:
      return undefined;
  }
}

export const thresholdFields = [
  { key: 'mortalityPercent', label: 'Mortality (%)', help: 'Warnings trigger at or above this percentage. Enter positive values up to 100, with critical higher than warning.' },
  { key: 'feedKgPerWeanedPiglet', label: 'Recorded feed per weaned piglet (kg)', help: 'Warnings trigger at or below this amount. Critical must be lower than warning. Use the same feed reporting period across batches.' },
  { key: 'averageWeightKg', label: 'Average weaning weight (kg)', help: 'Warnings trigger at or below this weight. Critical must be positive and lower than warning.' },
] as const;

export type ThresholdKey = typeof thresholdFields[number]['key'];
export type HealthPolicy = { revision: string; basis: string } & Record<ThresholdKey, { atRisk: number; critical: number }>;
