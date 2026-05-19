import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/authMiddleware';

const prisma = new PrismaClient();

export function createCrudRouter(modelName: keyof PrismaClient, dateFields: string[] = []) {
  const router = Router();
  router.use(authenticateToken);

  router.get('/', async (req: Request, res: Response) => {
    try {
      const records = await (prisma[modelName] as any).findMany({ orderBy: { created_at: 'desc' } });
      res.json(records);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/:id', async (req: Request, res: Response): Promise<void> => {
    try {
      const record = await (prisma[modelName] as any).findUnique({ where: { id: req.params.id } });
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
      const data = { ...req.body };
      dateFields.forEach(field => {
        if (data[field]) data[field] = new Date(data[field]);
      });
      const record = await (prisma[modelName] as any).create({ data });
      res.status(201).json(record);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  router.put('/:id', async (req: Request, res: Response) => {
    try {
      const data = { ...req.body };
      dateFields.forEach(field => {
        if (data[field]) data[field] = new Date(data[field]);
      });
      const record = await (prisma[modelName] as any).update({ where: { id: req.params.id }, data });
      res.json(record);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  router.delete('/:id', async (req: Request, res: Response) => {
    try {
      await (prisma[modelName] as any).delete({ where: { id: req.params.id } });
      res.status(204).send();
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  return router;
}
