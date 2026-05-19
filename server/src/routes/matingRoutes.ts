import { Router, Request, Response } from 'express';
import prisma from '../config/db';
import { authenticateToken } from '../middleware/authMiddleware';

const router = Router();
router.use(authenticateToken);

router.get('/', async (req: Request, res: Response) => {
  const records = await prisma.matingRecord.findMany({ include: { sow: true, boar: true } });
  res.json(records);
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const data = { ...req.body };
    if (data.mating_date) data.mating_date = new Date(data.mating_date);
    if (data.heat_date) data.heat_date = new Date(data.heat_date);
    if (data.expected_farrow_date) data.expected_farrow_date = new Date(data.expected_farrow_date);
    const record = await prisma.matingRecord.create({ data });
    res.status(201).json(record);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const data = { ...req.body };
    if (data.mating_date) data.mating_date = new Date(data.mating_date);
    if (data.heat_date) data.heat_date = new Date(data.heat_date);
    if (data.expected_farrow_date) data.expected_farrow_date = new Date(data.expected_farrow_date);
    const record = await prisma.matingRecord.update({ where: { id: req.params.id }, data });
    res.json(record);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    await prisma.matingRecord.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
