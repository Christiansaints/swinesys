import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../config/db';
import { authenticateToken, requireAdmin, type AuthRequest } from '../middleware/authMiddleware';
import { reserveOfflineSubmission } from '../middleware/offlineSubmission';
import { resolveBreedingStockId } from '../utils/resolvePig';
import { assessBatchHealth } from '../services/batchHealth';
import { batchOptions, historyQuery, readHistory, readTimeline } from '../services/batchHealthHistory';
import { healthPolicySchema } from '../config/batchHealth';
import { appendBatchHealthPolicy, currentBatchHealthPolicy } from '../services/batchHealthPolicy';

const router = Router();
router.use(authenticateToken);

const text = z.string().trim().max(4000).nullable().optional();
const treatmentInput = z.object({
  pig_id: text, administered_to: text, illness: text, symptoms: text, diagnosis: text,
  medication: text, dosage: text, veterinarian: text, vet: text, recovery_status: text,
  notes: text, purpose: text, comments: text, batch_number: text, assessment_id: text,
  treatment_date: z.union([z.iso.date(), z.iso.datetime({ offset: true })]).optional(),
});
const relations = {
  pig: true,
  assessment: { select: { id: true, risk: true, source: true, recorded_at: true } },
} as const;

async function treatmentData(tx: Prisma.TransactionClient, input: z.infer<typeof treatmentInput>,
  existing?: { batch_number: string | null; assessment_id: string | null }) {
  const { pig_id, administered_to, illness, recovery_status, veterinarian, vet, treatment_date,
    batch_number, assessment_id, ...details } = input;
  let pigId: string | null | undefined;
  if (pig_id) pigId = await resolveBreedingStockId(pig_id);
  else if (pig_id !== undefined || administered_to !== undefined) {
    const pig = administered_to
      ? await tx.breedingStock.findUnique({ where: { pig_id: administered_to }, select: { id: true } })
      : null;
    pigId = pig?.id ?? null;
  }
  const batch = batch_number === undefined ? existing?.batch_number : batch_number || null;
  const assessment = assessment_id === undefined ? existing?.assessment_id : assessment_id || null;
  if (batch) {
    const known = await tx.farmBatch.findUnique({ where: { number: batch } });
    if (!known && !await tx.weaningRecord.findFirst({ where: { batch_number: batch }, select: { id: true } })) {
      throw new Error('Select an existing batch.');
    }
    await tx.farmBatch.upsert({ where: { number: batch }, create: { number: batch }, update: {} });
  }
  if (assessment && (!batch || !await tx.batchHealthPrediction.findFirst({
    where: { id: assessment, batch_number: batch, risk: { not: null } }, select: { id: true },
  }))) throw new Error('Select a classified assessment from the selected batch.');
  return {
    ...details, pig_id: pigId, administered_to,
    illness: illness === undefined ? undefined : illness || 'None',
    recovery_status, veterinarian: veterinarian ?? vet ?? (veterinarian === null ? null : undefined),
    treatment_date: treatment_date ? new Date(treatment_date) : undefined,
    batch_number: batch_number === undefined ? undefined : batch,
    assessment_id: assessment_id === undefined ? undefined : assessment,
  };
}

router.get('/', async (_req, res) => {
  res.json(await prisma.healthRecord.findMany({ include: relations, orderBy: { created_at: 'desc' } }));
});

router.get('/batch-predictions', async (_req, res) => {
  const batches = await prisma.weaningRecord.groupBy({
    by: ['batch_number'],
    orderBy: [{ _max: { weaning_date: 'desc' } }, { batch_number: 'asc' }],
  });
  res.set('Cache-Control', 'no-store').json(batches.map(row => row.batch_number).filter(value => value.trim()));
});

router.get('/batch-health-policy', requireAdmin, async (_req, res) => {
  const [active, audit] = await Promise.all([
    currentBatchHealthPolicy(),
    prisma.batchHealthPolicyRevision.findMany({ orderBy: { id: 'desc' }, take: 20 }),
  ]);
  res.set('Cache-Control', 'no-store').json({ active, audit });
});

