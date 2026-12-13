import React, { useState, useEffect, useCallback } from "react";
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Activity, Search, Download, TrendingUp, Scale, Wheat, HeartPulse, Plus, Edit, Trash2, MoreHorizontal, CalendarDays, LineChart as LineChartIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import api, { submitFarmEntry } from '../services/api';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend, Cell } from "recharts";
import { toast } from 'sonner';

const ITEMS_PER_PAGE = 8;

const optionalNumbers = ['daily_gain', 'feed_intake', 'feed_conversion_ratio', 'health_score'] as const;

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  "Market Ready": "default", "Active Breeder": "secondary", "Growing": "outline", "Under Observation": "destructive"
};
const growthColor: Record<string, string> = {
  "Excellent": "text-green-700 font-medium", "Good": "text-blue-700 font-medium",
  "Normal": "text-gray-700", "Below Avg": "text-red-600 font-medium"
};
const riskColor: Record<string, string> = {
  "Low": "text-green-700", "Medium": "text-amber-600", "High": "text-red-700"
};

export default function PerformanceData() {
  const [activeTab, setActiveTab] = useState("monthly");

  // --- Monthly Summary State ---
  const [monthlyData, setMonthlyData] = useState<any[]>([]);
  const [sowPerfRows, setSowPerfRows] = useState<any[]>([]);
  const [boarPerfRows, setBoarPerfRows] = useState<any[]>([]);
  const [monthlyLoading, setMonthlyLoading] = useState(true);

  // --- Individual Tracking State ---
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);
  const [form, setForm] = useState<any>({ pig_id: "", current_weight: "", daily_gain: "", feed_intake: "", feed_conversion_ratio: "", growth_rate: "Normal", health_score: "", reproductive_performance: "", mortality_risk: "Low", overall_status: "Growing" });

  const fetchIndividualData = useCallback(() => {
    setLoading(true);
    api.get('/performance')
      .then(res => setRecords(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const fetchMonthlyData = useCallback(() => {
    setMonthlyLoading(true);
    Promise.all([
      api.get('/analytics/monthly-performance'),
      api.get('/analytics/sow-performance'),
      api.get('/analytics/boar-performance'),
    ]).then(([monthlyRes, sowRes, boarRes]) => {
      setMonthlyData(monthlyRes.data);
      setSowPerfRows(sowRes.data);
      setBoarPerfRows(boarRes.data);
    }).catch(console.error).finally(() => setMonthlyLoading(false));
  }, []);

  useEffect(() => {
    fetchIndividualData();
    fetchMonthlyData();
  }, [fetchIndividualData, fetchMonthlyData]);
  useFarmDataRefresh(() => { fetchIndividualData(); fetchMonthlyData(); });

  function mfRatio(males: number, females: number) {
    if (males + females === 0) return "—";
    const ratio = females > 0 ? (males / females).toFixed(2) : "∞";
    return `${ratio}:1`;
  }

  const monthlyTotals = monthlyData.reduce(
    (acc, r) => ({
      no_born: acc.no_born + r.no_born,
      males: acc.males + r.males,
      females: acc.females + r.females,
      sold: acc.sold + r.sold,
      remaining: acc.remaining + r.remaining,
      mortality: acc.mortality + r.mortality,
    }),
    { no_born: 0, males: 0, females: 0, sold: 0, remaining: 0, mortality: 0 }
  );

  const sowTotals = sowPerfRows.reduce((acc, r) => ({
    no_born: acc.no_born + r.no_born,
    males: acc.males + r.males,
    females: acc.females + r.females,
    farrow_dates: (acc.farrow_dates ?? 0) + (r.farrow_dates ?? 0),
  }), { no_born: 0, males: 0, females: 0, farrow_dates: 0 });

  const boarTotals = boarPerfRows.reduce((acc, r) => ({
    no_born: acc.no_born + r.no_born,
    males: acc.males + r.males,
    females: acc.females + r.females,
  }), { no_born: 0, males: 0, females: 0 });


  const handleSave = async () => {
    const weight = form.current_weight;
    if (!form.pig_id.trim() || typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0) {
      toast.error('Enter a pig ID and a valid weight.');
      return;
    }
    const measurements = Object.fromEntries(optionalNumbers.map(key => [key, form[key] === '' ? null : form[key]]));
    if (Object.values(measurements).some(value => value !== null &&
      (typeof value !== 'number' || !Number.isFinite(value))) ||
      (measurements.health_score !== null && !Number.isInteger(measurements.health_score))) {
      toast.error('Enter valid numbers for the measurements and a whole-number health score.');
      return;
    }
    const payload = { ...form, pig_id: form.pig_id.trim(), ...measurements };
    try {
      if (isEditOpen) {
        await api.put(`/performance/${currentRecord.id}`, payload);
      } else {
        if (!await submitFarmEntry('/performance', payload)) {
          setIsAddOpen(false);
          return;
        }
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchIndividualData();
      toast.success(isEditOpen ? 'Record updated!' : 'Record added!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save performance record.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this record?')) return;
    try {
      await api.delete(`/performance/${id}`);
      fetchIndividualData();
      toast.success('Record deleted.');
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record.');
    }
  };

  const openAdd = () => {
    setForm({ pig_id: "", current_weight: "", daily_gain: "", feed_intake: "", feed_conversion_ratio: "", growth_rate: "Normal", health_score: "", reproductive_performance: "", mortality_risk: "Low", overall_status: "Growing" });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      pig_id: rec.pig?.pig_id || rec.pig_id || "", 
      current_weight: rec.current_weight ?? "",
      daily_gain: rec.daily_gain ?? "",
      feed_intake: rec.feed_intake ?? "",
      feed_conversion_ratio: rec.feed_conversion_ratio ?? "",
      growth_rate: rec.growth_rate || "Normal", 
      health_score: rec.health_score ?? "",
      reproductive_performance: rec.reproductive_performance || "", 
      mortality_risk: rec.mortality_risk || "Low", 
      overall_status: rec.overall_status || "Growing"
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    ((r.pig?.pig_id || r.pig_id)?.toLowerCase().includes(search.toLowerCase())) &&
    (statusFilter === "all" || r.overall_status === statusFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const avgDailyGain = records.length > 0 ? (records.reduce((s, r) => s + r.daily_gain, 0) / records.length).toFixed(2) : "0.00";
  const avgFcr = records.length > 0 ? (records.reduce((s, r) => s + r.feed_conversion_ratio, 0) / records.length).toFixed(2) : "0.00";
  const avgHealth = records.length > 0 ? Math.round(records.reduce((s, r) => s + r.health_score, 0) / records.length) : 0;
  const marketReady = records.filter(r => r.overall_status === "Market Ready").length;

  const weightTrendData = records.length > 0
    ? records.slice(0, 8).map((r, i) => ({ week: `W${i + 1}`, avg: Number(r.current_weight || 0) }))
    : [
        { week: "W1", avg: 7 }, { week: "W2", avg: 12 }, { week: "W3", avg: 19 },
        { week: "W4", avg: 28 }, { week: "W5", avg: 38 }, { week: "W6", avg: 51 },
        { week: "W7", avg: 65 }, { week: "W8", avg: 80 },
      ];

  const chartData = [...monthlyData].reverse();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Performance Data</h1>
          <p className="text-muted-foreground">Track farm-wide monthly performance and individual pig growth metrics</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { fetchMonthlyData(); fetchIndividualData(); }}>
            <TrendingUp className="h-4 w-4 mr-2" />Refresh
          </Button>
          {activeTab === "individual" && (
            <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Record</Button>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-2 max-w-sm mb-4">
          <TabsTrigger value="monthly"><CalendarDays className="h-4 w-4 mr-2" />Monthly Summary</TabsTrigger>
          <TabsTrigger value="individual"><Activity className="h-4 w-4 mr-2" />Individual Tracking</TabsTrigger>
        </TabsList>

        {/* ── TAB 1: MONTHLY SUMMARY ────────────────────────────────────────── */}
        <TabsContent value="monthly" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Total Born YTD</CardTitle>
                <Plus className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-emerald-700">
                  {monthlyData.reduce((s, m) => s + m.no_born, 0)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Total Sold YTD</CardTitle>
                <Scale className="h-4 w-4 text-blue-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-700">
                  {monthlyData.reduce((s, m) => s + m.sold, 0)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Total Mortality YTD</CardTitle>
                <HeartPulse className="h-4 w-4 text-red-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-700">
                  {monthlyData.reduce((s, m) => s + m.mortality, 0)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Remaining Growth Stock</CardTitle>
                <Activity className="h-4 w-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-amber-700">
                  {monthlyData.reduce((s, m) => s + m.remaining, 0)}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5" />Monthly Farm Performance</CardTitle>
              <CardDescription>Aggregate monthly inventory, births, sales, and mortality</CardDescription>
            </CardHeader>
            <CardContent>
              {monthlyLoading ? (
                <div className="text-center py-12 text-muted-foreground">Loading monthly data...</div>
              ) : monthlyData.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">No historical data available yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50 uppercase text-xs tracking-wider">
                        <TableHead className="font-bold text-black dark:text-white">Month</TableHead>
                        <TableHead className="text-center">Sow</TableHead>
                        <TableHead className="text-center">Boar</TableHead>
                        <TableHead className="text-center font-bold text-emerald-700 dark:text-emerald-400">No. Born</TableHead>
                        <TableHead className="text-center">Males</TableHead>
                        <TableHead className="text-center">Females</TableHead>
                        <TableHead className="text-center font-bold text-blue-700 dark:text-blue-400">Sold</TableHead>
                        <TableHead className="text-center font-bold text-amber-700 dark:text-amber-400">Remaining</TableHead>
                        <TableHead className="text-center font-bold text-red-600 dark:text-red-400">Mortality</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monthlyData.map((row) => (
                        <TableRow key={row.month} className="hover:bg-muted/30 transition-colors">
                          <TableCell className="font-bold">{row.month}</TableCell>
                          <TableCell className="text-center font-medium">{row.sow}</TableCell>
                          <TableCell className="text-center font-medium">{row.boar}</TableCell>
                          <TableCell className="text-center font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50/30 dark:bg-emerald-950/20">{row.no_born}</TableCell>
                          <TableCell className="text-center text-muted-foreground">{row.males}</TableCell>
                          <TableCell className="text-center text-muted-foreground">{row.females}</TableCell>
                          <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400 bg-blue-50/30 dark:bg-blue-950/20">{row.sold}</TableCell>
                          <TableCell className="text-center font-bold text-amber-700 dark:text-amber-400 bg-amber-50/30 dark:bg-amber-950/20">{row.remaining}</TableCell>
                          <TableCell className="text-center font-bold text-red-600 dark:text-red-400 bg-red-50/30 dark:bg-red-950/20">{row.mortality}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <tfoot>
                      <tr className="bg-muted/80 border-t-2 border-border font-bold">
                        <td className="px-4 py-3 text-xs uppercase tracking-wider font-extrabold">Grand Total</td>
                        <td className="text-center font-mono">—</td>
                        <td className="text-center font-mono">—</td>
                        <td className="text-center font-mono text-emerald-700 dark:text-emerald-400 text-base bg-emerald-50/50 dark:bg-emerald-950/40">{monthlyTotals.no_born}</td>
                        <td className="text-center font-mono">{monthlyTotals.males}</td>
                        <td className="text-center font-mono">{monthlyTotals.females}</td>
                        <td className="text-center font-mono text-blue-700 dark:text-blue-400 text-base bg-blue-50/50 dark:bg-blue-950/40">{monthlyTotals.sold}</td>
                        <td className="text-center font-mono text-amber-700 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/40">{monthlyTotals.remaining}</td>
                        <td className="text-center font-mono text-red-600 dark:text-red-400 bg-red-50/50 dark:bg-red-950/40">{monthlyTotals.mortality}</td>
                      </tr>
                    </tfoot>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Sow Performance */}
          <Card className="shadow-sm">
            <CardHeader className="border-b pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <HeartPulse className="h-4 w-4 text-pink-600" />
                Sow Performance
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 uppercase text-xs tracking-wider">
                      <TableHead className="font-bold text-center">Sow ID</TableHead>
                      <TableHead className="text-center font-bold text-emerald-700 dark:text-emerald-400">No. Born</TableHead>
                      <TableHead className="text-center">Males</TableHead>
                      <TableHead className="text-center">Females</TableHead>
                      <TableHead className="text-center">Farrow Dates</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sowPerfRows.map((row) => (
                      <TableRow key={row.id} className="hover:bg-muted/30 transition-colors">
                        <TableCell className="text-center font-bold">{row.id}</TableCell>
                        <TableCell className="text-center font-mono text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50/30 dark:bg-emerald-950/20">{row.no_born}</TableCell>
                        <TableCell className="text-center font-mono">{row.males}</TableCell>
                        <TableCell className="text-center font-mono">{row.females}</TableCell>
                        <TableCell className="text-center font-mono">{row.farrow_dates ?? '-'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <tfoot>
                    <tr className="bg-muted/80 border-t-2 border-border font-bold">
                      <td className="px-4 py-3 text-xs uppercase tracking-wider font-extrabold text-center">Grand Total</td>
                      <td className="text-center font-mono text-emerald-700 dark:text-emerald-400 text-base bg-emerald-50/50 dark:bg-emerald-950/40">{sowTotals.no_born}</td>
                      <td className="text-center font-mono">{sowTotals.males}</td>
                      <td className="text-center font-mono">{sowTotals.females}</td>
                      <td className="text-center font-mono">{sowTotals.farrow_dates}</td>
                    </tr>
                  </tfoot>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Boar Performance */}
          <Card className="shadow-sm">
            <CardHeader className="border-b pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <HeartPulse className="h-4 w-4 text-blue-600" />
                Boar Performance
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 uppercase text-xs tracking-wider">
                      <TableHead className="font-bold text-center">Boar ID</TableHead>
                      <TableHead className="text-center font-bold text-emerald-700 dark:text-emerald-400">No. Born</TableHead>
                      <TableHead className="text-center">Males</TableHead>
                      <TableHead className="text-center">Females</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {boarPerfRows.map((row) => (
                      <TableRow key={row.id} className="hover:bg-muted/30 transition-colors">
                        <TableCell className="text-center font-bold">{row.id}</TableCell>
                        <TableCell className="text-center font-mono text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50/30 dark:bg-emerald-950/20">{row.no_born}</TableCell>
                        <TableCell className="text-center font-mono">{row.males}</TableCell>
                        <TableCell className="text-center font-mono">{row.females}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <tfoot>
                    <tr className="bg-muted/80 border-t-2 border-border font-bold">
                      <td className="px-4 py-3 text-xs uppercase tracking-wider font-extrabold text-center">Grand Total</td>
                      <td className="text-center font-mono text-emerald-700 dark:text-emerald-400 text-base bg-emerald-50/50 dark:bg-emerald-950/40">{boarTotals.no_born}</td>
                      <td className="text-center font-mono">{boarTotals.males}</td>
                      <td className="text-center font-mono">{boarTotals.females}</td>
                    </tr>
                  </tfoot>
                </Table>
              </div>
            </CardContent>
          </Card>

          {monthlyData.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Production Trends</CardTitle>
                <CardDescription>Visual comparison of Births vs Sales vs Mortality</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip cursor={{ fill: "var(--muted)" }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="no_born" name="Born" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="sold" name="Sold" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="mortality" name="Mortality" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ── TAB 2: INDIVIDUAL TRACKING ──────────────────────────────────────── */}
        <TabsContent value="individual" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Daily Gain</CardTitle><TrendingUp className="h-4 w-4 text-green-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-green-700">{avgDailyGain} kg/day</div><p className="text-xs text-muted-foreground">Farm-wide average</p></CardContent></Card>
            <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Feed Conv. Ratio</CardTitle><Wheat className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{avgFcr}</div><p className="text-xs text-muted-foreground">Lower is better (target: &lt;3.0)</p></CardContent></Card>
            <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Health Score</CardTitle><HeartPulse className="h-4 w-4 text-blue-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-blue-700">{avgHealth}/100</div><p className="text-xs text-muted-foreground">Based on vet assessments</p></CardContent></Card>
            <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Market Ready</CardTitle><Scale className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{marketReady}</div><p className="text-xs text-muted-foreground">Ready for sale (90+ kg)</p></CardContent></Card>
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base"><LineChartIcon className="h-4 w-4 inline mr-2" />Average Weight Trend (Grow-Out Group)</CardTitle></CardHeader>
            <CardContent className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightTrendData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="week" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={v => `${v}kg`} />
                  <Tooltip formatter={(v: any) => `${v} kg`} />
                  <Line type="monotone" dataKey="avg" name="Avg Weight" stroke="#22c55e" strokeWidth={2.5} dot={{ fill: "#22c55e", r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base"><Activity className="h-5 w-5" />Individual Performance Records</CardTitle>
                <div className="flex flex-col sm:flex-row w-full sm:w-auto gap-2">
                  <div className="relative flex-1 sm:flex-initial w-full"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search pig, breed..." className="pl-8 w-full sm:w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
                  <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                    <SelectTrigger className="w-44"><SelectValue placeholder="Status" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="Market Ready">Market Ready</SelectItem>
                      <SelectItem value="Active Breeder">Active Breeder</SelectItem>
                      <SelectItem value="Growing">Growing</SelectItem>
                      <SelectItem value="Under Observation">Under Observation</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pig ID</TableHead><TableHead>Weight (kg)</TableHead>
                      <TableHead>Daily Gain</TableHead><TableHead>Feed Intake</TableHead><TableHead>FCR</TableHead>
                      <TableHead>Growth Rate</TableHead><TableHead>Health Score</TableHead><TableHead>Repro. Perf.</TableHead>
                      <TableHead>Risk</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow><TableCell colSpan={11} className="text-center py-8">Loading...</TableCell></TableRow>
                    ) : paginated.length === 0
                      ? <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground py-8">No records found.</TableCell></TableRow>
                      : paginated.map(r => (
                        <TableRow key={r.id}>
                          <TableCell><Badge variant="outline">{r.pig?.pig_id || r.pig_id}</Badge></TableCell>
                          <TableCell className="font-semibold">{r.current_weight}</TableCell>
                          <TableCell>{r.daily_gain} kg</TableCell>
                          <TableCell>{r.feed_intake} kg</TableCell>
                          <TableCell>{r.feed_conversion_ratio}</TableCell>
                          <TableCell><span className={growthColor[r.growth_rate]}>{r.growth_rate}</span></TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <div className="w-16 bg-gray-200 rounded-full h-1.5"><div className="h-1.5 rounded-full bg-green-500" style={{ width: `${r.health_score}%` }} /></div>
                              <span className="text-xs">{r.health_score}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{r.reproductive_performance || ""}</TableCell>
                          <TableCell><span className={`text-xs font-medium ${riskColor[r.mortality_risk]}`}>{r.mortality_risk}</span></TableCell>
                          <TableCell><Badge variant={statusVariant[r.overall_status] ?? "outline"}>{r.overall_status}</Badge></TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-8 w-8 p-0">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => openEdit(r)}><Edit className="mr-2 h-4 w-4"/> Edit</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => handleDelete(r.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4"/> Delete</DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))
                    }
                  </TableBody>
                </Table>
              </div>
              <div className="flex items-center justify-between mt-4">
                <p className="text-sm text-muted-foreground">Showing {paginated.length} of {filtered.length} records</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => {
        if (!open) { setIsAddOpen(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Record' : 'Add Performance Record'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 py-2">
            {([ 
              ["pig_id","Pig ID", "text"], 
              ["current_weight","Weight (kg)", "number"], 
              ["daily_gain","Daily Gain", "number"], 
              ["feed_intake","Feed Intake", "number"], 
              ["feed_conversion_ratio","FCR", "number"], 
              ["growth_rate","Growth Rate", "text"], 
              ["health_score","Health Score", "number"], 
              ["reproductive_performance","Repro. Perf.", "text"], 
              ["mortality_risk","Mortality Risk", "text"], 
              ["overall_status","Status", "text"] 
            ] as [string,string,string][]).map(([key, label, type]) => (
              <div key={key} className={key === "reproductive_performance" ? "col-span-2 md:col-span-1" : ""}>
                <Label className="text-xs font-medium">{label}</Label>
                {["growth_rate","mortality_risk","overall_status"].includes(key) ? (
                  <Select value={(form as any)[key]} onValueChange={v => setForm((f: any) => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {key === "growth_rate" && ["Excellent","Good","Normal","Below Avg"].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                      {key === "mortality_risk" && ["Low","Medium","High"].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                      {key === "overall_status" && ["Market Ready","Active Breeder","Growing","Under Observation"].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input type={type} value={(form as any)[key]} onChange={e => setForm((f: any) => ({ ...f, [key]: type === 'number' ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value }))} />
                )}
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }}>Cancel</Button>
            <Button onClick={handleSave}>Save Record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
