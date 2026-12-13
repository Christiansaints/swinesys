import { z } from 'zod';

const optionalMeasurement = z.preprocess(value => value === '' ? null : value, z.number().nullable());

export const performanceInput = z.strictObject({
  pig_id: z.string().trim().min(1),
  current_weight: z.number().nonnegative(),
  daily_gain: optionalMeasurement,
  feed_intake: optionalMeasurement,
  feed_conversion_ratio: optionalMeasurement,
  health_score: z.preprocess(value => value === '' ? null : value, z.int32().nullable()),
  growth_rate: z.string().nullable(),
  reproductive_performance: z.string().nullable(),
  mortality_risk: z.string().nullable(),
  overall_status: z.string().nullable(),
}).partial();

export const financialInput = z.strictObject({
  transaction_type: z.string().trim().min(1),
  category: z.string().trim().min(1),
  description: z.string().trim(),
  amount: z.number(),
  payment_method: z.string().nullable(),
  transaction_date: z.string().refine(value => Number.isFinite(Date.parse(value)), 'Enter a valid transaction date'),
  staff_id: z.string().nullable(),
  receipt_status: z.string().nullable(),
  notes: z.string().nullable(),
  quantity: optionalMeasurement,
  unit_price: optionalMeasurement,
  supplier: z.string().nullable(),
  receipt_number: z.string().nullable(),
  reference_id: z.string().nullable(),
}).partial();
