import express from 'express';
import prisma from '../config/db';
import { authenticateToken } from '../middleware/authMiddleware';
import { matingDraftNotes } from '../services/breedingLifecycle';
import { completedWeaning, countWeanedStock } from '../services/weanedStock';
import type { Prisma } from '@prisma/client';

const router = express.Router();

router.use(authenticateToken);

const completedFarrow: Prisma.FarrowRecordWhereInput = {
  OR: [{ notes: null }, { notes: { not: matingDraftNotes } }],
};
const monthKey = (date: Date) => date.toISOString().slice(0, 7);

router.get('/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2 || q.length > 100) {
    res.status(400).json({ error: 'Enter two to 100 search characters.' });
    return;
  }
  const match = { contains: q, mode: 'insensitive' as const };
  const [stock, farrows, weaning, health, sales] = await Promise.all([
    prisma.breedingStock.findMany({ where: { OR: [{ pig_id: match }, { breed: match }] }, take: 5, orderBy: { pig_id: 'asc' } }),
    prisma.farrowRecord.findMany({ where: { litter_id: match }, take: 5, orderBy: { farrow_date: 'desc' } }),
    prisma.weaningRecord.findMany({ where: { OR: [{ batch_number: match }, { litter_id: match }] }, take: 5, orderBy: { weaning_date: 'desc' } }),
    prisma.healthRecord.findMany({ where: { OR: [{ administered_to: match }, { medication: match }, { purpose: match }] }, take: 5, orderBy: { treatment_date: 'desc' } }),
    prisma.salesRecord.findMany({ where: { OR: [{ buyer_name: match }, { pig_id: match }] }, take: 5, orderBy: { sale_date: 'desc' } }),
  ]);
  res.set('Cache-Control', 'no-store').json([
    ...stock.map(row => ({ id: row.id, page: '/breeding-stock', label: row.pig_id, filter: row.pig_id })),
    ...farrows.map(row => ({ id: row.id, page: '/farrow-records', label: row.litter_id, filter: row.litter_id })),
    ...weaning.map(row => ({ id: row.id, page: '/weaning-records', label: row.batch_number, filter: row.batch_number })),
    ...health.map(row => ({ id: row.id, page: '/health', label: [row.administered_to, row.medication, row.purpose].filter(Boolean).join(' · '), filter: q })),
    ...sales.map(row => ({ id: row.id, page: '/sales', label: row.buyer_name + ' · ' + row.pig_id, filter: q })),
  ]);
});

