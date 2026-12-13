import { Router, Request, Response } from 'express';
import type { MatingRecord, Prisma } from '@prisma/client';
import prisma from '../config/db';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';
import { resolveBreedingStockId } from '../utils/resolvePig';
import { addDays, breedingDurations, isFarrowDraft, matingDraftNotes } from '../services/breedingLifecycle';

const router = Router();
router.use(authenticateToken);

router.get('/', async (req: Request, res: Response) => {
  try {
    const records = await prisma.matingRecord.findMany({
      include: { sow: true, boar: true },
      orderBy: { created_at: 'desc' },
    });
    res.json(records);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

async function normalizeMatingBody(body: Record<string, unknown>) {
  const data = { ...body } as Record<string, unknown>;
  if (data.sow_id) data.sow_id = await resolveBreedingStockId(String(data.sow_id));
  if (data.boar_id) data.boar_id = await resolveBreedingStockId(String(data.boar_id));
  if (data.mating_date) data.mating_date = new Date(data.mating_date as string);
  if (data.heat_date) data.heat_date = new Date(data.heat_date as string);
  if (data.expected_farrow_date) data.expected_farrow_date = new Date(data.expected_farrow_date as string);
  return data;
}

async function removeUnusedDrafts(tx: Prisma.TransactionClient, matingId: string) {
  const drafts = await tx.farrowRecord.findMany({
    where: { mating_id: matingId, notes: matingDraftNotes, total_born: 0, born_alive: 0 },
  });
  for (const draft of drafts) {
    const weaning = await tx.weaningRecord.findFirst({ where: { farrow_id: draft.id }, select: { id: true } });
    if (!weaning) {
      await tx.farrowRecord.deleteMany({
        where: { id: draft.id, notes: matingDraftNotes, total_born: 0, born_alive: 0 },
      });
    }
  }
}

async function syncFarrowDraft(
  tx: Prisma.TransactionClient,
  mating: MatingRecord & { sow: { pig_id: string }; boar: { pig_id: string } },
) {
  if (!['pregnant', 'confirmed'].includes(mating.pregnancy_status?.trim().toLowerCase() ?? '')) {
    await removeUnusedDrafts(tx, mating.id);
    return;
  }
  const existing = await tx.farrowRecord.findFirst({ where: { mating_id: mating.id }, orderBy: { created_at: 'asc' } });
  if (existing && !isFarrowDraft(existing)) return;

  const durations = await breedingDurations(tx);
  const farrowDate = mating.expected_farrow_date ?? addDays(mating.mating_date, durations.gestation);
  const schedule = {
    sow_id: mating.sow_id,
    boar_id: mating.boar.pig_id,
    farrow_date: farrowDate,
    weaning_due_date: addDays(farrowDate, durations.weaning),
  };
  if (existing) {
    await tx.farrowRecord.updateMany({
      where: { id: existing.id, notes: matingDraftNotes, total_born: 0, born_alive: 0 },
      data: schedule,
    });
  } else {
    await tx.farrowRecord.create({
      data: {
        ...schedule,
        mating_id: mating.id,
        litter_id: `L-${mating.sow.pig_id}-${farrowDate.getUTCFullYear()}-${mating.id.slice(0, 8)}`,
        total_born: 0,
        born_alive: 0,
        stillborn: 0,
        weak_piglets: 0,
        male_piglets: 0,
        female_piglets: 0,
        complications: 'None',
        notes: matingDraftNotes,
      },
    });
  }
}

router.post('/', async (req: Request, res: Response) => {
  try {
    const data = await normalizeMatingBody(req.body);
    const record = await prisma.$transaction(async tx => {
      const mating = await tx.matingRecord.create({
        data: data as Prisma.MatingRecordUncheckedCreateInput,
        include: { sow: true, boar: true },
      });
      await syncFarrowDraft(tx, mating);
      return mating;
    });
    res.status(201).json(record);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const data = await normalizeMatingBody(req.body);
    const record = await prisma.$transaction(async tx => {
      const mating = await tx.matingRecord.update({
        where: { id: req.params.id as string },
        data: data as Prisma.MatingRecordUncheckedUpdateInput,
        include: { sow: true, boar: true },
      });
      await syncFarrowDraft(tx, mating);
      return mating;
    });
    res.json(record);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    await prisma.$transaction(async tx => {
      await tx.matingRecord.delete({ where: { id } });
      await removeUnusedDrafts(tx, id);
      await tx.farrowRecord.updateMany({ where: { mating_id: id }, data: { mating_id: null } });
    });
    res.status(204).send();
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