router.put('/batch-health-policy', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = healthPolicySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Check the approval reference, units, and the order of warning and critical thresholds.',
      issues: parsed.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })),
    });
    return;
  }
  const saved = await appendBatchHealthPolicy(parsed.data, req.user);
  res.set('Cache-Control', 'no-store').json({
    source: 'settings', policy: parsed.data, versionId: saved.id, updatedAt: saved.created_at,
  });
});

router.get('/batches', async (_req, res) => {
  res.set('Cache-Control', 'no-store').json(await batchOptions());
});

router.get('/batch-predictions/history', async (req, res) => {
  const parsed = historyQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a batch and valid dates in ascending order.' });
    return;
  }
  res.set('Cache-Control', 'no-store').json(await readHistory(parsed.data));
});

router.get('/batch-timeline', async (req, res) => {
  const parsed = historyQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a batch and valid dates in ascending order.' });
    return;
  }
  res.set('Cache-Control', 'no-store').json(await readTimeline(parsed.data));
});

router.post('/batch-predictions', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const batch = req.body?.batchNumber;
  if (typeof batch !== 'string' || !batch.trim() || batch.length > 400) {
    res.status(400).json({ error: 'Select a weaning batch to assess.' });
    return;
  }
  const assessment = await assessBatchHealth(batch);
  if (!assessment) {
    res.status(404).json({ error: 'Weaning batch not found.' });
    return;
  }
  res.json(assessment);
});

router.get('/:id', async (req, res) => {
  const record = await prisma.healthRecord.findUnique({ where: { id: req.params.id }, include: relations });
  if (!record) {
    res.status(404).json({ error: 'Record not found' });
    return;
  }
  res.json(record);
});

router.post('/', async (req, res) => {
  const input = treatmentInput.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: 'Check the treatment fields.' });
    return;
  }
  try {
    const record = await prisma.$transaction(async tx => {
      const data = await treatmentData(tx, input.data);
      return tx.healthRecord.create({
        data: { ...data, illness: data.illness ?? 'None', recovery_status: data.recovery_status ?? 'In Treatment',
          treatment_date: data.treatment_date ?? new Date() },
        include: relations,
      });
    });
    res.status(201).json(record);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error && !(error instanceof Prisma.PrismaClientKnownRequestError)
      ? error.message : 'Failed to save treatment.' });
  }
});

function treatmentRevision(header: string | undefined, keyed: boolean) {
  if (header === undefined && !keyed) return undefined;
  if (!header || !/^"\d{1,10}"$/.test(header)) return null;
  const revision = Number(header.slice(1, -1));
  return revision < 2_147_483_647 ? revision : null;
}

function conflictResponse(error: unknown, res: import('express').Response) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    res.status(409).json({ error: 'The treatment changed or was removed. Reload it and review your changes.' });
  } else {
    res.status(400).json({ error: error instanceof Error && !(error instanceof Prisma.PrismaClientKnownRequestError)
      ? error.message : 'Failed to save treatment.' });
  }
}

router.put('/:id', reserveOfflineSubmission, async (req, res) => {
  const id = req.params.id as string;
  const input = treatmentInput.safeParse(req.body);
  const revision = treatmentRevision(req.get('If-Match'), !!req.get('Idempotency-Key'));
  if (!input.success || revision === null) {
    res.status(400).json({ error: 'Provide valid treatment fields and the original record revision for replay.' });
    return;
  }
  try {
    const record = await prisma.$transaction(async tx => {
      const existing = await tx.healthRecord.findUniqueOrThrow({ where: { id } });
      const data = await treatmentData(tx, input.data, existing);
      return tx.healthRecord.update({
        where: { id, revision: revision ?? existing.revision },
        data: { ...data, revision: { increment: 1 } },
        include: relations,
      });
    });
    res.json(record);
  } catch (error) {
    conflictResponse(error, res);
  }
});

router.delete('/:id', requireAdmin, reserveOfflineSubmission, async (req, res) => {
  const revision = treatmentRevision(req.get('If-Match'), !!req.get('Idempotency-Key'));
  if (revision === null) {
    res.status(400).json({ error: 'Provide the original treatment revision for replay.' });
    return;
  }
  try {
    await prisma.healthRecord.delete({ where: { id: req.params.id as string, revision } });
    res.status(204).end();
  } catch (error) {
    conflictResponse(error, res);
  }
});

export default router;
