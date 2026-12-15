import React, { useState, useEffect, useCallback } from "react";
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Wheat, Plus, CheckCircle2, Clock, XCircle, Edit, Trash2, MoreHorizontal,
  Search, Package, TrendingUp, PiggyBank, BarChart2, FileText, Download,
  AlertTriangle, RefreshCw, Pencil, Save, X, ChevronDown, ChevronUp
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Area, AreaChart, Cell, Legend,
} from "recharts";
import api, { submitFarmEntry } from "../services/api";
import { toast } from "sonner";

// ── Types ──────────────────────────────────────────────────────────────────
interface SummaryRow {
  id: string;
  category_name: string;
  number_of_pigs: number;
  automatic_pig_count?: number;
  is_manual_override: boolean;
  manual_pig_count: number | null;
  quantity_per_pig: number;
  total_amount: number;
  feed_type: string | null;
  notes: string | null;
}
interface SummaryData { rows: SummaryRow[]; totalPigs: number; totalFeed: number; topCategory: string; }
interface InventoryItem { id: string; feed_name: string; stock_quantity: number; unit: string; low_stock_threshold: number; notes: string | null; }
interface ReportRow { date?: string; week?: string; month?: string; totalFeed: number; sessions: number; completed?: number; }

// ── Constants ──────────────────────────────────────────────────────────────
const CATEGORY_COLORS: Record<string, string> = {
  "Pregnant Sows":  "#ec4899",
  "Nursing Sows":   "#8b5cf6",
  "Weaners":        "#f59e0b",
  "Growers":        "#22c55e",
  "Matured Pigs":   "#0d9488",
  "Breeding Boars": "#3b82f6",
  "Resting Sows":   "#94a3b8",
};
const CATEGORY_BG: Record<string, string> = {
  "Pregnant Sows":  "bg-pink-50 dark:bg-pink-950/30",
  "Nursing Sows":   "bg-purple-50 dark:bg-purple-950/30",
  "Weaners":        "bg-amber-50 dark:bg-amber-950/30",
  "Growers":        "bg-emerald-50 dark:bg-emerald-950/30",
  "Matured Pigs":   "bg-teal-50 dark:bg-teal-950/30",
  "Breeding Boars": "bg-blue-50 dark:bg-blue-950/30",
  "Resting Sows":   "bg-slate-50 dark:bg-slate-950/30",
};
const SCHEDULE_STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  Completed: "default", "In Progress": "secondary", Pending: "outline", Missed: "destructive", Scheduled: "outline",
};
const SCHEDULE_STATUS_ICON: Record<string, React.ReactNode> = {
  Completed: <CheckCircle2 className="h-4 w-4 text-green-500" />,
  "In Progress": <Clock className="h-4 w-4 text-blue-500" />,
  Pending: <Clock className="h-4 w-4 text-amber-500" />,
  Scheduled: <Clock className="h-4 w-4 text-blue-500" />,
  Missed: <XCircle className="h-4 w-4 text-red-500" />,
};
const ITEMS_PER_PAGE = 8;

