export type MatingRecordRow = {
  mating_date?: string;
  expected_farrow_date?: string | null;
  pregnancy_status?: string | null;
};

function startOfMonth(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function endOfMonth(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
}

function inRange(dateStr: string | undefined, start: Date, end: Date): boolean {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  return d >= start && d <= end;
}

export function computeMatingStats(records: MatingRecordRow[]) {
  const now = new Date();
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);
  const in30Days = new Date(now);
  in30Days.setDate(in30Days.getDate() + 30);

  const thisMonth = records.filter((r) => inRange(r.mating_date, monthStart, monthEnd));
  const pendingChecks = records.filter(
    (r) => (r.pregnancy_status ?? "").toLowerCase() === "pending"
  ).length;

  const confirmed = records.filter((r) =>
    ["confirmed", "farrowed"].includes((r.pregnancy_status ?? "").toLowerCase())
  ).length;
  const conceptionRate =
    records.length > 0 ? Math.round((confirmed / records.length) * 100) : 0;

  const expectedFarrows30 = records.filter((r) => {
    if (!r.expected_farrow_date) return false;
    const d = new Date(r.expected_farrow_date);
    return d >= now && d <= in30Days;
  }).length;

  return {
    matingsThisMonth: thisMonth.length,
    conceptionRate,
    pendingChecks,
    expectedFarrows30,
  };
}
