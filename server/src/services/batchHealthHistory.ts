import { z } from 'zod';
import { Prisma } from '@prisma/client';
import prisma from '../config/db';
import { weaningDraftRemarks } from './breedingLifecycle';

export const historyQuery = z.strictObject({
  batch: z.string().min(1).max(400),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine(query => !query.from || !query.to || query.from <= query.to);

type HistoryQuery = z.infer<typeof historyQuery>;
const limit = 250;

function range({ from, to }: HistoryQuery) {
  return {
    gte: from ? new Date(from) : undefined,
    lt: to ? new Date(new Date(to).getTime() + 86_400_000) : undefined,
  };
}

const assessmentFields = {
  id: true, risk: true, source: true, indicators: true, evidence: true, recorded_at: true, checked_at: true,
} satisfies Prisma.BatchHealthPredictionSelect;

export async function batchOptions() {
  const [mostRecentCompleted, weaning, batches] = await Promise.all([
    prisma.weaningRecord.findFirst({
      where: {
        batch_number: { not: '' }, weaning_date: { lte: new Date() },
        OR: [{ remarks: null }, { remarks: { not: weaningDraftRemarks } }],
      },
      orderBy: [{ weaning_date: 'desc' }, { created_at: 'desc' }, { id: 'desc' }],
      select: { batch_number: true },
    }),
    prisma.weaningRecord.groupBy({ by: ['batch_number'], orderBy: [{ _max: { weaning_date: 'desc' } }, { batch_number: 'asc' }] }),
    prisma.farmBatch.findMany({ select: { number: true }, orderBy: { number: 'asc' } }),
  ]);
  return [...new Set([mostRecentCompleted?.batch_number ?? '', ...weaning.map(row => row.batch_number),
    ...batches.map(row => row.number)])].filter(value => value.trim());
}

export async function readHistory(query: HistoryQuery, through?: Date) {
  const rows = await prisma.batchHealthPrediction.findMany({
    where: { batch_number: query.batch, recorded_at: { ...range(query), lte: through } },
    orderBy: [{ recorded_at: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    select: assessmentFields,
  });
  return { rows: rows.slice(0, limit).reverse(), truncated: rows.length > limit };
}

export async function readTimeline(query: HistoryQuery) {
  const now = new Date();
  const dates = { ...range(query), lte: now };
  const [history, treatments, weanings, allLitterUses] = await Promise.all([
    readHistory(query, now),
    prisma.healthRecord.findMany({
      where: { batch_number: query.batch, treatment_date: dates },
      include: { assessment: { select: { id: true, risk: true, source: true, recorded_at: true } } },
      orderBy: [{ treatment_date: 'desc' }, { id: 'desc' }], take: limit + 1,
    }),
    prisma.weaningRecord.findMany({
      where: { batch_number: query.batch },
      select: { farrow_id: true, litter_id: true, weaning_date: true, mortality: true, remarks: true, average_weight: true, feed_consumption: true, id: true },
    }),
    prisma.weaningRecord.findMany({
      where: { litter_id: { not: null }, batch_number: { not: query.batch } },
      distinct: ['litter_id'], select: { litter_id: true },
    }),
  ]);
  const otherLitters = new Set(allLitterUses.map(row => row.litter_id));
  const litters = weanings.flatMap(row => row.litter_id && !otherLitters.has(row.litter_id) ? [row.litter_id] : []);
  const farrowIds = [...new Set(weanings.flatMap(row => row.farrow_id ? [row.farrow_id] : []))];
  const [events, farrows] = await Promise.all([
    prisma.pigletHistory.findMany({
      where: { event_date: dates, OR: [
        { batch_id: { in: [query.batch, ...litters] } },
        ...farrowIds.map(id => ({ notes: { contains: '[farrow:' + id + ']' } })),
      ] },
      orderBy: [{ event_date: 'desc' }, { id: 'desc' }], take: limit + 1,
    }),
    prisma.farrowRecord.findMany({
      where: { id: { in: farrowIds }, farrow_date: dates, mortality: { gt: 0 } },
      select: { id: true, farrow_date: true, mortality: true },
    }),
  ]);
  const withinRange = (date: Date) => date <= now && (!dates.gte || date >= dates.gte) && (!dates.lt || date < dates.lt);
  const rows = [
    ...history.rows.map(data => ({ kind: 'assessment' as const, date: data.recorded_at, data })),
    ...treatments.map(data => ({ kind: 'treatment' as const, date: data.treatment_date, data })),
    ...events.map(event => ({
      kind: 'piglet_event' as const,
      date: event.event_date,
      data: { ...event, notes: event.notes?.replace(/\s*\[farrow:[^\]\s]+\]\s*$/, '') || null },
    })),
    ...farrows.filter(row => !events.some(event => event.notes?.includes('[farrow:' + row.id + ']')))
      .map(data => ({ kind: 'farrowing_mortality' as const, date: data.farrow_date, data })),
    ...weanings.filter(row => row.mortality > 0 && withinRange(row.weaning_date))
      .map(data => ({ kind: 'weaning_mortality' as const, date: data.weaning_date, data })),
  ].sort((left, right) => right.date.getTime() - left.date.getTime() || left.data.id.localeCompare(right.data.id));
  return { rows: rows.slice(0, limit).reverse(), truncated: history.truncated || rows.length > limit };
}
