import { z } from 'zod';
import { integerEnv } from '../config/integerEnv';
import { batchHealthFeatures, explainBatchAlert } from './batchHealthExplanation';

export const minimumObservationDays = 30;
type Measurements = Record<typeof batchHealthFeatures[number], number>;
export type ModelObservation = Measurements & { date: string };
const responseLimit = 1024 * 1024;

const responseSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ready'),
    risk: z.enum(['NORMAL', 'AT_RISK', 'CRITICAL']),
    modelVersion: z.string().trim().min(1).max(160),
    explanationTrace: z.unknown().optional(),
  }),
  z.object({ status: z.literal('retraining') }),
  z.object({ status: z.literal('unavailable') }),
]);

function modelEndpoint() {
  const raw = process.env.BATCH_HEALTH_LSTM_URL?.trim();
  if (!raw) return undefined;
  const url = URL.parse(raw);
  return url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !url.hash ? url : null;
}

async function readModelResponse(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > responseLimit) {
        void reader.cancel().catch(() => {});
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(body + decoder.decode());
  } catch {
    return null;
  }
}

export async function checkBatchHealthModel(observations: ModelObservation[], endpoint = modelEndpoint()) {
  const history = { availableDays: observations.length, requiredDays: minimumObservationDays };
  const fallback = <T extends string>(status: T) => ({ status, ...history });
  if (endpoint === undefined) return fallback('not_configured');
  if (endpoint === null) return fallback('invalid_configuration');
  if (observations.length < minimumObservationDays) return fallback('insufficient_history');
  let timeoutMs: number;
  try {
    timeoutMs = integerEnv('BATCH_HEALTH_LSTM_TIMEOUT_MS', 2000, 100, 30_000);
  } catch {
    return fallback('invalid_configuration');
  }
  const window = observations.slice(-minimumObservationDays);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({ schemaVersion: 1, observations: window }),
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return fallback('unavailable');
    }
    const parsed = responseSchema.safeParse(await readModelResponse(response));
    if (!parsed.success) return fallback('invalid_response');
    const model = parsed.data;
    if (model.status !== 'ready') return fallback(model.status);
    const explanation = model.risk === 'NORMAL' ? null
      : explainBatchAlert(model.explanationTrace, model.risk, model.modelVersion, window);
    if (model.risk !== 'NORMAL' && !explanation) return fallback('invalid_explanation');
    return { status: 'ready', ...history, risk: model.risk, version: model.modelVersion, explanation,
      from: window[0].date, through: window[window.length - 1].date } as const;
  } catch (error) {
    return fallback(error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'unavailable');
  }
}