router.get('/notifications', async (_req, res) => {
  const preferences = await prisma.systemSetting.findUnique({ where: { id: 'singleton' }, select: { notifHealth: true } });
  const alerts = preferences?.notifHealth === false ? [] : await prisma.$queryRaw<Array<{
    id: string; batch_number: string; risk: string; source: string; recorded_at: Date; evidence: Prisma.JsonValue;
  }>>`
    SELECT id, batch_number, risk, source, recorded_at,
      jsonb_build_object('explanation', evidence->'explanation', 'findings', evidence->'findings',
        'modelVersion', evidence->'modelVersion') AS evidence
    FROM (
      SELECT DISTINCT ON (batch_number) id, batch_number, risk, source, recorded_at, evidence
      FROM "BatchHealthPrediction"
      ORDER BY batch_number, recorded_at DESC, id DESC
    ) AS latest
    WHERE risk IN ('AT_RISK', 'CRITICAL')
    ORDER BY recorded_at DESC, id DESC LIMIT 15
  `;
  res.set('Cache-Control', 'no-store').json(alerts);
});

  // Dashboard Analytics
  router.get('/dashboard', async (_req, res, next) => {
    try {
      const totalPigs = await prisma.breedingStock.count();
      const breedingStock = await prisma.breedingStock.findMany({
        select: { gender: true, breeding_status: true },
      });
      const pregnantSows = breedingStock.filter((p) => {
        const g = (p.gender ?? '').toUpperCase();
        const isFemale = g === 'SOW' || g === 'GILT' || g === 'FEMALE' || g === 'F';
        return isFemale && /pregnant/i.test(p.breeding_status ?? '');
      }).length;
        const now = new Date();
        const currentYear = now.getUTCFullYear();
      const farrowRecords = await prisma.farrowRecord.findMany({
        where: {
          ...completedFarrow,
          farrow_date: { gte: new Date(Date.UTC(currentYear, 0, 1)), lte: now }
        }
      });
      const totalBorn = farrowRecords.reduce((acc, rec) => acc + rec.total_born, 0);

      const financials = await prisma.financialRecord.findMany({
        where: {
          transaction_date: { gte: new Date(Date.UTC(currentYear, 0, 1)), lte: now }
        }
      });
      const totalRevenue = financials
        .filter(f => f.transaction_type === 'Income')
        .reduce((acc, f) => acc + f.amount, 0);

      // Build dynamic population data for the last 6 months
      const sixMonthsAgo = new Date(Date.UTC(currentYear, now.getUTCMonth() - 5, 1));

      const farrowHistory = await prisma.farrowRecord.findMany({
        where: { ...completedFarrow, farrow_date: { gte: sixMonthsAgo, lte: now } }
      });
      const weaningHistory = await prisma.weaningRecord.findMany({
        where: { ...completedWeaning, weaning_date: { gte: sixMonthsAgo, lte: now } }
      });

      const monthlyMap: Record<string, { born: number; mortality: number }> = {};
      for (let i = 5; i >= 0; i--) {
        const key = monthKey(new Date(Date.UTC(currentYear, now.getUTCMonth() - i, 1)));
        monthlyMap[key] = { born: 0, mortality: 0 };
      }

      farrowHistory.forEach(f => {
        const m = monthKey(f.farrow_date);
        if (monthlyMap[m]) {
          monthlyMap[m].born += f.total_born;
          monthlyMap[m].mortality += f.mortality;
        }
      });

      weaningHistory.forEach(w => {
        const m = monthKey(w.weaning_date);
        if (monthlyMap[m]) {
          monthlyMap[m].mortality += w.mortality;
        }
      });

      const populationData: any[] = [];
      let currentEstTotal = totalPigs;
      const monthKeys = Object.keys(monthlyMap);
      for (let i = monthKeys.length - 1; i >= 0; i--) {
        const m = monthKeys[i];
        populationData.unshift({
          name: m,
          total: currentEstTotal,
          born: monthlyMap[m].born,
          mortality: monthlyMap[m].mortality,
        });
        currentEstTotal = Math.max(0, currentEstTotal - monthlyMap[m].born + monthlyMap[m].mortality);
      }
 

      // Fetch recent activities with related data
      const [recentFarrow, recentMating, recentHealth, recentWeaning] = await Promise.all([
        prisma.farrowRecord.findMany({ where: completedFarrow, orderBy: { created_at: 'desc' }, take: 7, include: { sow: true, staff: true } }),
        prisma.matingRecord.findMany({ orderBy: { created_at: 'desc' }, take: 7, include: { sow: true, boar: true } }),
        prisma.healthRecord.findMany({
          orderBy: { created_at: 'desc' }, take: 7,
          select: {
            id: true, created_at: true, pig_id: true, administered_to: true, illness: true,
            veterinarian: true, recovery_status: true, pig: { select: { pig_id: true } },
          },
        }),
        prisma.weaningRecord.findMany({ where: completedWeaning, orderBy: { created_at: 'desc' }, take: 7, include: { sow: true } })
      ]);

      let activities: any[] = [];

      recentFarrow.forEach(f => activities.push({
        id: `f-${f.id}`,
        date: f.created_at.toISOString().split('T')[0],
        rawDate: f.created_at,
        pigId: f.sow?.pig_id || f.sow_id,
        type: "Farrowing",
        desc: `Delivered ${f.total_born} piglets`,
        staff: f.staff?.full_name || "Staff",
        status: "Completed"
      }));

      recentMating.forEach(m => activities.push({
        id: `m-${m.id}`,
        date: m.created_at.toISOString().split('T')[0],
        rawDate: m.created_at,
        pigId: m.sow?.pig_id || m.sow_id,
        type: "Mating",
        desc: `Mated with ${m.boar?.pig_id || m.boar_id}`,
        staff: m.technician || "Staff",
        status: m.pregnancy_status || "Pending Check"
      }));

      recentHealth.forEach(h => activities.push({
        id: `h-${h.id}`,
        date: h.created_at.toISOString().split('T')[0],
        rawDate: h.created_at,
        pigId: h.pig?.pig_id || h.pig_id || h.administered_to || "Multiple",
        type: "Health",
        desc: h.illness || "Treatment",
        staff: h.veterinarian || "Staff",
        status: h.recovery_status || "In Progress"
      }));

      recentWeaning.forEach(w => activities.push({
        id: `w-${w.id}`,
        date: w.created_at.toISOString().split('T')[0],
        rawDate: w.created_at,
        pigId: w.sow?.pig_id || w.sow_id,
        type: "Weaning",
        desc: `Weaned ${w.piglets_weaned} piglets (Batch: ${w.batch_number})`,
        staff: "Staff",
        status: "Completed"
      }));

      activities.sort((a, b) => b.rawDate.getTime() - a.rawDate.getTime());
      const recentActivities = activities.slice(0, 7);

      res.json({ totalPigs, pregnantSows, totalBorn, totalRevenue, populationData, recentActivities });
    } catch (error) {
      next(error);
    }
  });


