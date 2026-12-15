import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Baby, Search, Plus, Download, Scale, Users, TrendingDown, Wheat, Edit, Trash2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import api, { submitFarmEntry } from '../services/api';
import { toast } from 'sonner';
import { staffPrimaryBtn, staffDialogFooter } from '@/lib/staffMobile';
import { useBreedingConfig } from '@/hooks/useBreedingConfig';
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import { addBreedingDays } from '@/lib/breedingConfig';

const formatDate = (dateStr: string) => {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  const day = d.getDate().toString().padStart(2, "0");
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const formatAge = (days: number) => {
  if (days <= 0) return "0 yrs, 0 Month(s), 0 Day(s)";
  const years = Math.floor(days / 365);
  const remainingDaysAfterYears = days % 365;
  const months = Math.floor(remainingDaysAfterYears / 30);
  const remainingDays = remainingDaysAfterYears % 30;
  return `${years} yrs, ${months} Month(s), ${remainingDays} Day(s)`;
};

const ITEMS_PER_PAGE = 8;

export default function WeaningRecords() {
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get("q") ?? "");
  const [penFilter, setPenFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  // Breeding cycle standards — synced from backend Breeding Dates config
  const breedingConfig = useBreedingConfig();
  const maturityDays = breedingConfig.maturity;

  const [farrowRecords, setFarrowRecords] = useState<any[]>([]);

  const fetchFarrowOptions = () => {
    void api.get('/farrow')
      .then(res => setFarrowRecords(res.data))
      .catch(console.error);
  };
  useEffect(fetchFarrowOptions, []);

  const [form, setForm] = useState({
    farrow_id: "",
    sow_id: "",
    batch_number: "",
    date_born: "",
    litter_id: "",
    boar_id: "",
    weaning_date: "",
    piglets_weaned: "" as number | string,
    average_weight: "" as number | string,
    mortality: "" as number | string,
    total_left: "" as number | string,
    maturity_due_date: "",
    current_age: "" as number | string,
    feed_consumption: "" as number | string,
    transfer_pen: "",
    remarks: ""
  });

  // Synchronize Maturity Due Date and Current Age when date_born, weaning_date, or maturityDays changes
  useEffect(() => {
    const dborn = new Date(form.date_born);
    if (Number.isFinite(dborn.getTime())) {
      
      // Maturity Due Date: birth date + maturity days
      const matDate = addBreedingDays(dborn, maturityDays, 150);

      // Current Age: today/weaning date - date_born in days
      const refDate = form.weaning_date ? new Date(form.weaning_date) : new Date();
      const diffTime = refDate.getTime() - dborn.getTime();
      const diffDays = Number.isFinite(diffTime) ? Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24))) : 0;

      setForm(prev => ({
        ...prev,
        maturity_due_date: matDate.toISOString().substring(0, 10),
        current_age: diffDays
      }));
    }
  }, [form.date_born, form.weaning_date, maturityDays]);

  // Synchronize Total Left when piglets_weaned or mortality changes
  useEffect(() => {
    const weaned = Number(form.piglets_weaned) || 0;
    const mort = Number(form.mortality) || 0;
    setForm(prev => ({
      ...prev,
      total_left: Math.max(0, weaned - mort)
    }));
  }, [form.piglets_weaned, form.mortality]);

  const fetchData = () => {
    setLoading(true);
    api.get('/weaning')
      .then(res => setRecords(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);
  useFarmDataRefresh(() => { fetchData(); fetchFarrowOptions(); });

  const handleSave = async () => {
    if (saving) return;
    if (!isEditOpen && !form.farrow_id) {
      toast.error('Select the farrowing record for this batch.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        farrow_id: form.farrow_id || undefined,
        piglets_weaned: form.piglets_weaned === "" ? 0 : Number(form.piglets_weaned),
        average_weight: form.average_weight === "" ? 0 : Number(form.average_weight),
        mortality: form.mortality === "" ? 0 : Number(form.mortality),
        total_left: form.total_left === "" ? 0 : Number(form.total_left),
        current_age: form.current_age === "" ? 0 : Number(form.current_age),
        feed_consumption: form.feed_consumption === "" ? null : Number(form.feed_consumption),
        weaning_date: form.weaning_date === "" ? new Date().toISOString() : form.weaning_date,
        date_born: form.date_born === "" ? null : form.date_born,
        maturity_due_date: form.maturity_due_date === "" ? null : form.maturity_due_date,
      };
      if (isEditOpen) {
        await api.put(`/weaning/${currentRecord.id}`, payload);
      } else {
        if (!await submitFarmEntry('/weaning', payload)) {
          setIsAddOpen(false);
          return;
        }
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
      toast.success(isEditOpen ? 'Record updated!' : 'Record added!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this record?')) return;
    try {
      await api.delete(`/weaning/${id}`);
      fetchData();
      toast.success('Record deleted.');
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record.');
    }
  };

  const openAdd = () => {
    setForm({
      farrow_id: "",
      sow_id: "",
      batch_number: "",
      date_born: "",
      litter_id: "",
      boar_id: "",
      weaning_date: "",
      piglets_weaned: "",
      average_weight: "",
      mortality: "",
      total_left: "",
      maturity_due_date: "",
      current_age: "",
      feed_consumption: "",
      transfer_pen: "PEN-W1",
      remarks: ""
    });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      farrow_id: rec.farrow_id || "",
      sow_id: rec.sow_id || "",
      batch_number: rec.batch_number || "",
      date_born: rec.date_born ? rec.date_born.substring(0, 10) : "",
      litter_id: rec.litter_id || "",
      boar_id: rec.boar_id || "",
      weaning_date: rec.weaning_date ? rec.weaning_date.substring(0, 10) : "",
      piglets_weaned: rec.piglets_weaned || 0,
      average_weight: rec.average_weight || 0,
      mortality: rec.mortality || 0,
      total_left: rec.total_left || 0,
      maturity_due_date: rec.maturity_due_date ? rec.maturity_due_date.substring(0, 10) : "",
      current_age: rec.current_age || 0,
      feed_consumption: rec.feed_consumption ?? "",
      transfer_pen: rec.transfer_pen || "",
      remarks: rec.remarks || ""
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    (r.sow_id?.toLowerCase().includes(search.toLowerCase()) || r.batch_number?.toLowerCase().includes(search.toLowerCase()) || r.litter_id?.toLowerCase().includes(search.toLowerCase())) &&
    (penFilter === "all" || r.transfer_pen === penFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const completed = records.filter(record => !record.is_draft);
  const totalWeaned = completed.reduce((s, r) => s + r.piglets_weaned, 0);
  const farrowLosses = new Map(records.filter(r => r.farrow_id).map(r => [r.farrow_id, Number(r.farrow_mortality) || 0]));
  const totalFarrowMortality = [...farrowLosses.values()].reduce((sum, value) => sum + value, 0);
  const totalMortality = completed.reduce((s, r) => s + r.mortality, totalFarrowMortality);
  const completedFarrowIds = new Set(completed.map(r => r.farrow_id));
  const completedFarrowDeaths = [...farrowLosses].reduce((sum, [id, losses]) => sum + (completedFarrowIds.has(id) ? losses : 0), 0);
  const completedLosses = completed.reduce((s, r) => s + r.mortality, completedFarrowDeaths);
  const mortalityBase = totalWeaned + completedFarrowDeaths;
  const avgWeight = completed.length > 0 ? (completed.reduce((s, r) => s + r.average_weight, 0) / completed.length).toFixed(1) : "0.0";
  const totalFeed = completed.reduce((s, r) => s + (r.feed_consumption || 0), 0).toFixed(1);
  const farrowMortality = farrowRecords.find(record => record.id === form.farrow_id)?.mortality
    ?? (isEditOpen ? currentRecord?.farrow_mortality : 0) ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Weaning Records</h1>
          <p className="text-muted-foreground">Track piglet weaning batches and post-weaning performance</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><Download className="h-4 w-4 mr-2" />Export</Button>
          <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Record</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Weaned</CardTitle><Users className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{totalWeaned}</div><p className="text-xs text-muted-foreground">Across {completed.length} completed records</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Weaning Weight</CardTitle><Scale className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{avgWeight} kg</div><p className="text-xs text-muted-foreground">Target: 7.0+ kg</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Recorded Mortality</CardTitle><TrendingDown className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{totalMortality}</div><p className="text-xs text-muted-foreground">{mortalityBase > 0 ? (completedLosses * 100 / mortalityBase).toFixed(1) + '% in completed records' : 'Rate unavailable'}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Feed Consumed</CardTitle><Wheat className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{totalFeed} kg</div><p className="text-xs text-muted-foreground">Across all weaning batches</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Baby className="h-5 w-5" />Weaning Batches</CardTitle>
            <div className="flex flex-col sm:flex-row w-full sm:w-auto gap-2">
              <div className="relative flex-1 sm:flex-initial w-full"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search sow, batch or litter..." className="pl-8 w-full sm:w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
              <Select value={penFilter} onValueChange={v => { setPenFilter(v); setPage(1); }}>
                <SelectTrigger className="w-36"><SelectValue placeholder="Transfer Pen" /></SelectTrigger>
                <SelectContent><SelectItem value="all">All Pens</SelectItem><SelectItem value="PEN-W1">PEN-W1</SelectItem><SelectItem value="PEN-W2">PEN-W2</SelectItem><SelectItem value="PEN-W3">PEN-W3</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date Born</TableHead>
                <TableHead>Date Weaned</TableHead>
                <TableHead>Litter ID</TableHead>
                <TableHead>Boar ID</TableHead>
                <TableHead>Sow ID</TableHead>
                <TableHead>No. Weaned</TableHead>
                <TableHead>Avg Weight</TableHead>
                <TableHead>Mortality</TableHead>
                <TableHead>Total Left</TableHead>
                <TableHead>Maturity Due Date</TableHead>
                <TableHead>Current Age</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={12} className="text-center py-8">Loading...</TableCell></TableRow>
              ) : paginated.length === 0 ? (
                <TableRow><TableCell colSpan={12} className="text-center text-muted-foreground py-8">No records found.</TableCell></TableRow>
              ) : paginated.map(r => (
                <TableRow key={r.id}>
                  <TableCell>{r.date_born ? formatDate(r.date_born) : "-"}</TableCell>
                  <TableCell>{r.weaning_date ? formatDate(r.weaning_date) : "-"}</TableCell>
                  <TableCell className="font-semibold text-xs font-mono">{r.litter_id || "-"}</TableCell>
                  <TableCell className="font-mono text-xs">{r.boar_id || "-"}</TableCell>
                  <TableCell><Badge variant="outline">{r.sow?.pig_id ?? r.sow_id}</Badge></TableCell>
                  <TableCell><span className="font-semibold text-green-700">{r.piglets_weaned}</span></TableCell>
                  <TableCell>{r.average_weight} kg</TableCell>
                  <TableCell>
                    {r.mortality + (r.farrow_mortality ?? 0) > 0 ? (
                      <Badge variant="destructive">{r.mortality + (r.farrow_mortality ?? 0)}</Badge>
                    ) : (
                      <span>0</span>
                    )}
                    {r.farrow_mortality > 0 && (
                      <span className="block text-xs text-muted-foreground">{r.farrow_mortality} from farrowing</span>
                    )}
                  </TableCell>
                  <TableCell className="font-bold text-green-700">{r.total_left}</TableCell>
                  <TableCell>{r.maturity_due_date ? formatDate(r.maturity_due_date) : "-"}</TableCell>
                  <TableCell>{formatAge(r.current_age)}</TableCell>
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
              ))}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-muted-foreground">Showing {paginated.length} of {filtered.length} records</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => {
        if (!open) { setIsAddOpen(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="w-full sm:max-w-[620px]">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Weaning Record' : 'Add Weaning Record'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
            <div className="space-y-2">
  <Label className="text-xs font-medium">Farrowing Record</Label>
  {isEditOpen && !form.farrow_id ? (
    <Input value={currentRecord?.sow?.pig_id ?? form.sow_id} readOnly />
  ) : (
  <Select
    value={form.farrow_id}
    disabled={isEditOpen}
onValueChange={val => {
  const farrowRec = farrowRecords.find(fr => fr.id === val);
  if (!farrowRec) return;
  const linked = records.find(record => record.farrow_id === val);
  if (linked) {
    setIsAddOpen(false);
    openEdit(linked);
    return;
  }
  const remaining = Math.max(0, Math.min(farrowRec.born_alive, farrowRec.total_born - farrowRec.mortality));
  setForm(f => ({
    ...f,
    farrow_id: farrowRec.id,
    sow_id: farrowRec.sow_id,
    boar_id: farrowRec.boar_id ?? '',
    litter_id: farrowRec.litter_id ?? '',
    batch_number: `BATCH-${farrowRec.litter_id || farrowRec.id.slice(0, 8)}`,
    date_born: farrowRec.farrow_date?.slice(0, 10) ?? '',
    weaning_date: farrowRec.weaning_due_date?.slice(0, 10) ?? '',
    piglets_weaned: remaining,
    mortality: 0,
    total_left: remaining,
  }));
}}
  >
    <SelectTrigger className="min-h-11">
      <SelectValue placeholder="Select a farrowing record" />
    </SelectTrigger>
    <SelectContent>
      {farrowRecords
        .filter(r => r.total_born > 0 || r.id === form.farrow_id)
        .map(r => (
          <SelectItem key={r.id} value={r.id}>
            {r.sow?.pig_id ?? r.sow_id} · {r.litter_id || formatDate(r.farrow_date)}
          </SelectItem>
        ))}
    </SelectContent>
  </Select>
  )}
</div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Batch Number</Label>
              <Input placeholder="BATCH-XXX" value={form.batch_number} readOnly={Boolean(currentRecord?.batch_number && isEditOpen)}
                onChange={e => setForm(f => ({ ...f, batch_number: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Litter ID</Label>
              <Input placeholder="L-XXX" value={form.litter_id} readOnly={Boolean(form.farrow_id)} onChange={e => setForm(f => ({ ...f, litter_id: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Boar ID</Label>
              <Input placeholder="BOAR-XXX" value={form.boar_id} readOnly={Boolean(form.farrow_id)} onChange={e => setForm(f => ({ ...f, boar_id: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Date Born</Label>
              <Input type="date" value={form.date_born} readOnly={Boolean(form.farrow_id)} onChange={e => setForm(f => ({ ...f, date_born: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Date Weaned</Label>
              <Input type="date" value={form.weaning_date} onChange={e => setForm(f => ({ ...f, weaning_date: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Piglets Weaned (No. Weaned)</Label>
              <Input type="number" placeholder="0" value={form.piglets_weaned} onChange={e => setForm(f => ({ ...f, piglets_weaned: e.target.value === "" ? "" : Number(e.target.value) }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Avg Weight (kg)</Label>
              <Input type="number" placeholder="0.0" value={form.average_weight} onChange={e => setForm(f => ({ ...f, average_weight: e.target.value === "" ? "" : Number(e.target.value) }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">{form.farrow_id ? "Additional Mortality" : "Mortality"}</Label>
              <Input type="number" placeholder="0" value={form.mortality} onChange={e => setForm(f => ({ ...f, mortality: e.target.value === "" ? "" : Number(e.target.value) }))} />
              {form.farrow_id && (
                <p className="text-xs text-muted-foreground">Farrowing mortality: {farrowMortality}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Total Left</Label>
              <Input type="number" value={form.total_left} readOnly className="bg-muted text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Maturity Due Date</Label>
              <Input type="date" value={form.maturity_due_date} onChange={e => setForm(f => ({ ...f, maturity_due_date: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Current Age (days)</Label>
              <Input type="number" value={form.current_age} readOnly className="bg-muted text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Feed Consumed (kg)</Label>
              <Input type="number" placeholder="0.0" value={form.feed_consumption} onChange={e => setForm(f => ({ ...f, feed_consumption: e.target.value === "" ? "" : Number(e.target.value) }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium">Transfer Pen</Label>
              <Input placeholder="PEN-W1" value={form.transfer_pen} onChange={e => setForm(f => ({ ...f, transfer_pen: e.target.value }))} />
            </div>
            <div className="col-span-full space-y-2">
              <Label className="text-xs font-medium">Remarks</Label>
              <Input placeholder="Remarks" value={form.remarks} onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))} />
            </div>
          </div>
          <DialogFooter className={staffDialogFooter}>
            <Button variant="outline" className={staffPrimaryBtn} onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }}>Cancel</Button>
            <Button className={staffPrimaryBtn} onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Record'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
