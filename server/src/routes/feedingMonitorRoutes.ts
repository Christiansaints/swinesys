import { Router, Request, Response } from 'express';
import prisma from '../config/db';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware';

const router = Router();

router.use(authenticateToken);

// ─── DEFAULT CATEGORIES ────────────────────────────────────────────────────
const DEFAULT_CATEGORIES = [
  { category_name: 'Pregnant Sows',  quantity_per_pig: 2.5, feed_type: 'Gestation Feed',   sort_order: 1 },
  { category_name: 'Nursing Sows',   quantity_per_pig: 6.0, feed_type: 'Lactation Feed',    sort_order: 2 },
  { category_name: 'Weaners',        quantity_per_pig: 0.5, feed_type: 'Starter Feed',      sort_order: 3 },
  { category_name: 'Growers',        quantity_per_pig: 1.5, feed_type: 'Grower Feed',        sort_order: 4 },
  { category_name: 'Breeding Boars', quantity_per_pig: 2.5, feed_type: 'Maintenance Feed',  sort_order: 5 },
  { category_name: 'Resting Sows',   quantity_per_pig: 2.0, feed_type: 'Maintenance Feed',  sort_order: 6 },
];

// Seed defaults if table is empty
async function ensureDefaultCategories() {
  const count = await prisma.feedingCategory.count();
  if (count === 0) {
    await prisma.feedingCategory.createMany({ data: DEFAULT_CATEGORIES });
  }
}

// ─── HELPER: compute live pig counts per category ──────────────────────────
async function getLivePigCounts() {
  const now = new Date();
  const nursingCutoff = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000); // 28 days ago

  const [breedingStock, weaningRecords, farrowRecords] = await Promise.all([
    prisma.breedingStock.findMany({ select: { gender: true, breeding_status: true } }),
    prisma.weaningRecord.findMany({ select: { total_left: true, maturity_due_date: true } }),
    prisma.farrowRecord.findMany({
      select: { farrow_date: true },
      where: { farrow_date: { gte: nursingCutoff } },
    }),
  ]);

  const nursingFarrowCount = farrowRecords.length;

  const pregnantSows = breedingStock.filter(p => {
    const g = (p.gender ?? '').toUpperCase();
    const s = (p.breeding_status ?? '').toLowerCase();
    return (g === 'SOW' || g === 'GILT') && s.includes('pregnant');
  }).length;

  // Nursing sows = females with a farrow record in the last 28 days
  const nursingSows = Math.min(
    breedingStock.filter(p => {
      const g = (p.gender ?? '').toUpperCase();
      return g === 'SOW' || g === 'GILT';
    }).length,
    nursingFarrowCount
  );

  const weaners = weaningRecords
    .filter(r => !r.maturity_due_date || new Date(r.maturity_due_date) > now)
    .reduce((sum, r) => sum + (r.total_left ?? 0), 0);

  const growers = weaningRecords
    .filter(r => r.maturity_due_date && new Date(r.maturity_due_date) <= now)
    .reduce((sum, r) => sum + (r.total_left ?? 0), 0);

  const breedingBoars = breedingStock.filter(p => {
    const g = (p.gender ?? '').toUpperCase();
    return g === 'BOAR';
  }).length;

  const restingSows = breedingStock.filter(p => {
    const g = (p.gender ?? '').toUpperCase();
    const s = (p.breeding_status ?? '').toLowerCase();
    return (g === 'SOW' || g === 'GILT') && !s.includes('pregnant') && !s.includes('nursing') && !s.includes('lactating');
  }).length;

  return {
    'Pregnant Sows':  pregnantSows,
    'Nursing Sows':   nursingSows,
    'Weaners':        weaners,
    'Growers':        growers,
    'Breeding Boars': breedingBoars,
    'Resting Sows':   restingSows,
  };
}

// ─── CATEGORIES CRUD ──────────────────────────────────────────────────────

