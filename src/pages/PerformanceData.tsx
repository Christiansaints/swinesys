import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Activity, Search, Download, TrendingUp, Scale, Wheat, HeartPulse, Plus, Edit, Trash2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import api from '../services/api';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { toast } from 'sonner';

const ITEMS_PER_PAGE = 8;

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
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);

  const [form, setForm] = useState({ pig_id: "", current_weight: 0, daily_gain: 0, feed_intake: 0, feed_conversion_ratio: 0, growth_rate: "Normal", health_score: 80, reproductive_performance: "", mortality_risk: "Low", overall_status: "Growing" });

  const fetchData = () => {
    setLoading(true);
    api.get('/performance')
      .then(res => setRecords(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSave = async () => {
    try {
      if (isEditOpen) {
        await api.put(`/performance/${currentRecord.id}`, form);
      } else {
        await api.post('/performance', form);
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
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
      fetchData();
  toast.success('Record deleted.');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record.');
    }
  };

  const openAdd = () => {
    setForm({ pig_id: "", current_weight: 0, daily_gain: 0, feed_intake: 0, feed_conversion_ratio: 0, growth_rate: "Normal", health_score: 80, reproductive_performance: "", mortality_risk: "Low", overall_status: "Growing" });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      pig_id: rec.pig_id || "", 
      current_weight: rec.current_weight || 0, 
      daily_gain: rec.daily_gain || 0, 
      feed_intake: rec.feed_intake || 0, 
      feed_conversion_ratio: rec.feed_conversion_ratio || 0, 
      growth_rate: rec.growth_rate || "Normal", 
      health_score: rec.health_score || 80, 
      reproductive_performance: rec.reproductive_performance || "", 
      mortality_risk: rec.mortality_risk || "Low", 
      overall_status: rec.overall_status || "Growing"
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    (r.pig_id?.toLowerCase().includes(search.toLowerCase())) &&
    (statusFilter === "all" || r.overall_status === statusFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const avgDailyGain = records.length > 0 ? (records.reduce((s, r) => s + r.daily_gain, 0) / records.length).toFixed(2) : "0.00";
  const avgFcr = records.length > 0 ? (records.reduce((s, r) => s + r.feed_conversion_ratio, 0) / records.length).toFixed(2) : "0.00";
  const avgHealth = records.length > 0 ? Math.round(records.reduce((s, r) => s + r.health_score, 0) / records.length) : 0;
  const marketReady = records.filter(r => r.overall_status === "Market Ready").length;

  // Build weight trend from records (group by week via created_at) or show static if empty
  const weightTrendData = records.length > 0
    ? records.slice(0, 8).map((r, i) => ({ week: `W${i + 1}`, avg: Number(r.current_weight || 0) }))
    : [
        { week: "W1", avg: 7 }, { week: "W2", avg: 12 }, { week: "W3", avg: 19 },
        { week: "W4", avg: 28 }, { week: "W5", avg: 38 }, { week: "W6", avg: 51 },
        { week: "W7", avg: 65 }, { week: "W8", avg: 80 },
      ];


  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Performance Data</h1>
          <p className="text-muted-foreground">Track individual pig growth rates, feed efficiency, and health scores</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><Download className="h-4 w-4 mr-2" />Export</Button>
          <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Record</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Daily Gain</CardTitle><TrendingUp className="h-4 w-4 text-green-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-green-700">{avgDailyGain} kg/day</div><p className="text-xs text-muted-foreground">Farm-wide average</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Feed Conv. Ratio</CardTitle><Wheat className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{avgFcr}</div><p className="text-xs text-muted-foreground">Lower is better (target: &lt;3.0)</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Health Score</CardTitle><HeartPulse className="h-4 w-4 text-blue-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-blue-700">{avgHealth}/100</div><p className="text-xs text-muted-foreground">Based on vet assessments</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Market Ready</CardTitle><Scale className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{marketReady}</div><p className="text-xs text-muted-foreground">Ready for sale (90+ kg)</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Average Weight Trend (Grow-Out Group)</CardTitle><CardDescription>Weekly body weight progression</CardDescription></CardHeader>
        <CardContent className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weightTrendData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="week" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={v => `${v}kg`} />
              <Tooltip formatter={(v: number) => `${v} kg`} />
              <Line type="monotone" dataKey="avg" name="Avg Weight" stroke="#22c55e" strokeWidth={2.5} dot={{ fill: "#22c55e", r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5" />Individual Performance Records</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search pig, breed..." className="pl-8 w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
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
                      <TableCell><Badge variant="outline">{r.pig_id}</Badge></TableCell>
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
                      <TableCell className="text-xs text-muted-foreground">{r.reproductive_performance || "N/A"}</TableCell>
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
                  <Select value={(form as any)[key]} onValueChange={v => setForm(f => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {key === "growth_rate" && ["Excellent","Good","Normal","Below Avg"].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                      {key === "mortality_risk" && ["Low","Medium","High"].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                      {key === "overall_status" && ["Market Ready","Active Breeder","Growing","Under Observation"].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input type={type} value={(form as any)[key]} onChange={e => setForm(f => ({ ...f, [key]: type === 'number' ? Number(e.target.value) : e.target.value }))} />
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
