import 'dotenv/config';
import { z } from 'zod';

const lowThresholds = z.strictObject({
  atRisk: z.number().positive(),
  critical: z.number().nonnegative(),
}).refine(rule => rule.critical < rule.atRisk, 'critical must be below atRisk');

export const healthPolicySchema = z.strictObject({
  revision: z.string().trim().min(1).max(120),
  basis: z.string().trim().min(1).max(500),
  mortalityPercent: z.strictObject({
    atRisk: z.number().positive().max(100),
    critical: z.number().positive().max(100),
  }).refine(rule => rule.critical > rule.atRisk, 'critical must be above atRisk'),
  feedKgPerWeanedPiglet: lowThresholds,
  averageWeightKg: lowThresholds.refine(rule => rule.critical > 0, 'critical weight must be positive'),
});

export type HealthPolicy = z.infer<typeof healthPolicySchema>;

export function parseHealthPolicy(input: string): HealthPolicy {
  let decoded: unknown;
  try {
    decoded = JSON.parse(input);
  } catch {
    throw new Error('BATCH_HEALTH_THRESHOLDS must be valid JSON');
  }
  const result = healthPolicySchema.safeParse(decoded);
  if (!result.success) {
    const details = result.error.issues.map(issue => `${issue.path.join('.') || 'policy'}: ${issue.message}`).join(', ');
    throw new Error(`Invalid BATCH_HEALTH_THRESHOLDS: ${details}`);
  }
  return result.data;
}

const configuredThresholds = process.env.BATCH_HEALTH_THRESHOLDS?.trim();

export const environmentHealthPolicy = (() => {
  if (!configuredThresholds) return undefined;
  try {
    return parseHealthPolicy(configuredThresholds);
  } catch {
    console.warn('The environment batch health policy is invalid. An administrator can save a valid policy in Settings.');
    return undefined;
  }
})();