// GET /api/feeding-monitor/categories
router.get('/categories', async (req: Request, res: Response) => {
  try {
    await ensureDefaultCategories();
    const cats = await prisma.feedingCategory.findMany({ orderBy: { sort_order: 'asc' } });
    res.json(cats);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/feeding-monitor/categories
router.post('/categories', async (req: Request, res: Response) => {
  try {
    const cat = await prisma.feedingCategory.create({ data: req.body });
    res.status(201).json(cat);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/feeding-monitor/categories/:id
router.put('/categories/:id', async (req: Request, res: Response) => {
  try {
    const { quantity_per_pig, feed_type, manual_pig_count } = req.body;
    const cat = await prisma.feedingCategory.update({
      where: { id: req.params.id as string },
      data: { 
        quantity_per_pig: quantity_per_pig !== undefined ? Number(quantity_per_pig) : undefined,
        feed_type,
        manual_pig_count: manual_pig_count === "" || manual_pig_count === null ? null : Number(manual_pig_count)
      },
    });
    res.json(cat);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/feeding-monitor/categories/:id
router.delete('/categories/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    await prisma.feedingCategory.delete({ where: { id: req.params.id as string } });
    res.status(204).send();
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ─── SUMMARY ──────────────────────────────────────────────────────────────

// GET /api/feeding-monitor/summary
router.get('/summary', async (req: Request, res: Response) => {
  try {
    await ensureDefaultCategories();
    const [categories, pigCounts] = await Promise.all([
      prisma.feedingCategory.findMany({ orderBy: { sort_order: 'asc' } }),
      getLivePigCounts(),
    ]);

    const rows = categories.map(cat => {
      const autoNumPigs = (pigCounts as any)[cat.category_name] ?? 0;
      const numPigs = cat.manual_pig_count !== null ? cat.manual_pig_count : autoNumPigs;
      const totalAmount = numPigs * cat.quantity_per_pig;
      return {
        id: cat.id,
        category_name: cat.category_name,
        number_of_pigs: numPigs,
        is_manual_override: cat.manual_pig_count !== null,
        manual_pig_count: cat.manual_pig_count,
        quantity_per_pig: cat.quantity_per_pig,
        total_amount: totalAmount,
        feed_type: cat.feed_type,
        notes: cat.notes,
      };
    });

    const totalPigs = rows.reduce((s, r) => s + r.number_of_pigs, 0);
    const totalFeed = rows.reduce((s, r) => s + r.total_amount, 0);
    const topCategory = rows.reduce((top, r) => r.total_amount > top.total_amount ? r : top, rows[0] ?? { category_name: 'N/A', total_amount: 0 });

    res.json({ rows, totalPigs, totalFeed, topCategory: topCategory?.category_name });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── INVENTORY CRUD ────────────────────────────────────────────────────────

// GET /api/feeding-monitor/inventory
router.get('/inventory', async (req: Request, res: Response) => {
  try {
    const items = await prisma.feedInventory.findMany({ orderBy: { created_at: 'desc' } });
    res.json(items);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/feeding-monitor/inventory
router.post('/inventory', async (req: Request, res: Response) => {
  try {
    const item = await prisma.feedInventory.create({ data: req.body });
    res.status(201).json(item);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/feeding-monitor/inventory/:id
router.put('/inventory/:id', async (req: Request, res: Response) => {
  try {
    const item = await prisma.feedInventory.update({
      where: { id: req.params.id as string },
      data: req.body,
    });
    res.json(item);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/feeding-monitor/inventory/:id
router.delete('/inventory/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    await prisma.feedInventory.delete({ where: { id: req.params.id as string } });
    res.status(204).send();
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/feeding-monitor/inventory/:id/deduct — deduct feed from stock
router.post('/inventory/:id/deduct', async (req: Request, res: Response) => {
  try {
    const { amount } = req.body;
    const item = await prisma.feedInventory.findUnique({ where: { id: req.params.id as string } });
    if (!item) { res.status(404).json({ error: 'Not found' }); return; }
    const updated = await prisma.feedInventory.update({
      where: { id: req.params.id as string },
      data: { stock_quantity: Math.max(0, item.stock_quantity - Number(amount)) },
    });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ─── REPORTS ──────────────────────────────────────────────────────────────

// GET /api/feeding-monitor/reports/daily
router.get('/reports/daily', async (req: Request, res: Response) => {
  try {
    const records = await prisma.feedingSchedule.findMany({ orderBy: { created_at: 'desc' } });
    const byDate: Record<string, { date: string; totalFeed: number; sessions: number; completed: number }> = {};
    for (const r of records) {
      const date = new Date(r.created_at).toLocaleDateString();
      if (!byDate[date]) byDate[date] = { date, totalFeed: 0, sessions: 0, completed: 0 };
      byDate[date].totalFeed += Number(r.quantity ?? 0);
      byDate[date].sessions += 1;
      if (r.feeding_status === 'Completed') byDate[date].completed += 1;
    }
    const result = Object.values(byDate).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/feeding-monitor/reports/weekly
router.get('/reports/weekly', async (req: Request, res: Response) => {
  try {
    const records = await prisma.feedingSchedule.findMany({ orderBy: { created_at: 'desc' } });
    const byWeek: Record<string, { week: string; totalFeed: number; sessions: number }> = {};
    for (const r of records) {
      const d = new Date(r.created_at);
      const startOfWeek = new Date(d);
      startOfWeek.setDate(d.getDate() - d.getDay());
      const week = startOfWeek.toLocaleDateString();
      if (!byWeek[week]) byWeek[week] = { week, totalFeed: 0, sessions: 0 };
      byWeek[week].totalFeed += Number(r.quantity ?? 0);
      byWeek[week].sessions += 1;
    }
    const result = Object.values(byWeek).sort((a, b) => new Date(b.week).getTime() - new Date(a.week).getTime());
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/feeding-monitor/reports/monthly
router.get('/reports/monthly', async (req: Request, res: Response) => {
  try {
    const records = await prisma.feedingSchedule.findMany({ orderBy: { created_at: 'desc' } });
    const byMonth: Record<string, { month: string; totalFeed: number; sessions: number }> = {};
    for (const r of records) {
      const d = new Date(r.created_at);
      const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!byMonth[month]) byMonth[month] = { month, totalFeed: 0, sessions: 0 };
      byMonth[month].totalFeed += Number(r.quantity ?? 0);
      byMonth[month].sessions += 1;
    }
    const result = Object.values(byMonth).sort((a, b) => b.month.localeCompare(a.month));
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
