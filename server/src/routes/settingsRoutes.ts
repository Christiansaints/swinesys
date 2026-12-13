import { Router } from 'express';
import { z } from 'zod';
import prisma from '../config/db';
import { authenticateToken } from '../middleware/authMiddleware';

const router = Router();
router.use(authenticateToken);

const cycleConfig = z.array(z.object({
  id: z.enum(['pregnancy', 'weaning', 'maturity', 'gestation']),
  days: z.union([z.number().int().nonnegative(), z.string().regex(/^\d+$/)])
    .refine(days => Number.isSafeInteger(Number(days)), 'Use a nonnegative whole number of days'),
})).length(4).refine(rows => new Set(rows.map(row => row.id)).size === 4, 'Enter one duration for each breeding stage');

const settingsInput = z.strictObject({
  farmName: z.string().trim().max(200).optional(),
  farmOwner: z.string().trim().max(200).optional(),
  farmLocation: z.string().trim().max(500).optional(),
  farmCapacity: z.number().int().min(0).max(2_147_483_647).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  notifFarrow: z.boolean().optional(),
  notifVaccine: z.boolean().optional(),
  notifSales: z.boolean().optional(),
  notifHealth: z.boolean().optional(),
  breedingCycleConfig: z.union([z.string(), z.array(z.unknown())]).optional(),
});

router.get('/', async (_req, res) => {
  const setting = await prisma.systemSetting.findUnique({ where: { id: 'singleton' } });
  res.json(setting);
});

router.put('/', async (req, res) => {
  const parsed = settingsInput.safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data).length) {
    res.status(400).json({ error: 'Enter valid settings before saving.' });
    return;
  }
  const { breedingCycleConfig, ...preferences } = parsed.data;
  let savedCycles: string | undefined;
  if (breedingCycleConfig !== undefined) {
    let rows: unknown = breedingCycleConfig;
    if (typeof rows === 'string') {
      try {
        rows = JSON.parse(rows);
      } catch {
        rows = null;
      }
    }
    if (!cycleConfig.safeParse(rows).success) {
      res.status(400).json({ error: 'Enter one valid whole-number duration for each breeding stage.' });
      return;
    }
    savedCycles = JSON.stringify(rows);
  }
  const data = { ...preferences, ...(savedCycles !== undefined && { breedingCycleConfig: savedCycles }) };
  const setting = await prisma.systemSetting.upsert({
    where: { id: 'singleton' },
    update: data,
    create: { id: 'singleton', ...data },
  });
  res.json(setting);
});

export default router;
