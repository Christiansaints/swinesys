import { Router, Request, Response } from 'express';
import prisma from '../config/db';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

// GET all events
router.get('/', async (req: Request, res: Response) => {
  try {
    const events = await prisma.pigletHistory.findMany({
      orderBy: { event_date: 'desc' }
    });
    res.json(events);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET events by batch_id
router.get('/:batchId', async (req: Request, res: Response) => {
  try {
    const batchId = String(req.params.batchId);
    const events = await prisma.pigletHistory.findMany({
      where: { batch_id: batchId },
      orderBy: { event_date: 'desc' }
    });
    res.json(events);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST new event
router.post('/', async (req: Request, res: Response) => {
  try {
    const { batch_id, event_type, quantity, event_date, notes } = req.body;
    const newEvent = await prisma.pigletHistory.create({
      data: {
        batch_id: String(batch_id),
        event_type: String(event_type),
        quantity: Number(quantity),
        event_date: new Date(event_date),
        notes: notes ? String(notes) : null,
      }
    });
    res.status(201).json(newEvent);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update event
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { batch_id, event_type, quantity, event_date, notes } = req.body;
    const updatedEvent = await prisma.pigletHistory.update({
      where: { id },
      data: {
        batch_id: batch_id ? String(batch_id) : undefined,
        event_type: event_type ? String(event_type) : undefined,
        quantity: quantity !== undefined ? Number(quantity) : undefined,
        event_date: event_date ? new Date(event_date) : undefined,
        notes: notes !== undefined ? (notes ? String(notes) : null) : undefined,
      }
    });
    res.json(updatedEvent);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE event (admin only)
router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    await prisma.pigletHistory.delete({
      where: { id }
    });
    res.status(204).send();
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
