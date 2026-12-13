import { Router, Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '../config/db';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

router.use(authenticateToken); // Protect all breeding stock routes

function pigIdPrefix(gender: unknown) {
  const value = typeof gender === 'string' ? gender.trim().toUpperCase() : '';
  if (value === 'SOW' || value === 'GILT' || value === 'BOAR') return value;
  if (value === 'FEMALE' || value === 'F') return 'SOW';
  if (value === 'MALE' || value === 'M') return 'BOAR';
  return 'PIG';
}

// GET all
router.get('/', async (req: Request, res: Response) => {
  try {
    const pigs = await prisma.breedingStock.findMany({
      orderBy: { created_at: 'desc' }
    });
    res.json(pigs);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch breeding stock' });
  }
});

// GET one
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const pig = await prisma.breedingStock.findUnique({
      where: { id: req.params.id as string }
    });
    if (!pig) {
      res.status(404).json({ error: 'Pig not found' });
      return;
    }
    res.json(pig);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch pig' });
  }
});

// POST create
router.post('/', async (req: Request, res: Response) => {
  try {
    const data = { ...req.body };
    delete data.id;
    if (data.birth_date) data.birth_date = new Date(data.birth_date);

    for (let attempt = 0; attempt < 3; attempt++) {
      const pig_id = `${pigIdPrefix(data.gender)}-${randomBytes(6).toString('hex').toUpperCase()}`;
      try {
        const pig = await prisma.breedingStock.create({ data: { ...data, pig_id } });
        res.status(201).json(pig);
        return;
      } catch (error) {
        const collision = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' &&
          Array.isArray(error.meta?.target) && error.meta.target.includes('pig_id');
        if (!collision || attempt === 2) throw error;
      }
    }
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to create pig', details: error.message });
  }
});

// PUT update
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const data = { ...req.body };
    delete data.id;
    delete data.pig_id;
    if (data.birth_date) data.birth_date = new Date(data.birth_date);
    
    const pig = await prisma.breedingStock.update({
      where: { id: req.params.id as string },
      data
    });
    res.json(pig);
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to update pig', details: error.message });
  }
});

// DELETE
router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    await prisma.breedingStock.delete({
      where: { id: req.params.id as string }
    });
    res.status(204).send();
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to delete pig', details: error.message });
  }
});

export default router;
