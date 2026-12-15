import type { Prisma, SalesRecord, WeaningRecord } from '@prisma/client';
import { weaningDraftRemarks } from './breedingLifecycle';

export const completedWeaning: Prisma.WeaningRecordWhereInput = {
  OR: [{ remarks: null }, { remarks: { not: weaningDraftRemarks } }],
};

type StockCounts = { weaners: number; growers: number; maturedPigs: number };
type WeaningStock = Pick<WeaningRecord, 'total_left' | 'weaning_date' | 'maturity_due_date'>;
type StockSale = Pick<SalesRecord, 'category' | 'quantity' | 'sale_date'>;
const weanerDays = 60;
const millisecondsPerDay = 86_400_000;
const saleStages = new Map<string, keyof StockCounts>([
  ['weaners', 'weaners'], ['growers', 'growers'], ['matured pigs', 'maturedPigs'],
]);

export function countWeanedStock(weanings: WeaningStock[], sales: StockSale[], now = new Date()) {
  const recorded: StockCounts = { weaners: 0, growers: 0, maturedPigs: 0 };
  for (const row of weanings) {
    if (row.weaning_date > now) continue;
    if (row.maturity_due_date && row.maturity_due_date <= now) {
      recorded.maturedPigs += Math.max(0, row.total_left);
      continue;
    }
    const daysSinceWeaning = (now.getTime() - row.weaning_date.getTime()) / millisecondsPerDay;
    const stage = daysSinceWeaning > weanerDays ? 'growers' : 'weaners';
    recorded[stage] += Math.max(0, row.total_left);
  }

  const available = { ...recorded };
  for (const sale of sales) {
    if (sale.sale_date > now || sale.quantity <= 0) continue;
    const stage = saleStages.get(sale.category.trim().toLowerCase());
    if (stage) available[stage] = Math.max(0, available[stage] - sale.quantity);
  }
  return { recorded, available };
}
