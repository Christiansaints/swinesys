import { Router, Request, Response } from 'express';
import prisma from '../config/db';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';
import { resolveBreedingStockId } from '../utils/resolvePig';
import { assessBatchHealth } from '../services/batchHealth';

const router = Router();
router.use(authenticateToken);

async function resolveTreatmentPig(pigId: string | undefined, recipient: string | null) {
  if (pigId) return resolveBreedingStockId(pigId);
  const label = recipient?.trim();
  if (!label) return null;
  const pig = await prisma.breedingStock.findUnique({ where: { pig_id: label }, select: { id: true } });
  return pig?.id ?? null;
}

function sanitizeHealthBody(body: Record<string, unknown>) {
  const {
    pig_id,
    administered_to,
    illness,
    symptoms,
    diagnosis,
    medication,
    dosage,
    veterinarian,
    vet,
    treatment_date,
    recovery_status,
    notes,
    vaccination: _vaccination,
    ...rest
  } = body;

  return {
    extra: rest,
    pig_id: pig_id as string | undefined,
    data: {
      administered_to: (administered_to ?? null) as string | null,
      illness: (illness as string) ?? 'None',
      symptoms: (symptoms as string) ?? null,
      diagnosis: (diagnosis as string) ?? null,
      medication: (medication as string) ?? null,
      dosage: (dosage as string) ?? null,
      veterinarian: (veterinarian ?? vet ?? null) as string | null,
      treatment_date: treatment_date ? new Date(treatment_date as string) : new Date(),
      recovery_status: (recovery_status as string) ?? 'In Treatment',
      notes: (notes as string) ?? null,
    },
  };
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const records = await prisma.healthRecord.findMany({
      include: { pig: true },
      orderBy: { created_at: 'desc' },
    });
    res.json(records);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/batch-predictions', async (_req, res) => {
  const batches = await prisma.weaningRecord.groupBy({
    by: ['batch_number'],
    orderBy: [{ _max: { weaning_date: 'desc' } }, { batch_number: 'asc' }],
  });
  res.set('Cache-Control', 'no-store').json(batches.map(batch => batch.batch_number).filter(batch => batch.trim()));
});

router.post('/batch-predictions', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const batch = req.body?.batchNumber;
  if (typeof batch !== 'string' || !batch.trim()) {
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

router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const record = await prisma.healthRecord.findUnique({
      where: { id: req.params.id as string },
      include: { pig: true },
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

router.post('/', async (req: Request, res: Response) => {
  try {
    const { data, extra, pig_id } = sanitizeHealthBody(req.body);
    if (Object.keys(extra).length > 0) {
      console.warn('Ignoring unknown health fields:', Object.keys(extra));
    }
    const resolvedPigId = await resolveTreatmentPig(pig_id, data.administered_to);
    const record = await prisma.healthRecord.create({
      data: { ...data, pig_id: resolvedPigId },
      include: { pig: true },
    });
    res.status(201).json(record);
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to create health record', details: error.message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { data, extra, pig_id } = sanitizeHealthBody(req.body);
    if (Object.keys(extra).length > 0) {
      console.warn('Ignoring unknown health fields:', Object.keys(extra));
    }
    const resolvedPigId = await resolveTreatmentPig(pig_id, data.administered_to);
    const record = await prisma.healthRecord.update({
      where: { id: req.params.id as string },
      data: { ...data, pig_id: resolvedPigId },
      include: { pig: true },
    });
    res.json(record);
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to update health record', details: error.message });
  }
});

router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    await prisma.healthRecord.delete({ where: { id: req.params.id as string } });
    res.status(204).send();
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
