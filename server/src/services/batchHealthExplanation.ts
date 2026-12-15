import { z } from 'zod';

export const batchHealthFeatures = ['mortalityPercent', 'feedKgPerWeanedPiglet', 'averageWeightKg'] as const;
const alertRisk = z.enum(['AT_RISK', 'CRITICAL']);
const sequence = z.array(z.array(z.number()).min(1).max(batchHealthFeatures.length)).min(1).max(256);

const traceSchema = z.object({
  targetRisk: alertRisk,
  modelVersion: z.string().trim().min(1).max(160),
  baselineId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/),
  features: z.array(z.enum(batchHealthFeatures)).min(1).max(batchHealthFeatures.length),
  input: sequence,
  baseline: sequence,
  gradients: z.array(sequence).min(17).max(129),
  scoreAtInput: z.number(),
  scoreAtBaseline: z.number(),
});

export function explainBatchAlert(rawTrace: unknown, risk: z.infer<typeof alertRisk>, modelVersion: string,
  observations?: ReadonlyArray<Record<typeof batchHealthFeatures[number], number>>) {
  const parsed = traceSchema.safeParse(rawTrace);
  if (!parsed.success) return null;
  const { targetRisk, modelVersion: traceVersion, baselineId, features, input, baseline, gradients, scoreAtInput, scoreAtBaseline } = parsed.data;
  if (targetRisk !== risk || traceVersion !== modelVersion || new Set(features).size !== features.length) return null;
  if (![input, baseline, ...gradients].every(tensor =>
    tensor.length === input.length && tensor.every(step => step.length === features.length)
  )) return null;
  if (observations && (features.length !== batchHealthFeatures.length || input.length !== observations.length ||
    input.some((row, step) => row.some((value, column) => Math.abs(value - observations[step][features[column]]) > 1e-8)))) {
    return null;
  }

  // Integrate each input gradient along the baseline-to-input path, then aggregate time steps by feature.
  const intervals = gradients.length - 1;
  const contributions = features.map((feature, column) => {
    const contribution = input.reduce((sum, row, step) => {
      const meanGradient = gradients.reduce((total, sample, index) => {
        const endpoint = index === 0 || index === intervals;
        return total + sample[step][column] * (endpoint ? 0.5 : 1);
      }, 0) / intervals;
      return sum + (row[column] - baseline[step][column]) * meanGradient;
    }, 0);
    return { feature, contribution };
  });

  const scoreChange = scoreAtInput - scoreAtBaseline;
  const totalContribution = contributions.reduce((total, item) => total + item.contribution, 0);
  const completenessError = Math.abs(scoreChange - totalContribution);
  const tolerance = Math.max(1e-6, Math.abs(scoreChange) * 0.05);
  if (!Number.isFinite(completenessError) || completenessError > tolerance) return null;

  return {
    method: 'INTEGRATED_GRADIENTS',
    targetRisk,
    baselineId,
    completenessError,
    contributions: contributions.sort((left, right) => Math.abs(right.contribution) - Math.abs(left.contribution)),
  } as const;
}