// Production Summary Analytics (Farm Production Dashboard)
router.get('/production', async (req, res) => {
  try {
    const [farrowRecords, weaningRecords, salesRecords, financialRecords] = await Promise.all([
      prisma.farrowRecord.findMany({ where: completedFarrow }),
      prisma.weaningRecord.findMany({ where: completedWeaning }),
      prisma.salesRecord.findMany(),
      prisma.financialRecord.findMany(),
    ]);

    // 1. Pre-Weaning Production Summary
    const totalPigletsBorn = farrowRecords.reduce((acc, rec) => acc + rec.total_born, 0);
    const preWeaningMortality = farrowRecords.reduce((acc, rec) => acc + rec.mortality, 0);
    const preWeaningMortalityRate = totalPigletsBorn > 0 ? (preWeaningMortality / totalPigletsBorn) * 100 : 0;
    const preWeaningLiveabilityRate = totalPigletsBorn > 0 ? 100 - preWeaningMortalityRate : 0;

    // 2. Weaning Data
    const totalPigsWeaned = weaningRecords.reduce((acc, rec) => acc + rec.piglets_weaned, 0);
    const sumWeaningWeight = weaningRecords.reduce((acc, rec) => acc + rec.average_weight, 0);
    const avgWeaningWeight = weaningRecords.length > 0 ? sumWeaningWeight / weaningRecords.length : 0;
    const postWeaningMortality = weaningRecords.reduce((acc, rec) => acc + rec.mortality, 0);
    
    const postWeaningMortalityRate = totalPigsWeaned > 0 ? (postWeaningMortality / totalPigsWeaned) * 100 : 0;
    const postWeaningLiveability = Math.max(0, totalPigsWeaned - postWeaningMortality);
    const postWeaningLiveabilityRate = totalPigsWeaned > 0 ? (postWeaningLiveability / totalPigsWeaned) * 100 : 0;

    // 3. Maturity Data
    const stock = countWeanedStock(weaningRecords, salesRecords);
    const pigsRaisedToMaturity = stock.recorded.maturedPigs;
    const totalPigsSold = salesRecords.reduce((acc, rec) => acc + rec.quantity, 0);
    const totalSalesIncome = salesRecords.reduce((acc, rec) => acc + rec.total_amount, 0);
    const monthly = new Map<string, {
      month: string; births: number; weaned: number; mortality: number; feedUsed: number | null;
      revenue: number; expenses: number; net: number;
    }>();
    function month(date: Date) {
      const key = monthKey(date);
      const existing = monthly.get(key);
      if (existing) return existing;
      const entry = { month: key, births: 0, weaned: 0, mortality: 0, feedUsed: null, revenue: 0, expenses: 0, net: 0 };
      monthly.set(key, entry);
      return monthly.get(key)!;
    }
    for (const row of farrowRecords) {
      const totals = month(row.farrow_date);
      totals.births += row.total_born;
      totals.mortality += row.mortality;
    }
    for (const row of weaningRecords) {
      const totals = month(row.weaning_date);
      totals.weaned += row.piglets_weaned;
      totals.mortality += row.mortality;
      if (row.feed_consumption !== null) totals.feedUsed = (totals.feedUsed ?? 0) + row.feed_consumption;
    }
    for (const row of financialRecords) {
      const type = row.transaction_type.toLowerCase();
      if (type !== 'income' && type !== 'expense') continue;
      const totals = month(row.transaction_date);
      if (type === 'income') totals.revenue += row.amount;
      else totals.expenses += row.amount;
      totals.net = totals.revenue - totals.expenses;
    }

    res.json({
      preWeaning: {
        totalPigletsBorn,
        preWeaningMortality,
        preWeaningMortalityRate: Number(preWeaningMortalityRate.toFixed(2)),
        preWeaningLiveabilityRate: Number(preWeaningLiveabilityRate.toFixed(2))
      },
      weaning: {
        totalPigsWeaned,
        avgWeaningWeight: Number(avgWeaningWeight.toFixed(2)),
        postWeaningMortality,
        postWeaningMortalityRate: Number(postWeaningMortalityRate.toFixed(2)),
        postWeaningLiveability,
        postWeaningLiveabilityRate: Number(postWeaningLiveabilityRate.toFixed(2))
      },
      maturity: {
        pigsRaisedToMaturity,
        totalPigsSold,
        totalSalesIncome
      },
      currentStock: stock.available,
      // Additional fields for frontend tables/charts
      productionData: [...monthly.values()].sort((a, b) => a.month.localeCompare(b.month)),
      totalBirths: totalPigletsBorn,
      totalWeaned: totalPigsWeaned,
      totalSales: totalSalesIncome,
      avgGrowthRate: null,
      mortalityRate: Number(preWeaningMortalityRate.toFixed(2))
    });
  } catch (error: any) {
    console.error('[Analytics /production]', error);
    res.status(500).json({ error: 'Failed to fetch production dashboard data', detail: error.message });
  }
});

