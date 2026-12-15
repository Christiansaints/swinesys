import { Router, Request, Response } from 'express';
import type { FarrowRecord, Prisma } from '@prisma/client';
import prisma from '../config/db';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';
import { resolveBreedingStockId } from '../utils/resolvePig';
import { addDays, breedingDurations, isFarrowDraft, isWeaningDraft, lockFarrow, matingDraftNotes, weaningDraftRemarks } from '../services/breedingLifecycle';

const router = Router();
router.use(authenticateToken);

router.get('/', async (req: Request, res: Response) => {
  try {
    const records = await prisma.farrowRecord.findMany({
      include: { sow: true },
      orderBy: { created_at: 'desc' },
    });

    // Resolve boar pig_ids for records where boar_id is a UUID
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const boarUuids = [...new Set(records.filter(r => r.boar_id && UUID_RE.test(r.boar_id)).map(r => r.boar_id as string))];
    let boarMap: Record<string, string> = {};
    if (boarUuids.length > 0) {
      const boars = await prisma.breedingStock.findMany({ where: { id: { in: boarUuids } }, select: { id: true, pig_id: true } });
      boarMap = Object.fromEntries(boars.map(b => [b.id, b.pig_id]));
    }

    const resolved = records.map(r => ({
      ...r,
      boar_id: r.boar_id && UUID_RE.test(r.boar_id) ? (boarMap[r.boar_id] ?? r.boar_id) : r.boar_id,
    }));

    res.json(resolved);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const record = await prisma.farrowRecord.findUnique({
      where: { id: req.params.id as string },
      include: { sow: true }
    });
    if (!record) {
      res.status(404).json({ error: 'Record not found' });
      return;
    }
    res.json(record);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

async function normalizeFarrowBody(body: Record<string, unknown>, requireSow: boolean) {
  const data = { ...body } as Record<string, unknown>;

  // Resolve sow_id — accept either a UUID or a display pig_id (e.g. SOW-101)
  if (data.sow_id) {
    try {
      data.sow_id = await resolveBreedingStockId(String(data.sow_id));
    } catch (e: any) {
      throw new Error(`Invalid sow: ${e.message}. Please select a valid sow from the dropdown.`);
    }
  } else if (requireSow || data.sow_id !== undefined) {
    throw new Error('Sow is required. Please select a sow from the dropdown.');
  }

  if (data.mortality !== undefined &&
      (typeof data.mortality !== 'number' || !Number.isSafeInteger(data.mortality) || data.mortality < 0)) {
    throw new Error('Enter mortality as a nonnegative whole number.');
  }

  if (data.farrow_date) data.farrow_date = new Date(data.farrow_date as string);
  if (data.weaning_due_date) data.weaning_due_date = new Date(data.weaning_due_date as string);
  if (data.mating_id === '') data.mating_id = null;
  if (data.notes === matingDraftNotes) data.notes = null;

  // Strip any unknown/computed fields that Prisma won't accept
  delete data.sow;
  delete data.staff;
  delete data.id;
  delete data.created_at;

  return data;
}

function farrowCounts(totalBorn: number, bornAlive: number, recordedMortality: number) {
  const mortality = Math.max(recordedMortality, totalBorn - bornAlive, 0);
  return { mortality, total_left: Math.max(0, totalBorn - mortality) };
}

async function syncWeaning(tx: Prisma.TransactionClient, farrow: FarrowRecord) {
  const linked = await tx.weaningRecord.findMany({
    where: { farrow_id: farrow.id },
  });
  const parent = { sow_id: farrow.sow_id, date_born: farrow.farrow_date, litter_id: farrow.litter_id, boar_id: farrow.boar_id };
  const batch_number = `BATCH-${farrow.litter_id || farrow.id.substring(0,8)}`;
  const durations = await breedingDurations(tx);
  const weaningDate = farrow.weaning_due_date ?? addDays(farrow.farrow_date, durations.weaning);
  const maturityDueDate = addDays(farrow.farrow_date, durations.maturity);
  const ageOn = (date: Date) => Math.max(0, Math.floor((date.getTime() - farrow.farrow_date.getTime()) / 86_400_000));
  const schedule = {
    ...parent,
    weaning_date: weaningDate,
    maturity_due_date: maturityDueDate,
    current_age: ageOn(weaningDate),
    piglets_weaned: farrow.total_left,
    total_left: farrow.total_left,
  };

  if (linked.length === 0) {
    await tx.weaningRecord.create({
      data: {
        ...schedule,
        batch_number,
        farrow_id: farrow.id,
        average_weight: 0,
        mortality: 0,
        feed_consumption: null,
        transfer_pen: "PEN-W1",
        remarks: weaningDraftRemarks,
      }
    });
  }
  for (const record of linked) {
    await tx.weaningRecord.update({
      where: { id: record.id },
      data: isWeaningDraft(record) ? schedule : {
        ...parent,
        maturity_due_date: maturityDueDate,
        current_age: ageOn(record.weaning_date),
      },
    });
  }
}

async function detachWeaning(tx: Prisma.TransactionClient, farrowId: string) {
  const linked = await tx.weaningRecord.findMany({ where: { farrow_id: farrowId } });
  for (const record of linked) {
    if (isWeaningDraft(record)) await tx.weaningRecord.delete({ where: { id: record.id } });
    else await tx.weaningRecord.update({ where: { id: record.id }, data: { farrow_id: null } });
  }

  // Also remove the auto-synced death entry from piglet history
  await tx.pigletHistory.deleteMany({
    where: { notes: { contains: `[farrow:${farrowId}]` } }
  });
}

/**
 * Syncs the mortality count from a farrow record into PigletHistory as a DEATH event.
 * Uses a notes tag `[farrow:{id}]` to identify and upsert the auto-generated entry.
 */
async function syncFarrowDeaths(tx: Prisma.TransactionClient, farrow: FarrowRecord & { sow: { pig_id: string } }) {
  const mortality = farrow.mortality;
  const batchId = farrow.litter_id || `FARROW-${farrow.id.substring(0, 8)}`;
  const sowLabel = farrow.sow?.pig_id || farrow.sow_id;
  const syncTag = `[farrow:${farrow.id}]`;

  // Find existing auto-synced death entry for this farrow record
  const existing = await tx.pigletHistory.findFirst({
    where: { notes: { contains: syncTag } }
  });

  if (mortality > 0) {
    const notes = `Farrowing mortality — Sow: ${sowLabel}, Litter: ${batchId} ${syncTag}`;
    if (existing) {
      await tx.pigletHistory.update({
        where: { id: existing.id },
        data: { batch_id: batchId, quantity: mortality, event_date: farrow.farrow_date, notes },
      });
    } else {
      // Create new death entry
      await tx.pigletHistory.create({
        data: {
          batch_id: batchId,
          event_type: 'DEATH',
          quantity: mortality,
          event_date: farrow.farrow_date,
          notes,
        }
      });
    }
  } else {
    // Mortality is 0 — remove any previous auto-synced entry
    if (existing) {
      await tx.pigletHistory.delete({ where: { id: existing.id } });
    }
  }
}


router.post('/', async (req: Request, res: Response) => {
  try {
    const data = await normalizeFarrowBody(req.body, true) as Prisma.FarrowRecordUncheckedCreateInput;
    Object.assign(data, farrowCounts(data.total_born, data.born_alive, data.mortality ?? 0));
    const result = await prisma.$transaction(async tx => {
      let existing: FarrowRecord | null = null;
      if (data.mating_id) {
        const [source] = await tx.$queryRaw<{ sow_id: string; boar_id: string }[]>`
          SELECT "sow_id", "boar_id" FROM "MatingRecord" WHERE id = ${data.mating_id} FOR UPDATE
        `;
        if (!source) throw new Error('The selected mating record no longer exists.');
        data.sow_id = source.sow_id;
        const boar = await tx.breedingStock.findUniqueOrThrow({ where: { id: source.boar_id }, select: { pig_id: true } });
        data.boar_id = boar.pig_id;
        const [linked] = await tx.$queryRaw<FarrowRecord[]>`
          SELECT * FROM "FarrowRecord" WHERE mating_id = ${data.mating_id}
          ORDER BY created_at, id LIMIT 1 FOR UPDATE
        `;
        existing = linked ?? null;
      }
      if (existing && !isFarrowDraft(existing)) return null;
      const record = existing
        ? await tx.farrowRecord.update({
            where: { id: existing.id },
            data: { ...data, litter_id: data.litter_id || existing.litter_id, notes: data.notes ?? null },
            include: { sow: true },
          })
        : await tx.farrowRecord.create({ data, include: { sow: true } });
      await syncWeaning(tx, record);
      await syncFarrowDeaths(tx, record);
      return { record, created: !existing };
    });
    if (!result) {
      res.status(409).json({ error: 'This mating already has a farrowing record. Edit that record to update it.' });
      return;
    }
    res.status(result.created ? 201 : 200).json(result.record);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const data = await normalizeFarrowBody(req.body, false) as Partial<Prisma.FarrowRecordUncheckedCreateInput>;
    delete data.mating_id;
    const record = await prisma.$transaction(async tx => {
      const existing = await lockFarrow(tx, req.params.id as string);
      const counts = farrowCounts(
        data.total_born ?? existing.total_born,
        data.born_alive ?? existing.born_alive,
        data.mortality ?? existing.mortality,
      );
      const farrow = await tx.farrowRecord.update({
        where: { id: req.params.id as string },
        data: { ...data, ...counts },
        include: { sow: true },
      });
      if (farrow.notes === matingDraftNotes) {
        await tx.farrowRecord.update({ where: { id: farrow.id }, data: { notes: null } });
        farrow.notes = null;
      }
      await syncWeaning(tx, farrow);
      await syncFarrowDeaths(tx, farrow);
      return farrow;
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
      await tx.farrowRecord.delete({ where: { id } });
      await detachWeaning(tx, id);
    });
    res.status(204).send();
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
