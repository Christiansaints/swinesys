import React, { useState, useEffect, useCallback } from "react";
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Download, Baby, Users, ShoppingCart, TrendingUp, Activity,
  RefreshCw, BarChart2, PiggyBank, AlertTriangle, CheckCircle2,
  ArrowUpDown, Layers, Calendar, Filter,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Legend, Cell,
} from "recharts";
import api from "../services/api";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "sonner";

// ── Types ────────────────────────────────────────────────────────────────────
interface MonthRow {
  month: string;
  sow: number;
  boar: number;
  no_born: number;
  males: number;
  females: number;
  sold: number;
  remaining: number;
  mortality: number;
}

interface ProductionData {
  preWeaning: {
    totalPigletsBorn: number;
    preWeaningMortality: number;
    preWeaningMortalityRate: number;
    preWeaningLiveabilityRate: number;
  };
  weaning: {
    totalPigsWeaned: number;
    avgWeaningWeight: number;
    postWeaningMortality: number;
    postWeaningMortalityRate: number;
    postWeaningLiveability: number;
    postWeaningLiveabilityRate: number;
  };
  currentStock?: {
    weaners: number;
    growers: number;
    maturedPigs: number;
  };
  maturity: {
    totalPigsSold: number;
    totalSalesIncome: number;
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const MONTH_NAMES: Record<string, string> = {
  "01": "January", "02": "February", "03": "March", "04": "April",
  "05": "May", "06": "June", "07": "July", "08": "August",
  "09": "September", "10": "October", "11": "November", "12": "December",
};

function formatMonth(m: string) {
  const [year, mon] = m.split("-");
  return `${MONTH_NAMES[mon] ?? mon} ${year}`;
}

function mfRatio(males: number, females: number) {
  if (males + females === 0) return "—";
  const ratio = females > 0 ? (males / females).toFixed(2) : "∞";
  return `${ratio}:1`;
}

function exportCSV(rows: MonthRow[], totals: MonthRow) {
  const headers = ["Month", "SOW", "BOAR", "NO. BORN", "MALES", "FEMALES", "M:F RATIO", "SOLD", "REMAINING", "MORTALITY"];
  const body = rows.map(r =>
    [formatMonth(r.month), r.sow, r.boar, r.no_born, r.males, r.females, mfRatio(r.males, r.females), r.sold, r.remaining, r.mortality].join(",")
  );
  const footer = ["GRAND TOTAL", totals.sow, totals.boar, totals.no_born, totals.males, totals.females, mfRatio(totals.males, totals.females), totals.sold, totals.remaining, totals.mortality].join(",");
  const csv = [headers.join(","), ...body, footer].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `production-performance-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

// ── Colour helpers ───────────────────────────────────────────────────────────
const CHART_COLORS = ["#22c55e", "#3b82f6", "#ec4899", "#f59e0b", "#8b5cf6", "#14b8a6"];

// ════════════════════════════════════════════════════════════════════════════
export default function ProductionSummary() {
  const { loading: authLoading, user } = useAuth();
  const navigate = useNavigate();

  // ── State ─────────────────────────────────────────────────────────────────
  const [prodData, setProdData]       = useState<ProductionData | null>(null);
  const [monthlyRows, setMonthlyRows] = useState<MonthRow[]>([]);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  // Pivot / filter controls
  const [yearFilter, setYearFilter]   = useState<string>("all");
  const [sortCol, setSortCol]         = useState<keyof MonthRow>("month");
  const [sortDir, setSortDir]         = useState<"asc" | "desc">("desc");
  const [activeChart, setActiveChart] = useState<"bar" | "line">("bar");

  // ── Auth guard ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!authLoading && !user) navigate("/login");
  }, [authLoading, user, navigate]);

  // ── Fetch ─────────────────────────────────────────────────────────────────
  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [prodRes, monthlyRes] = await Promise.all([
        api.get("/analytics/production"),
        api.get("/analytics/monthly-performance"),
      ]);
      setProdData(prodRes.data);
      setMonthlyRows(monthlyRes.data);
      setLastRefresh(new Date());
      if (silent) toast.success("Data refreshed");
    } catch (e) {
      console.error(e);
      toast.error("Failed to load production data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { if (!authLoading && user) fetchAll(); }, [authLoading, user, fetchAll]);
  useFarmDataRefresh(() => { if (!authLoading && user) void fetchAll(); });

  // ── Derived data ──────────────────────────────────────────────────────────
  const availableYears = Array.from(
    new Set(monthlyRows.map(r => r.month.split("-")[0]))
  ).sort((a, b) => b.localeCompare(a));


  const filteredRows = monthlyRows
    .filter(r => yearFilter === "all" || r.month.startsWith(yearFilter))
    .sort((a, b) => {
      const av = (a as any)[sortCol];
      const bv = (b as any)[sortCol];
      const cmp = typeof av === "string" ? av.localeCompare(bv) : av - bv;
      return sortDir === "asc" ? cmp : -cmp;
    });

  const totals: MonthRow = filteredRows.reduce<MonthRow>(
    (acc, r) => ({
      month: "TOTAL",
      sow: Math.max(acc.sow, r.sow),
      boar: Math.max(acc.boar, r.boar),
      no_born: acc.no_born + r.no_born,
      males: acc.males + r.males,
      females: acc.females + r.females,
      sold: acc.sold + r.sold,
      remaining: acc.remaining + r.remaining,
      mortality: acc.mortality + r.mortality,
    }),
    { month: "TOTAL", sow: 0, boar: 0, no_born: 0, males: 0, females: 0, sold: 0, remaining: 0, mortality: 0 }
  );


  // Chart data (last 12 months or filtered)
  const chartData = [...filteredRows].reverse().slice(-12).map(r => ({
    name: r.month.slice(5),        // "MM"
    born: r.no_born,
    sold: r.sold,
    mortality: r.mortality,
    remaining: r.remaining,
  }));

  // ── Sort toggle ────────────────────────────────────────────────────────────
  const handleSort = (col: keyof MonthRow) => {
    if (sortCol === col) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortCol(col); setSortDir("desc"); }
  };

  const SortIcon = ({ col }: { col: keyof MonthRow }) => (
    <ArrowUpDown className={`inline h-3 w-3 ml-1 ${sortCol === col ? "text-primary" : "text-muted-foreground/40"}`} />
  );

  // ── Loading ────────────────────────────────────────────────────────────────
  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <RefreshCw className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm">Loading production data…</p>
      </div>
    </div>
  );

  if (!prodData) return (
    <div className="flex items-center justify-center h-64 text-muted-foreground">
      Failed to load production data.
    </div>
  );

  const { preWeaning, weaning, currentStock, maturity } = prodData;

  // ── KPI Cards ─────────────────────────────────────────────────────────────
  const kpiCards = [
    {
      label: "Total Born (All Time)",
      value: totals.no_born.toLocaleString(),
      sub: `${totals.males} males · ${totals.females} females`,
      icon: Baby,
      color: "text-blue-600",
      border: "border-l-blue-500",
      bg: "bg-blue-50 dark:bg-blue-950/30",
    },
    {
      label: "Total Sold",
      value: totals.sold.toLocaleString(),
      sub: `₱${maturity.totalSalesIncome.toLocaleString()} income`,
      icon: ShoppingCart,
      color: "text-emerald-600",
      border: "border-l-emerald-500",
      bg: "bg-emerald-50 dark:bg-emerald-950/30",
    },
    {
      label: "Remaining Stock",
      value: totals.remaining.toLocaleString(),
      sub: "Sum of monthly remaining counts",
      icon: PiggyBank,
      color: "text-purple-600",
      border: "border-l-purple-500",
      bg: "bg-purple-50 dark:bg-purple-950/30",
    },
    {
      label: "Total Mortality",
      value: totals.mortality.toLocaleString(),
      sub: "Farrowing and weaning losses in selected months",
      icon: AlertTriangle,
      color: "text-amber-600",
      border: "border-l-amber-500",
      bg: "bg-amber-50 dark:bg-amber-950/30",
    },
    {
      label: "M : F Ratio",
      value: mfRatio(totals.males, totals.females),
      sub: `${totals.males} males / ${totals.females} females`,
      icon: Users,
      color: "text-pink-600",
      border: "border-l-pink-500",
      bg: "bg-pink-50 dark:bg-pink-950/30",
    },
    {
      label: "Liveability Rate",
      value: `${preWeaning.preWeaningLiveabilityRate}%`,
      sub: `Pre-weaning survivability`,
      icon: CheckCircle2,
      color: "text-teal-600",
      border: "border-l-teal-500",
      bg: "bg-teal-50 dark:bg-teal-950/30",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Production Summary</h1>
          <p className="text-muted-foreground flex items-center gap-2 mt-1">
            Real-time performance data · synced with Sales Records
            <Badge variant="outline" className="text-xs gap-1">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </Badge>
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchAll(true)}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportCSV(filteredRows, totals)}
          >
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Last refreshed */}
      <p className="text-xs text-muted-foreground -mt-3">
        Last updated: {lastRefresh.toLocaleTimeString()}
      </p>

      {/* ── KPI Cards ──────────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map(c => {
          const Icon = c.icon;
          return (
            <Card key={c.label} className={`border-l-4 ${c.border}`}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1 pt-3 px-4">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide leading-snug">
                  {c.label}
                </CardTitle>
                <Icon className={`h-4 w-4 flex-shrink-0 ${c.color}`} />
              </CardHeader>
              <CardContent className="px-4 pb-3">
                <div className={`text-2xl font-bold ${c.color}`}>{c.value}</div>
                <p className="text-[11px] text-muted-foreground mt-0.5">{c.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* ── KPI Detail Cards (3-column) ─────────────────────────────── */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {/* Pre-Weaning */}
        <Card className="shadow-sm">
          <CardHeader className="border-b pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Baby className="h-4 w-4 text-blue-600" /> Pre-Weaning Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableBody>
                {[
                  ["Total piglets born (all records)", preWeaning.totalPigletsBorn, ""],
                  ["Mortality recorded at farrowing", preWeaning.preWeaningMortality, "text-red-600"],
                  ["Mortality rate", `${preWeaning.preWeaningMortalityRate}%`, "text-red-600"],
                  ["Liveability rate", `${preWeaning.preWeaningLiveabilityRate}%`, "text-emerald-700"],
                ].map(([label, val, cls]) => (
                  <TableRow key={label as string}>
                    <TableCell className="text-xs text-muted-foreground py-2">{label}</TableCell>
                    <TableCell className={`text-right font-bold text-sm py-2 ${cls}`}>{val}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Weaning */}
        <Card className="shadow-sm">
          <CardHeader className="border-b pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-amber-600" /> Weaning Data
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableBody>
                {[
                  ["Total pigs weaned", weaning.totalPigsWeaned, ""],
                  ["Average weaning weight", `${weaning.avgWeaningWeight} kg`, ""],
                  ["Additional mortality recorded at weaning", weaning.postWeaningMortality, "text-red-600"],
                  ["Post-weaning liveability", weaning.postWeaningLiveability, "text-emerald-700"],
                  ["Liveability rate", `${weaning.postWeaningLiveabilityRate}%`, "text-emerald-700"],
                ].map(([label, val, cls]) => (
                  <TableRow key={label as string}>
                    <TableCell className="text-xs text-muted-foreground py-2">{label}</TableCell>
                    <TableCell className={`text-right font-bold text-sm py-2 ${cls}`}>{val}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="border-b pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <PiggyBank className="h-4 w-4 text-purple-600" /> Current Weaned Stock
            </CardTitle>
            <CardDescription>Estimated from batch records and sales by stage.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {currentStock ? <Table>
              <TableBody>
                {([
                  ["Weaners", currentStock.weaners],
                  ["Growers", currentStock.growers],
                  ["Matured Pigs", currentStock.maturedPigs],
                ] as const).map(([label, count]) => (
                  <TableRow key={label}>
                    <TableCell className="text-xs text-muted-foreground py-2">{label}</TableCell>
                    <TableCell className="text-right font-bold text-sm py-2">{count.toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table> : <p className="px-6 py-3 text-sm text-muted-foreground">Refresh while connected to load current stock.</p>}
          </CardContent>
        </Card>

        {/* Sales */}
        <Card className="shadow-sm">
          <CardHeader className="border-b pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShoppingCart className="h-4 w-4 text-emerald-600" /> Sales Totals
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableBody>
                {[
                  ["Total pigs sold", maturity.totalPigsSold, ""],
                  ["Total sales income", `₱${maturity.totalSalesIncome.toLocaleString()}`, "text-emerald-700 text-base"],
                ].map(([label, val, cls]) => (
                  <TableRow key={label as string}>
                    <TableCell className="text-xs text-muted-foreground py-2">{label}</TableCell>
                    <TableCell className={`text-right font-bold py-2 ${cls}`}>{val}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* ── Chart ──────────────────────────────────────────────────────── */}
      {chartData.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart2 className="h-4 w-4 text-blue-600" />
                  Monthly Performance Chart
                </CardTitle>
                <CardDescription>Born vs Sold vs Mortality per month</CardDescription>
              </div>
              <div className="flex gap-1 border rounded-lg p-0.5">
                <Button
                  size="sm"
                  variant={activeChart === "bar" ? "default" : "ghost"}
                  className="h-7 px-3 text-xs"
                  onClick={() => setActiveChart("bar")}
                >
                  Bar
                </Button>
                <Button
                  size="sm"
                  variant={activeChart === "line" ? "default" : "ghost"}
                  className="h-7 px-3 text-xs"
                  onClick={() => setActiveChart("line")}
                >
                  Line
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="h-[260px] pt-0">
            <ResponsiveContainer width="100%" height="100%">
              {activeChart === "bar" ? (
                <BarChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="born"      name="Born"      fill="#3b82f6" radius={[3,3,0,0]} />
                  <Bar dataKey="sold"      name="Sold"      fill="#22c55e" radius={[3,3,0,0]} />
                  <Bar dataKey="mortality" name="Mortality" fill="#ef4444" radius={[3,3,0,0]} />
                </BarChart>
              ) : (
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Legend iconSize={10} wrapperStyle={{ fontSize: "11px" }} />
                  <Line type="monotone" dataKey="born"      name="Born"      stroke="#3b82f6" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="sold"      name="Sold"      stroke="#22c55e" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="remaining" name="Remaining" stroke="#8b5cf6" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="mortality" name="Mortality" stroke="#ef4444" strokeWidth={2} dot={false} />
                </LineChart>
              )}
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* ── Performance Pivot Table ─────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Layers className="h-4 w-4 text-purple-600" />
                Monthly Performance Table
                <Badge variant="outline" className="text-xs ml-1">Pivot</Badge>
              </CardTitle>
              <CardDescription>
                Aggregated from Farrow Records, Weaning Records &amp; Sales — auto-synced
              </CardDescription>
            </div>
            {/* Pivot controls */}
            <div className="flex flex-wrap gap-2 items-center">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <Select value={yearFilter} onValueChange={setYearFilter}>
                  <SelectTrigger className="h-8 w-28 text-xs">
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Years</SelectItem>
                    {availableYears.map(y => (
                      <SelectItem key={y} value={y}>{y}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1.5"
                onClick={() => fetchAll(true)}
                disabled={refreshing}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                Refresh Table
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1.5"
                onClick={() => exportCSV(filteredRows, totals)}
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredRows.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <Activity className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No production data yet</p>
              <p className="text-sm mt-1">Add farrow records or sales to generate this report.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                {/* Table header */}
                <thead>
                  <tr className="bg-muted/60 border-y">
                    {(
                      [
                        ["month",     "MONTH",       "text-left"],
                        ["sow",       "SOW",         "text-center"],
                        ["boar",      "BOAR",        "text-center"],
                        ["no_born",   "NO. BORN",    "text-center"],
                        ["males",     "MALES",       "text-center"],
                        ["females",   "FEMALES",     "text-center"],
                        [null,        "M:F RATIO",   "text-center"],
                        ["sold",      "SOLD",        "text-center"],
                        ["remaining", "REMAINING",   "text-center"],
                        ["mortality", "MORTALITY",   "text-center"],
                      ] as [keyof MonthRow | null, string, string][]
                    ).map(([col, label, align]) => (
                      <th
                        key={label}
                        className={`px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider ${align} ${col ? "cursor-pointer hover:text-foreground select-none" : ""}`}
                        onClick={col ? () => handleSort(col) : undefined}
                      >
                        {label}
                        {col && <SortIcon col={col} />}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredRows.map((row, idx) => {
                    return (
                      <tr
                        key={row.month}
                        className={`border-b transition-colors ${idx % 2 === 0 ? "bg-background" : "bg-muted/20"} hover:bg-muted/40`}
                      >
                        {/* Month */}
                        <td className="px-4 py-2.5 font-semibold text-sm whitespace-nowrap">
                          {formatMonth(row.month)}
                        </td>
                        {/* SOW */}
                        <td className="px-4 py-2.5 text-center">
                          <span className="inline-flex items-center justify-center gap-1">
                            <span className="inline-block w-2 h-2 rounded-full bg-pink-400" />
                            <span className="font-mono font-semibold">{row.sow}</span>
                          </span>
                        </td>
                        {/* BOAR */}
                        <td className="px-4 py-2.5 text-center">
                          <span className="inline-flex items-center justify-center gap-1">
                            <span className="inline-block w-2 h-2 rounded-full bg-blue-400" />
                            <span className="font-mono font-semibold">{row.boar}</span>
                          </span>
                        </td>
                        {/* NO. BORN */}
                        <td className="px-4 py-2.5 text-center font-mono font-bold text-blue-700 dark:text-blue-400 text-base">
                          {row.no_born}
                        </td>
                        {/* MALES */}
                        <td className="px-4 py-2.5 text-center font-mono text-sky-600 dark:text-sky-400">
                          {row.males}
                        </td>
                        {/* FEMALES */}
                        <td className="px-4 py-2.5 text-center font-mono text-pink-600 dark:text-pink-400">
                          {row.females}
                        </td>
                        {/* M:F RATIO */}
                        <td className="px-4 py-2.5 text-center">
                          <Badge variant="outline" className="text-xs font-mono">
                            {mfRatio(row.males, row.females)}
                          </Badge>
                        </td>
                        {/* SOLD */}
                        <td className="px-4 py-2.5 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {row.sold}
                        </td>
                        {/* REMAINING */}
                        <td className="px-4 py-2.5 text-center">
                          <span className={`font-mono font-semibold ${row.remaining > 0 ? "text-purple-700 dark:text-purple-400" : "text-muted-foreground"}`}>
                            {row.remaining}
                          </span>
                        </td>
                        {/* MORTALITY */}
                        <td className="px-4 py-2.5 text-center">
                          {row.mortality > 0 ? (
                            <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-600 dark:text-amber-400">
                              {row.mortality}
                            </span>
                          ) : (
                            <span className="text-muted-foreground font-mono">0</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Grand Totals Footer */}
                <tfoot>
                  <tr className="bg-muted/80 border-t-2 border-border font-bold">
                    <td className="px-4 py-3 text-xs uppercase tracking-wider font-extrabold">
                      Grand Total
                    </td>
                    <td className="px-4 py-3 text-center font-mono">{totals.sow}</td>
                    <td className="px-4 py-3 text-center font-mono">{totals.boar}</td>
                    <td className="px-4 py-3 text-center font-mono text-blue-700 dark:text-blue-400 text-base">{totals.no_born}</td>
                    <td className="px-4 py-3 text-center font-mono text-sky-600">{totals.males}</td>
                    <td className="px-4 py-3 text-center font-mono text-pink-600">{totals.females}</td>
                    <td className="px-4 py-3 text-center">
                      <Badge className="text-xs font-mono bg-slate-600">
                        {mfRatio(totals.males, totals.females)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-emerald-700 dark:text-emerald-400 text-base">{totals.sold}</td>
                    <td className="px-4 py-3 text-center font-mono text-purple-700 dark:text-purple-400">{totals.remaining}</td>
                    <td className="px-4 py-3 text-center font-mono text-red-600 dark:text-red-400">{totals.mortality}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