// Category Availability - how many pigs are available per sale category
router.get('/availability', async (req, res) => {
  try {
    const [weaningRecords, breedingStock, salesRecords] = await Promise.all([
      prisma.weaningRecord.findMany({ where: completedWeaning, select: { total_left: true, maturity_due_date: true, weaning_date: true } }),
      prisma.breedingStock.findMany({ select: { pig_id: true, breeding_status: true } }),
      prisma.salesRecord.findMany({ select: { category: true, quantity: true, pig_id: true, sale_date: true } })
    ]);

    const { available } = countWeanedStock(weaningRecords, salesRecords);

    // Track specific pig_ids that have been sold as spent breeders
    const soldSpentBreederIds = new Set(
      salesRecords
        .filter(r => (r.category || '').toLowerCase() === 'spent breeders' && r.pig_id)
        .map(r => r.pig_id)
    );

    // Spent Breeders: breeding stock with 'spent' or 'culled' status, EXCLUDING the specific pig_ids that were sold
    const spentBreeders = breedingStock.filter(p => {
      const status = (p.breeding_status ?? '').toLowerCase();
      const isSpent = status.includes('spent') || status.includes('culled');
      return isSpent && !soldSpentBreederIds.has(p.pig_id);
    }).length;

    res.json({
      weaners: available.weaners,
      growers: available.growers,
      'matured pigs': available.maturedPigs,
      'spent breeders': spentBreeders,
    });
  } catch (error: any) {
    console.error('[Analytics /availability]', error);
    res.status(500).json({ error: 'Failed to fetch availability data', detail: error.message });
  }
});

