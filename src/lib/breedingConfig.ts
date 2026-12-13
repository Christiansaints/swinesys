const cycleDefaults = [
  { id: 'pregnancy', label: 'No. of Days to Check Pregnancy', defaultVal: '50' },
  { id: 'weaning', label: 'No. of Days from Birth to Weaning', defaultVal: '30' },
  { id: 'maturity', label: 'No. of Days from Birth to Maturity', defaultVal: '150' },
  { id: 'gestation', label: 'No. of Days from Mating to Farrowing (Gestation)', defaultVal: '114' },
] as const;

export function parseBreedingDays(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) return;
  const days = Number(value);
  if (Number.isSafeInteger(days) && days >= 0) return days;
}

export function parseBreedingCycles(value: unknown) {
  let decoded: unknown = value;
  if (typeof value === 'string') {
    try {
      decoded = JSON.parse(value);
    } catch {
      decoded = null;
    }
  }
  const saved = Array.isArray(decoded) ? decoded : [];
  return cycleDefaults.map(cycle => {
    const match: unknown = saved.find((row: unknown) =>
      typeof row === 'object' && row !== null && 'id' in row && row.id === cycle.id);
    const days = typeof match === 'object' && match !== null && 'days' in match
      ? parseBreedingDays(match.days) : undefined;
    return { ...cycle, days: days === undefined ? cycle.defaultVal : String(days) };
  });
}

export function addBreedingDays(date: Date, days: number, fallbackDays: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  if (Number.isFinite(result.getTime())) return result;
  const fallback = new Date(date);
  fallback.setUTCDate(fallback.getUTCDate() + fallbackDays);
  return fallback;
}
