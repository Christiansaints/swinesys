import { Router, Request, Response } from 'express';
import prisma from '../config/db';
import { authenticateToken } from '../middleware/authMiddleware';

const router = Router();

router.use(authenticateToken); // Protect all breeding stock routes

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
      where: { id: req.params.id }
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
    const data = req.body;
    // ensure birth_date is Date object if passed as string
    if (data.birth_date) data.birth_date = new Date(data.birth_date);
    
    const pig = await prisma.breedingStock.create({
      data
    });
    res.status(201).json(pig);
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to create pig', details: error.message });
  }
});

// PUT update
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const data = req.body;
    if (data.birth_date) data.birth_date = new Date(data.birth_date);
    
    const pig = await prisma.breedingStock.update({
      where: { id: req.params.id },
      data
    });
    res.json(pig);
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to update pig', details: error.message });
  }
});

// DELETE
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    await prisma.breedingStock.delete({
      where: { id: req.params.id }
    });
    res.status(204).send();
  } catch (error: any) {
    res.status(400).json({ error: 'Failed to delete pig', details: error.message });
  }
});

export default router;
