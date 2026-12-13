import { Router, Request, Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import prisma from '../config/db';
import { z } from 'zod';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';
import { resolveBreedingStockId } from '../utils/resolvePig';


export function createCrudRouter(
  modelName: keyof PrismaClient,
  dateFields: string[] = [],
  resolveFields: string[] = [],
  includeRelations: Record<string, boolean> = {},
  bodySchema?: z.ZodType<Record<string, unknown>>,
) {
  const router = Router();
  router.use(authenticateToken);

  async function prepareData(body: Record<string, unknown>) {
    const data = bodySchema ? bodySchema.parse(body) : { ...body };
    for (const field of dateFields) {
      const value = data[field];
      if (value && (typeof value === 'string' || typeof value === 'number')) data[field] = new Date(value);
    }
    for (const field of resolveFields) {
      if (data[field]) data[field] = await resolveBreedingStockId(String(data[field]));
    }
    return data;
  }

  router.get('/', async (req: Request, res: Response) => {
    try {
      const query: any = { orderBy: { created_at: 'desc' } };
      if (Object.keys(includeRelations).length > 0) query.include = includeRelations;
      const records = await (prisma[modelName] as any).findMany(query);
      res.json(records);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/:id', async (req: Request, res: Response): Promise<void> => {
    try {
      const record = await (prisma[modelName] as any).findUnique({ where: { id: req.params.id as string } });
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
      const data = await prepareData(req.body);
      const record = await (prisma[modelName] as any).create({ data });
      res.status(201).json(record);
    } catch (error: any) {
      res.status(400).json({ error: error instanceof z.ZodError ? 'Check the values entered for this record.' : error.message });
    }
  });

  router.put('/:id', async (req: Request, res: Response) => {
    try {
      const data = await prepareData(req.body);
      const record = await (prisma[modelName] as any).update({ where: { id: req.params.id as string }, data });
      res.json(record);
    } catch (error: any) {
      res.status(400).json({ error: error instanceof z.ZodError ? 'Check the values entered for this record.' : error.message });
    }
  });

  router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      await (prisma[modelName] as any).delete({ where: { id: req.params.id as string } });
      res.status(204).send();
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  return router;
}
