import { Router } from 'express';
import type { FarrowRecord, Prisma, WeaningRecord } from '@prisma/client';
import prisma from '../config/db';
import { authenticateToken } from '../middleware/authMiddleware';
import { isWeaningDraft, lockFarrow, weaningDraftRemarks } from '../services/breedingLifecycle';
import { resolveBreedingStockId } from '../utils/resolvePig';
import { createCrudRouter } from './crudFactory';

const router = Router();
router.use(authenticateToken);
const dates = ['date_born', 'weaning_date', 'maturity_due_date'];

async function normalize(body: Record<string, unknown>) {
  const data = { ...body };
  for (const field of dates) {
    if (typeof data[field] === 'string' && data[field]) data[field] = new Date(data[field]);
  }
  if (typeof data.sow_id === 'string' && data.sow_id) data.sow_id = await resolveBreedingStockId(data.sow_id);
  if (data.remarks === weaningDraftRemarks) data.remarks = null;
  delete data.id;
  delete data.created_at;
  return data;
}

function sourceFields(farrow: FarrowRecord) {
  return { farrow_id: farrow.id, sow_id: farrow.sow_id, date_born: farrow.farrow_date, litter_id: farrow.litter_id, boar_id: farrow.boar_id };
}

function remainingCount(weaned: number, mortality: number) {
  return Math.max(0, weaned - mortality);
}

router.get('/', async (_req, res) => {
  const records = await prisma.weaningRecord.findMany({
    orderBy: { created_at: 'desc' },
    include: { sow: true },
  });
  const ids = records.flatMap(record => record.farrow_id ? [record.farrow_id] : []);
  const farrows = ids.length ? await prisma.farrowRecord.findMany({
    where: { id: { in: ids } },
    select: { id: true, mortality: true },
  }) : [];
  const mortalityByFarrow = new Map(farrows.map(farrow => [farrow.id, farrow.mortality]));
  res.json(records.map(record => ({
    ...record,
    is_draft: isWeaningDraft(record),
    farrow_mortality: mortalityByFarrow.get(record.farrow_id ?? '') ?? 0,
  })));
});

router.post('/', async (req, res) => {
  try {
    const data = await normalize(req.body ?? {}) as Prisma.WeaningRecordUncheckedCreateInput;
    const outcome = await prisma.$transaction(async tx => {
      if (!data.farrow_id) {
        const mortality = data.mortality ?? 0;
        const record = await tx.weaningRecord.create({
          data: { ...data, mortality, total_left: remainingCount(data.piglets_weaned, mortality) },
        });
        return { record, created: true };
      }
      const farrow = await lockFarrow(tx, data.farrow_id);
      const linked = await tx.weaningRecord.findFirst({
        where: { farrow_id: farrow.id },
        orderBy: { created_at: 'asc' },
      });
      if (linked && !isWeaningDraft(linked)) return null;
      const mortality = data.mortality ?? linked?.mortality ?? 0;
      const payload = {
        ...data,
        ...sourceFields(farrow),
        batch_number: linked?.batch_number || data.batch_number || `BATCH-${farrow.litter_id || farrow.id.slice(0, 8)}`,
        remarks: data.remarks ?? null,
        mortality,
        total_left: remainingCount(data.piglets_weaned, mortality),
      };
      if (linked) return { record: await tx.weaningRecord.update({ where: { id: linked.id }, data: payload }), created: false };
      return { record: await tx.weaningRecord.create({ data: payload }), created: true };
    });
    if (!outcome) {
      res.status(409).json({ error: 'This farrowing already has a weaning record. Edit that record to update it.' });
      return;
    }
    res.status(outcome.created ? 201 : 200).json(outcome.record);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save weaning record.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const data = await normalize(req.body ?? {});
    const id = req.params.id;
    const record = await prisma.$transaction(async tx => {
      const link = await tx.weaningRecord.findUniqueOrThrow({ where: { id }, select: { farrow_id: true } });
      const farrow = link.farrow_id
        ? await tx.farrowRecord.findUnique({ where: { id: link.farrow_id } })
        : null;
      const parent = farrow ? sourceFields(await lockFarrow(tx, farrow.id)) : {};
      const [existing] = await tx.$queryRaw<WeaningRecord[]>`
        SELECT * FROM "WeaningRecord" WHERE id = ${id} FOR UPDATE
      `;
      if (!existing) throw new Error('The weaning record no longer exists.');
      delete data.farrow_id;
      const weaned = typeof data.piglets_weaned === 'number' ? data.piglets_weaned : existing.piglets_weaned;
      const mortality = typeof data.mortality === 'number' ? data.mortality : existing.mortality;
      return tx.weaningRecord.update({
        where: { id },
        data: {
          ...data,
          ...parent,
          ...(typeof data.piglets_weaned === 'number' || typeof data.mortality === 'number'
            ? { total_left: remainingCount(weaned, mortality) } : {}),
          ...(existing.batch_number && { batch_number: existing.batch_number }),
          ...(data.remarks === undefined && existing.remarks === weaningDraftRemarks && { remarks: null }),
        },
      });
    });
    res.json(record);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save weaning record.' });
  }
});

router.use(createCrudRouter('weaningRecord', dates, ['sow_id'], { sow: true }));
export default router;