// ── Helpers ────────────────────────────────────────────────────────────────
function exportCSV(rows: SummaryRow[], totals: { pigs: number; feed: number }) {
  const header = "Category,Number of Pigs,Qty/Pig (kg),Total Feed (kg),Feed Type\n";
  const body = rows.map(r =>
    `"${r.category_name}",${r.number_of_pigs},${r.quantity_per_pig.toFixed(2)},${r.total_amount.toFixed(2)},"${r.feed_type ?? ''}"`
  ).join("\n");
  const footer = `\nTOTAL,${totals.pigs},,${totals.feed.toFixed(2)},`;
  const blob = new Blob([header + body + footer], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `feeding-summary-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

function exportReportCSV(data: ReportRow[], type: string) {
  const header = type === "daily"
    ? "Date,Total Feed (kg),Sessions,Completed\n"
    : type === "weekly"
    ? "Week Starting,Total Feed (kg),Sessions\n"
    : "Month,Total Feed (kg),Sessions\n";
  const body = data.map(r => {
    const key = r.date ?? r.week ?? r.month ?? "";
    return type === "daily"
      ? `"${key}",${r.totalFeed.toFixed(2)},${r.sessions},${r.completed ?? 0}`
      : `"${key}",${r.totalFeed.toFixed(2)},${r.sessions}`;
  }).join("\n");
  const blob = new Blob([header + body], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `feeding-${type}-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

// ══════════════════════════════════════════════════════════════════════════
export default function FeedingSchedule() {
  // ── Tab state
  const [activeTab, setActiveTab] = useState("summary");

  // ── Summary tab
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [editingRow, setEditingRow] = useState<string | null>(null);
  const [editQty, setEditQty] = useState<any>("");
  const [editFeedType, setEditFeedType] = useState<string>("");
  const [editPigCount, setEditPigCount] = useState<string>("");

  // ── Inventory tab
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [invLoading, setInvLoading] = useState(false);
  const [invDialogOpen, setInvDialogOpen] = useState(false);
  const [editingInv, setEditingInv] = useState<InventoryItem | null>(null);
  const [invForm, setInvForm] = useState<any>({ feed_name: "", stock_quantity: "", unit: "kg", low_stock_threshold: "", notes: "" });

  // ── Schedules tab
  const [schedules, setSchedules] = useState<any[]>([]);
  const [schedLoading, setSchedLoading] = useState(false);
  const [schedSearch, setSchedSearch] = useState("");
  const [schedStatusFilter, setSchedStatusFilter] = useState("all");
  const [schedPage, setSchedPage] = useState(1);
  const [schedDialogOpen, setSchedDialogOpen] = useState(false);
  const [editingSched, setEditingSched] = useState<any | null>(null);
  const [schedForm, setSchedForm] = useState<any>({ pig_group: "", feed_type: "", feeding_time: "", quantity: "", nutrition_type: "", assigned_staff: "", feeding_status: "Pending", notes: "" });

  // ── Reports tab
  const [reportType, setReportType] = useState<"daily" | "weekly" | "monthly">("daily");
  const [reportData, setReportData] = useState<ReportRow[]>([]);
  const [reportLoading, setReportLoading] = useState(false);

  // ── Fetch functions ────────────────────────────────────────────────────
  const fetchSummary = useCallback(() => {
    setSummaryLoading(true);
    api.get("/feeding-monitor/summary")
      .then(r => setSummary(r.data))
      .catch(e => { console.error(e); toast.error("Failed to load feeding summary"); })
      .finally(() => setSummaryLoading(false));
  }, []);

  const fetchInventory = useCallback(() => {
    setInvLoading(true);
    api.get("/feeding-monitor/inventory")
      .then(r => setInventory(r.data))
      .catch(console.error)
      .finally(() => setInvLoading(false));
  }, []);

  const fetchSchedules = useCallback(() => {
    setSchedLoading(true);
    api.get("/feeding")
      .then(r => setSchedules(r.data))
      .catch(console.error)
      .finally(() => setSchedLoading(false));
  }, []);

  const fetchReport = useCallback((type: "daily" | "weekly" | "monthly") => {
    setReportLoading(true);
    api.get(`/feeding-monitor/reports/${type}`)
      .then(r => setReportData(r.data))
      .catch(console.error)
      .finally(() => setReportLoading(false));
  }, []);

  useEffect(() => { fetchSummary(); fetchInventory(); fetchSchedules(); }, [fetchSummary, fetchInventory, fetchSchedules]);
  useEffect(() => { fetchReport(reportType); }, [reportType, fetchReport]);
  useFarmDataRefresh(() => { fetchSummary(); fetchInventory(); fetchSchedules(); fetchReport(reportType); });

  // ── Summary inline editing ─────────────────────────────────────────────
  const startEditRow = (row: SummaryRow) => {
    setEditingRow(row.id);
    setEditQty(row.quantity_per_pig);
    setEditFeedType(row.feed_type ?? "");
    setEditPigCount(row.manual_pig_count !== null ? String(row.manual_pig_count) : "");
  };
  const cancelEditRow = () => setEditingRow(null);
  const saveEditRow = async (row: SummaryRow) => {
    try {
      await api.put(`/feeding-monitor/categories/${row.id}`, { 
        quantity_per_pig: editQty, 
        feed_type: editFeedType,
        manual_pig_count: editPigCount === "" ? null : Number(editPigCount)
      });
      toast.success(`Updated ${row.category_name}`);
      setEditingRow(null);
      fetchSummary();
    } catch { toast.error("Failed to save"); }
  };

  // ── Inventory CRUD ─────────────────────────────────────────────────────
  const openAddInv = () => { setEditingInv(null); setInvForm({ feed_name: "", stock_quantity: "", unit: "kg", low_stock_threshold: "", notes: "" }); setInvDialogOpen(true); };
  const openEditInv = (item: InventoryItem) => { setEditingInv(item); setInvForm({ feed_name: item.feed_name, stock_quantity: item.stock_quantity || "", unit: item.unit, low_stock_threshold: item.low_stock_threshold || "", notes: item.notes ?? "" }); setInvDialogOpen(true); };
  const saveInv = async () => {
    try {
      if (editingInv) {
        await api.put(`/feeding-monitor/inventory/${editingInv.id}`, invForm);
        toast.success("Inventory updated");
      } else {
        if (!await submitFarmEntry("/feeding-monitor/inventory", invForm)) { setInvDialogOpen(false); return; }
        toast.success("Feed stock added");
      }
      setInvDialogOpen(false);
      fetchInventory();
    } catch { toast.error("Failed to save inventory"); }
  };
  const deleteInv = async (id: string) => {
    if (!confirm("Delete this feed stock entry?")) return;
    try { await api.delete(`/feeding-monitor/inventory/${id}`); fetchInventory(); toast.success("Deleted"); }
    catch { toast.error("Failed to delete"); }
  };

  // Confirm & deduct today's total feed from inventory
  const applyDailyFeeding = async () => {
    if (!summary || inventory.length === 0) { toast.error("No inventory to deduct from"); return; }
    if (!confirm(`Deduct ${summary.totalFeed.toFixed(1)} kg from the first feed stock entry?`)) return;
    try {
      await api.post(`/feeding-monitor/inventory/${inventory[0].id}/deduct`, { amount: summary.totalFeed });
      toast.success(`Deducted ${summary.totalFeed.toFixed(1)} kg from ${inventory[0].feed_name}`);
      fetchInventory();
    } catch { toast.error("Failed to deduct"); }
  };

  // ── Schedule CRUD ──────────────────────────────────────────────────────
  const openAddSched = () => { setEditingSched(null); setSchedForm({ pig_group: "", feed_type: "", feeding_time: "", quantity: "", nutrition_type: "", assigned_staff: "", feeding_status: "Pending", notes: "" }); setSchedDialogOpen(true); };
  const openEditSched = (r: any) => { setEditingSched(r); setSchedForm({ pig_group: r.pig_group ?? "", feed_type: r.feed_type ?? "", feeding_time: r.feeding_time ?? "", quantity: r.quantity || "", nutrition_type: r.nutrition_type ?? "", assigned_staff: r.assigned_staff ?? "", feeding_status: r.feeding_status ?? "Pending", notes: r.notes ?? "" }); setSchedDialogOpen(true); };
  const saveSched = async () => {
    try {
      if (editingSched) { await api.put(`/feeding/${editingSched.id}`, schedForm); toast.success("Updated"); }
      else { if (!await submitFarmEntry("/feeding", schedForm)) { setSchedDialogOpen(false); return; } toast.success("Schedule added"); }
      setSchedDialogOpen(false);
      fetchSchedules();
    } catch { toast.error("Failed to save"); }
  };
  const deleteSched = async (id: string) => {
    if (!confirm("Delete this schedule?")) return;
    try { await api.delete(`/feeding/${id}`); fetchSchedules(); toast.success("Deleted"); }
    catch { toast.error("Failed to delete"); }
  };

  const filteredScheds = schedules.filter(r =>
    (r.pig_group?.toLowerCase().includes(schedSearch.toLowerCase()) || r.feed_type?.toLowerCase().includes(schedSearch.toLowerCase()) || r.assigned_staff?.toLowerCase().includes(schedSearch.toLowerCase())) &&
    (schedStatusFilter === "all" || r.feeding_status === schedStatusFilter)
  );
  const schedTotalPages = Math.ceil(filteredScheds.length / ITEMS_PER_PAGE) || 1;
  const paginatedScheds = filteredScheds.slice((schedPage - 1) * ITEMS_PER_PAGE, schedPage * ITEMS_PER_PAGE);

  // ── Dashboard card stats ───────────────────────────────────────────────
  const totalInventory = inventory.reduce((s, i) => s + i.stock_quantity, 0);
  const lowStockCount = inventory.filter(i => i.stock_quantity <= i.low_stock_threshold).length;

  // ══════════════════════════════════════════════════════════════════════
  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Feeding Schedule</h1>
          <p className="text-muted-foreground">Farm feeding summary, inventory & schedule monitoring</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchSummary}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
          <Button size="sm" onClick={openAddSched}><Plus className="h-4 w-4 mr-2" />Add Schedule</Button>
        </div>
      </div>

      {/* Top stat cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-l-4 border-l-emerald-500">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Feed Today</CardTitle>
            <Wheat className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-700">{summaryLoading ? "—" : `${(summary?.totalFeed ?? 0).toFixed(1)} kg`}</div>
            <p className="text-xs text-muted-foreground">Across all categories</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-blue-500">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Pigs</CardTitle>
            <PiggyBank className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-700">{summaryLoading ? "—" : (summary?.totalPigs ?? 0)}</div>
            <p className="text-xs text-muted-foreground">Active on farm</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-purple-500">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Top Consumer</CardTitle>
            <TrendingUp className="h-4 w-4 text-purple-500" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold text-purple-700 truncate">{summaryLoading ? "—" : (summary?.topCategory ?? "N/A")}</div>
            <p className="text-xs text-muted-foreground">Highest feed category</p>
          </CardContent>
        </Card>
        <Card className={`border-l-4 ${lowStockCount > 0 ? "border-l-amber-500" : "border-l-slate-400"}`}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Feed Inventory</CardTitle>
            <Package className={`h-4 w-4 ${lowStockCount > 0 ? "text-amber-500" : "text-slate-400"}`} />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalInventory.toFixed(0)} kg</div>
            <p className="text-xs text-muted-foreground">
              {lowStockCount > 0 ? <span className="text-amber-600 flex items-center gap-1"><AlertTriangle className="h-3 w-3" />{lowStockCount} item{lowStockCount > 1 ? "s" : ""} low stock</span> : "All stocks adequate"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4 max-w-xl">
          <TabsTrigger value="summary"><Wheat className="h-4 w-4 mr-1.5" />Summary</TabsTrigger>
          <TabsTrigger value="inventory"><Package className="h-4 w-4 mr-1.5" />Inventory</TabsTrigger>
          <TabsTrigger value="schedules"><Clock className="h-4 w-4 mr-1.5" />Schedules</TabsTrigger>
          <TabsTrigger value="reports"><BarChart2 className="h-4 w-4 mr-1.5" />Reports</TabsTrigger>
        </TabsList>

        {/* ── TAB 1: FEED SUMMARY ─────────────────────────────────────────── */}
        <TabsContent value="summary" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg"><Wheat className="h-5 w-5 text-emerald-600" />Farm Feeding Summary</CardTitle>
                  <CardDescription>Daily feed requirements based on estimated stock and any manual counts.</CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => summary && exportCSV(summary.rows, { pigs: summary.totalPigs, feed: summary.totalFeed })}>
                    <Download className="h-4 w-4 mr-1.5" />Export CSV
                  </Button>
                  <Button variant="default" size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={applyDailyFeeding}>
                    <CheckCircle2 className="h-4 w-4 mr-1.5" />Apply Feeding
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {summaryLoading ? (
                <div className="text-center py-12 text-muted-foreground">Loading summary…</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-muted/60 border-y">
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground uppercase text-xs tracking-wider w-[200px]">Category</th>
                        <th className="text-center px-4 py-3 font-semibold text-muted-foreground uppercase text-xs tracking-wider">No. of Pigs</th>
                        <th className="text-center px-4 py-3 font-semibold text-muted-foreground uppercase text-xs tracking-wider">Qty / Pig (kg)</th>
                        <th className="text-center px-4 py-3 font-semibold text-muted-foreground uppercase text-xs tracking-wider">Total Amount (kg)</th>
                        <th className="text-center px-4 py-3 font-semibold text-muted-foreground uppercase text-xs tracking-wider w-[120px]">Feed Type</th>
                        <th className="text-center px-4 py-3 font-semibold text-muted-foreground uppercase text-xs tracking-wider w-[80px]">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(summary?.rows ?? []).map((row, idx) => (
                        <tr
                          key={row.id}
                          className={`border-b transition-colors ${CATEGORY_BG[row.category_name] ?? ""} hover:brightness-95`}
                        >
                          {/* Category */}
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-block w-3 h-3 rounded-full flex-shrink-0"
                                style={{ backgroundColor: CATEGORY_COLORS[row.category_name] ?? "#94a3b8" }}
                              />
                              <span className="font-semibold">{row.category_name}</span>
                            </div>
                          </td>
                          {/* No. of Pigs — editable override */}
                          <td className="px-4 py-3 text-center">
                            {editingRow === row.id ? (
                              <Input
                                type="number"
                                placeholder="Auto"
                                className="w-20 mx-auto h-8 text-center text-sm font-mono"
                                value={editPigCount}
                                min={0}
                                onChange={e => setEditPigCount(e.target.value)}
                              />
                            ) : (
                              <div className="flex items-center justify-center gap-1.5">
                                <span className="font-mono font-bold text-base">{row.number_of_pigs}</span>
                                {row.is_manual_override && <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 bg-amber-50 text-amber-700 border-amber-200">
                                  Manual{row.automatic_pig_count !== undefined && ` · Auto ${row.automatic_pig_count}`}
                                </Badge>}
                              </div>
                            )}
                          </td>
                          {/* Qty / Pig — editable */}
                          <td className="px-4 py-3 text-center">
                            {editingRow === row.id ? (
                              <Input
                                type="number"
                                className="w-20 mx-auto h-8 text-center text-sm font-mono"
                                value={editQty}
                                min={0}
                                step={0.1}
                                onChange={e => setEditQty(e.target.value === "" ? "" : Number(e.target.value))}
                              />
                            ) : (
                              <span className="font-mono font-semibold">{row.quantity_per_pig.toFixed(2)}</span>
                            )}
                          </td>
                          {/* Total Amount — auto-calculated */}
                          <td className="px-4 py-3 text-center">
                            <span className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400">
                              {editingRow === row.id
                                ? ((editPigCount === "" ? row.automatic_pig_count ?? row.number_of_pigs : Number(editPigCount)) * editQty).toFixed(2)
                                : row.total_amount.toFixed(2)
                              }
                            </span>
                          </td>
                          {/* Feed Type — editable */}
                          <td className="px-4 py-3 text-center">
                            {editingRow === row.id ? (
                              <Input
                                className="w-28 mx-auto h-8 text-xs"
                                value={editFeedType}
                                onChange={e => setEditFeedType(e.target.value)}
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground">{row.feed_type ?? "—"}</span>
                            )}
                          </td>
                          {/* Actions */}
                          <td className="px-4 py-3 text-center">
                            {editingRow === row.id ? (
                              <div className="flex items-center justify-center gap-1">
                                <Button size="icon" variant="ghost" className="h-7 w-7 text-emerald-600" onClick={() => saveEditRow(row)}><Save className="h-3.5 w-3.5" /></Button>
                                <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={cancelEditRow}><X className="h-3.5 w-3.5" /></Button>
                              </div>
                            ) : (
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-primary" onClick={() => startEditRow(row)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {/* Totals row */}
                    <tfoot>
                      <tr className="bg-muted font-bold border-t-2 border-border">
                        <td className="px-4 py-3 uppercase text-xs tracking-wider">TOTAL</td>
                        <td className="px-4 py-3 text-center font-mono text-base">{summary?.totalPigs ?? 0}</td>
                        <td className="px-4 py-3 text-center text-muted-foreground text-xs">—</td>
                        <td className="px-4 py-3 text-center font-mono text-base text-emerald-700 dark:text-emerald-400">
                          {(summary?.totalFeed ?? 0).toFixed(2)} kg
                        </td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Category Bar Chart */}
          {!summaryLoading && summary && summary.rows.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Feed Consumption by Category</CardTitle>
                <CardDescription>Daily total feed requirement (kg) per pig group</CardDescription>
              </CardHeader>
              <CardContent className="h-[280px] pt-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.rows} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="category_name" fontSize={11} tickLine={false} axisLine={false} tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <YAxis fontSize={11} tickLine={false} axisLine={false} tickFormatter={v => `${v}kg`} tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <Tooltip formatter={(v: any) => [`${Number(v).toFixed(2)} kg`, "Total Feed"]} />
                    <Bar dataKey="total_amount" radius={[4, 4, 0, 0]}>
                      {summary.rows.map((row) => (
                        <Cell key={row.id} fill={CATEGORY_COLORS[row.category_name] ?? "#94a3b8"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ── TAB 2: FEED INVENTORY ───────────────────────────────────────── */}
        <TabsContent value="inventory" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg"><Package className="h-5 w-5 text-blue-600" />Feed Inventory</CardTitle>
                  <CardDescription>Track feed stocks and get low-stock alerts</CardDescription>
                </div>
                <Button size="sm" onClick={openAddInv}><Plus className="h-4 w-4 mr-1.5" />Add Stock</Button>
              </div>
            </CardHeader>
            <CardContent>
              {invLoading ? (
                <div className="text-center py-10 text-muted-foreground">Loading…</div>
              ) : inventory.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground">No feed inventory records yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Feed Name</TableHead>
                        <TableHead className="text-right">Stock (kg)</TableHead>
                        <TableHead className="text-center">Unit</TableHead>
                        <TableHead className="text-right">Low Stock Threshold</TableHead>
                        <TableHead className="text-center">Status</TableHead>
                        <TableHead>Notes</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inventory.map(item => {
                        const isLow = item.stock_quantity <= item.low_stock_threshold;
                        return (
                          <TableRow key={item.id} className={isLow ? "bg-amber-50/50 dark:bg-amber-950/20" : ""}>
                            <TableCell className="font-medium">{item.feed_name}</TableCell>
                            <TableCell className={`text-right font-mono font-bold ${isLow ? "text-amber-600" : "text-emerald-700"}`}>
                              {item.stock_quantity.toFixed(1)}
                            </TableCell>
                            <TableCell className="text-center text-muted-foreground">{item.unit}</TableCell>
                            <TableCell className="text-right text-muted-foreground">{item.low_stock_threshold}</TableCell>
                            <TableCell className="text-center">
                              {isLow
                                ? <Badge variant="destructive" className="text-xs"><AlertTriangle className="h-3 w-3 mr-1" />Low Stock</Badge>
                                : <Badge variant="default" className="text-xs bg-emerald-600">Adequate</Badge>
                              }
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground max-w-[140px] truncate">{item.notes ?? "—"}</TableCell>
                            <TableCell className="text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => openEditInv(item)}><Edit className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => deleteInv(item.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {/* Totals row */}
                      <TableRow className="bg-muted/50 font-bold">
                        <TableCell>Total</TableCell>
                        <TableCell className="text-right font-mono">{totalInventory.toFixed(1)}</TableCell>
                        <TableCell colSpan={5} />
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB 3: SCHEDULES ─────────────────────────────────────────────── */}
        <TabsContent value="schedules" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2 text-lg"><Clock className="h-5 w-5" />Feeding Schedules</CardTitle>
                <div className="flex flex-col sm:flex-row w-full sm:w-auto gap-2">
                  <div className="relative flex-1 sm:flex-initial">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="Search group, feed, staff…" className="pl-8 w-full sm:w-52" value={schedSearch} onChange={e => { setSchedSearch(e.target.value); setSchedPage(1); }} />
                  </div>
                  <Select value={schedStatusFilter} onValueChange={v => { setSchedStatusFilter(v); setSchedPage(1); }}>
                    <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="Completed">Completed</SelectItem>
                      <SelectItem value="Pending">Pending</SelectItem>
                      <SelectItem value="Scheduled">Scheduled</SelectItem>
                      <SelectItem value="Missed">Missed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {/* Quick stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                {["Completed", "Pending", "Scheduled", "Missed"].map(s => (
                  <div key={s} className="rounded-lg border px-3 py-2 flex items-center gap-2">
                    {SCHEDULE_STATUS_ICON[s]}
                    <div>
                      <p className="text-xs text-muted-foreground">{s}</p>
                      <p className="font-bold">{schedules.filter(r => r.feeding_status === s).length}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pig Group</TableHead><TableHead>Feed Type</TableHead>
                      <TableHead>Time</TableHead><TableHead>Qty (kg)</TableHead>
                      <TableHead>Nutrition</TableHead><TableHead>Staff</TableHead>
                      <TableHead>Status</TableHead><TableHead>Notes</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {schedLoading ? (
                      <TableRow><TableCell colSpan={9} className="text-center py-8">Loading…</TableCell></TableRow>
                    ) : paginatedScheds.length === 0 ? (
                      <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">No schedules found.</TableCell></TableRow>
                    ) : paginatedScheds.map(r => (
                      <TableRow key={r.id} className={r.feeding_status === "Missed" ? "bg-red-50/50" : ""}>
                        <TableCell className="font-medium text-sm">{r.pig_group}</TableCell>
                        <TableCell className="text-sm">{r.feed_type}</TableCell>
                        <TableCell className="font-mono text-sm">{r.feeding_time}</TableCell>
                        <TableCell className="font-semibold">{r.quantity}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{r.nutrition_type}</TableCell>
                        <TableCell className="text-sm">{r.assigned_staff}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            {SCHEDULE_STATUS_ICON[r.feeding_status]}
                            <Badge variant={SCHEDULE_STATUS_VARIANT[r.feeding_status]}>{r.feeding_status}</Badge>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[140px] truncate">{r.notes || "—"}</TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEditSched(r)}><Edit className="mr-2 h-4 w-4" />Edit</DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => deleteSched(r.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex items-center justify-between mt-4">
                <p className="text-sm text-muted-foreground">Showing {paginatedScheds.length} of {filteredScheds.length} schedules</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={schedPage === 1} onClick={() => setSchedPage(p => p - 1)}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={schedPage >= schedTotalPages} onClick={() => setSchedPage(p => p + 1)}>Next</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── TAB 4: REPORTS ───────────────────────────────────────────────── */}
        <TabsContent value="reports" className="space-y-4 mt-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg"><FileText className="h-5 w-5 text-blue-600" />Feed Consumption Reports</CardTitle>
                  <CardDescription>Daily, weekly and monthly aggregated feed usage</CardDescription>
                </div>
                <div className="flex gap-2">
                  <Select value={reportType} onValueChange={v => setReportType(v as any)}>
                    <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={() => exportReportCSV(reportData, reportType)}>
                    <Download className="h-4 w-4 mr-1.5" />Export
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Chart */}
              {reportLoading ? (
                <div className="text-center py-10 text-muted-foreground">Loading report…</div>
              ) : reportData.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground">No schedule data for this period yet. Add feeding schedules to generate reports.</div>
              ) : (
                <>
                  <div className="h-[250px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={reportData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                        <defs>
                          <linearGradient id="feedGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey={reportType === "daily" ? "date" : reportType === "weekly" ? "week" : "month"} fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis fontSize={11} tickLine={false} axisLine={false} tickFormatter={v => `${v}kg`} />
                        <Tooltip formatter={(v: any) => [`${Number(v).toFixed(2)} kg`, "Feed Used"]} />
                        <Area type="monotone" dataKey="totalFeed" stroke="#22c55e" strokeWidth={2} fill="url(#feedGradient)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  {/* Table */}
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{reportType === "daily" ? "Date" : reportType === "weekly" ? "Week Starting" : "Month"}</TableHead>
                          <TableHead className="text-right">Total Feed (kg)</TableHead>
                          <TableHead className="text-right">Sessions</TableHead>
                          {reportType === "daily" && <TableHead className="text-right">Completed</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {reportData.map((r, i) => {
                          const key = r.date ?? r.week ?? r.month ?? String(i);
                          return (
                            <TableRow key={key}>
                              <TableCell className="font-medium">{key}</TableCell>
                              <TableCell className="text-right font-mono font-semibold text-emerald-700">{r.totalFeed.toFixed(2)}</TableCell>
                              <TableCell className="text-right">{r.sessions}</TableCell>
                              {reportType === "daily" && <TableCell className="text-right">{r.completed ?? 0}</TableCell>}
                            </TableRow>
                          );
                        })}
                        <TableRow className="bg-muted/50 font-bold">
                          <TableCell>Grand Total</TableCell>
                          <TableCell className="text-right font-mono">{reportData.reduce((s, r) => s + r.totalFeed, 0).toFixed(2)}</TableCell>
                          <TableCell className="text-right">{reportData.reduce((s, r) => s + r.sessions, 0)}</TableCell>
                          {reportType === "daily" && <TableCell className="text-right">{reportData.reduce((s, r) => s + (r.completed ?? 0), 0)}</TableCell>}
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ── INVENTORY DIALOG ──────────────────────────────────────────────── */}
      <Dialog open={invDialogOpen} onOpenChange={open => { if (!open) setInvDialogOpen(false); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editingInv ? "Edit Feed Stock" : "Add Feed Stock"}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="col-span-2">
              <Label className="text-xs font-medium">Feed Name</Label>
              <Input value={invForm.feed_name} onChange={e => setInvForm((f: any) => ({ ...f, feed_name: e.target.value }))} placeholder="e.g. Grower Pellets" />
            </div>
            <div>
              <Label className="text-xs font-medium">Stock Quantity</Label>
              <Input type="number" value={invForm.stock_quantity} onChange={e => setInvForm((f: any) => ({ ...f, stock_quantity: e.target.value === "" ? "" : Number(e.target.value) }))} />
            </div>
            <div>
              <Label className="text-xs font-medium">Unit</Label>
              <Select value={invForm.unit} onValueChange={v => setInvForm((f: any) => ({ ...f, unit: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="kg">kg</SelectItem>
                  <SelectItem value="bags">bags</SelectItem>
                  <SelectItem value="tons">tons</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs font-medium">Low Stock Threshold</Label>
              <Input type="number" value={invForm.low_stock_threshold} onChange={e => setInvForm((f: any) => ({ ...f, low_stock_threshold: e.target.value === "" ? "" : Number(e.target.value) }))} />
            </div>
            <div className="col-span-2">
              <Label className="text-xs font-medium">Notes</Label>
              <Input value={invForm.notes} onChange={e => setInvForm((f: any) => ({ ...f, notes: e.target.value }))} placeholder="Optional notes" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInvDialogOpen(false)}>Cancel</Button>
            <Button onClick={saveInv}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── SCHEDULE DIALOG ───────────────────────────────────────────────── */}
      <Dialog open={schedDialogOpen} onOpenChange={open => { if (!open) setSchedDialogOpen(false); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editingSched ? "Edit Schedule" : "Add Feeding Schedule"}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            {([
              ["pig_group", "Pig Group", "text"],
              ["feed_type", "Feed Type", "text"],
              ["feeding_time", "Feeding Time", "time"],
              ["quantity", "Quantity (kg)", "number"],
              ["nutrition_type", "Nutrition Type", "text"],
              ["assigned_staff", "Assigned Staff", "text"],
              ["notes", "Notes", "text"],
            ] as [string, string, string][]).map(([key, label, type]) => (
              <div key={key} className={key === "notes" ? "col-span-2" : ""}>
                <Label className="text-xs font-medium">{label}</Label>
                {key === "feeding_status" ? (
                  <Select value={(schedForm as any)[key]} onValueChange={v => setSchedForm((f: any) => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Completed">Completed</SelectItem>
                      <SelectItem value="Pending">Pending</SelectItem>
                      <SelectItem value="Scheduled">Scheduled</SelectItem>
                      <SelectItem value="Missed">Missed</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Input type={type} value={(schedForm as any)[key]} onChange={e => setSchedForm((f: any) => ({ ...f, [key]: type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value }))} />
                )}
              </div>
            ))}
            <div>
              <Label className="text-xs font-medium">Status</Label>
              <Select value={schedForm.feeding_status} onValueChange={v => setSchedForm((f: any) => ({ ...f, feeding_status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Scheduled">Scheduled</SelectItem>
                  <SelectItem value="Missed">Missed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSchedDialogOpen(false)}>Cancel</Button>
            <Button onClick={saveSched}>Save Schedule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