// Monthly Performance Summary
router.get('/monthly-performance', async (req, res) => {
  try {
    const [farrowRecords, salesRecords, breedingStock, weaningRecords] = await Promise.all([
      prisma.farrowRecord.findMany({ where: completedFarrow }),
      prisma.salesRecord.findMany(),
      prisma.breedingStock.findMany(),
      prisma.weaningRecord.findMany({ where: completedWeaning })
    ]);

    // Grouping by YYYY-MM
    const monthlyData: Record<string, any> = {};

    // Helper to initialize month
    const initMonth = (monthKey: string) => {
      if (!monthlyData[monthKey]) {
        monthlyData[monthKey] = {
          month: monthKey,
          sow: 0,
          boar: 0,
          no_born: 0,
          males: 0,
          females: 0,
          sold: 0,
          mortality: 0,
          remaining: 0
        };
      }
    };

    // Helper to format date to YYYY-MM
    const getMonthKey = (d: Date | string) => {
      return monthKey(new Date(d));
    };

    // Aggregate Farrowing
    farrowRecords.forEach(r => {
      const m = getMonthKey(r.farrow_date);
      initMonth(m);
      monthlyData[m].no_born += r.total_born || 0;
      monthlyData[m].males += r.male_piglets || 0;
      monthlyData[m].females += r.female_piglets || 0;
      monthlyData[m].mortality += r.mortality || 0;
    });

    // Aggregate Sales
    salesRecords.forEach(r => {
      const m = getMonthKey(r.sale_date);
      initMonth(m);
      monthlyData[m].sold += r.quantity || 0;
    });

    // Aggregate Weaning Mortality (optional addition to total mortality)
    weaningRecords.forEach(r => {
      const m = getMonthKey(r.weaning_date);
      initMonth(m);
      monthlyData[m].mortality += r.mortality || 0;
    });

    // Calculate SOW and BOAR counts (cumulative up to the month)
    // We will gather all unique months we have so far, sort them, and compute cumulative
    const allMonths = Object.keys(monthlyData).sort();
    
    // Add empty months if breeding stock existed earlier
    breedingStock.forEach(b => {
      const m = getMonthKey(b.created_at);
      if (!monthlyData[m]) initMonth(m);
    });

    const sortedMonths = Object.keys(monthlyData).sort();
    let cumulativeSow = 0;
    let cumulativeBoar = 0;

    sortedMonths.forEach(m => {
      // Find breeding stock created in this month
      const addedThisMonth = breedingStock.filter(b => getMonthKey(b.created_at) === m);
      cumulativeSow += addedThisMonth.filter(b => b.gender?.toUpperCase() === 'SOW').length;
      cumulativeBoar += addedThisMonth.filter(b => b.gender?.toUpperCase() === 'BOAR').length;
      
      monthlyData[m].sow = cumulativeSow;
      monthlyData[m].boar = cumulativeBoar;
      
      // Calculate Remaining = Born - Sold - Mortality
      monthlyData[m].remaining = Math.max(0, monthlyData[m].no_born - monthlyData[m].sold - monthlyData[m].mortality);
    });

    // Format output as array
    const result = Object.values(monthlyData).sort((a: any, b: any) => b.month.localeCompare(a.month)); // Newest first

    res.json(result);
  } catch (error: any) {
    console.error('[Analytics /monthly-performance]', error);
    res.status(500).json({ error: 'Failed to fetch monthly performance', detail: error.message });
  }
});

// Sow Performance Summary
router.get('/sow-performance', async (req, res) => {
  try {
    const [farrowRecords, stock] = await Promise.all([
      prisma.farrowRecord.findMany({ where: completedFarrow }),
      prisma.breedingStock.findMany({ select: { id: true, pig_id: true } })
    ]);
    const idToPigId = stock.reduce((acc, s) => ({ ...acc, [s.id]: s.pig_id }), {} as Record<string, string>);

    const performanceMap: Record<string, any> = {};

    farrowRecords.forEach(r => {
      const sowId = idToPigId[r.sow_id] || r.sow_id; 
      if (!performanceMap[sowId]) {
        performanceMap[sowId] = { id: sowId, no_born: 0, males: 0, females: 0, farrow_dates: 0 };
      }
      performanceMap[sowId].no_born += r.total_born || 0;
      performanceMap[sowId].males += r.male_piglets || 0;
      performanceMap[sowId].females += r.female_piglets || 0;
      performanceMap[sowId].farrow_dates += 1;
    });

    res.json(Object.values(performanceMap));
  } catch (error: any) {
    console.error('[Analytics /sow-performance]', error);
    res.status(500).json({ error: 'Failed to fetch sow performance', detail: error.message });
  }
});

// Boar Performance Summary
router.get('/boar-performance', async (req, res) => {
  try {
    const [farrowRecords, stock] = await Promise.all([
      prisma.farrowRecord.findMany({ where: completedFarrow }),
      prisma.breedingStock.findMany({ select: { id: true, pig_id: true } })
    ]);
    const idToPigId = stock.reduce((acc, s) => ({ ...acc, [s.id]: s.pig_id }), {} as Record<string, string>);

    const performanceMap: Record<string, any> = {};

    farrowRecords.forEach(r => {
      const bId = r.boar_id;
      if (!bId) return;
      const boarId = idToPigId[bId] || bId; 
      
      if (!performanceMap[boarId]) {
        performanceMap[boarId] = { id: boarId, no_born: 0, males: 0, females: 0 };
      }
      performanceMap[boarId].no_born += r.total_born || 0;
      performanceMap[boarId].males += r.male_piglets || 0;
      performanceMap[boarId].females += r.female_piglets || 0;
    });

    res.json(Object.values(performanceMap));
  } catch (error: any) {
    console.error('[Analytics /boar-performance]', error);
    res.status(500).json({ error: 'Failed to fetch boar performance', detail: error.message });
  }
});
export default router;


