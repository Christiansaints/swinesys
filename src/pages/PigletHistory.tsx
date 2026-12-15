import React, { useState, useEffect } from "react";
import BatchHealthHistory from '@/components/BatchHealthHistory';
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { History, Search, Plus, Edit, Trash2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import api, { submitFarmEntry } from '../services/api';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { staffPrimaryBtn, staffDialogFooter } from '@/lib/staffMobile';

const ITEMS_PER_PAGE = 10;

interface BatchSummary {
  batch_id: string;
  deaths: number;
  sales: number;
  transfers: number;
  lastEvent: string;
}

export default function PigletHistory() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'admin';

  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [eventTypeFilter, setEventTypeFilter] = useState("all");
  const [page, setPage] = useState(1);

  // Available Batch & Litter IDs for auto-selection dropdown
  const [batchOptions, setBatchOptions] = useState<string[]>([]);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<{
    batch_id: string;
    event_type: string;
    quantity: string | number;
    event_date: string;
    notes: string;
  }>({
    batch_id: "",
    event_type: "DEATH",
    quantity: "",
    event_date: "",
    notes: ""
  });

  const fetchData = () => {
    setLoading(true);
    api.get('/piglet-history')
      .then(res => setRecords(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  // Load available batch / litter IDs from Farrowing and Weaning records
  const loadBatchOptions = () => {
    Promise.all([
      api.get('/farrow').catch(() => ({ data: [] })),
      api.get('/weaning').catch(() => ({ data: [] })),
    ]).then(([farrowRes, weaningRes]) => {
      const set = new Set<string>();
      (farrowRes.data || []).forEach((r: any) => {
        if (r.litter_id) set.add(r.litter_id);
      });
      (weaningRes.data || []).forEach((r: any) => {
        if (r.batch_number) set.add(r.batch_number);
        if (r.litter_id) set.add(r.litter_id);
      });
      setBatchOptions(Array.from(set).filter(Boolean).sort());
    });
  };

  useEffect(() => {
    fetchData();
    loadBatchOptions();
  }, []);
  useFarmDataRefresh(() => { fetchData(); loadBatchOptions(); });

  const handleSave = async () => {
    if (!form.batch_id.trim()) {
      toast.error('Please select or enter a Batch / Litter ID.');
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        quantity: form.quantity === "" ? 0 : Number(form.quantity),
        event_date: form.event_date === "" ? new Date().toISOString() : form.event_date,
      };
      if (isEditOpen) {
        await api.put(`/piglet-history/${currentRecord.id}`, payload);
      } else {
        if (!await submitFarmEntry('/piglet-history', payload)) {
          setIsAddOpen(false);
          return;
        }
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
      toast.success(isEditOpen ? 'History record updated!' : 'History record added!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) {
      toast.error('Only Admins can delete history records.');
      return;
    }
    if (!confirm('Are you sure you want to delete this event log?')) return;
    try {
      await api.delete(`/piglet-history/${id}`);
      fetchData();
      toast.success('Record deleted.');
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record. Admin access required.');
    }
  };

  const openAdd = () => {
    const defaultBatch = batchOptions.length > 0 ? batchOptions[0] : "";
    setForm({
      batch_id: defaultBatch,
      event_type: "DEATH",
      quantity: "",
      event_date: new Date().toISOString().substring(0, 10),
      notes: ""
    });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      batch_id: rec.batch_id || "",
      event_type: rec.event_type || "DEATH",
      quantity: rec.quantity || "",
      event_date: rec.event_date ? new Date(rec.event_date).toISOString().substring(0, 10) : "",
      notes: rec.notes || ""
    });
    setIsEditOpen(true);
  };

  // Group events by batch_id into summary rows
  const summaryMap: Record<string, BatchSummary> = {};
  for (const r of records) {
    if (!summaryMap[r.batch_id]) {
      summaryMap[r.batch_id] = {
        batch_id: r.batch_id,
        deaths: 0,
        sales: 0,
        transfers: 0,
        lastEvent: r.event_date,
      };
    }
    const row = summaryMap[r.batch_id];
    if (r.event_type === 'DEATH') row.deaths += r.quantity;
    else if (r.event_type === 'SALE') row.sales += r.quantity;
    else if (r.event_type === 'TRANSFER') row.transfers += r.quantity;
    if (new Date(r.event_date) > new Date(row.lastEvent)) {
      row.lastEvent = r.event_date;
    }
  }

  const allBatches = Object.values(summaryMap).sort(
    (a, b) => new Date(b.lastEvent).getTime() - new Date(a.lastEvent).getTime()
  );

  const filteredBatches = allBatches.filter(b =>
    b.batch_id.toLowerCase().includes(search.toLowerCase())
  );

  const filteredLogs = records.filter(r =>
    (r.batch_id?.toLowerCase().includes(search.toLowerCase()) || r.notes?.toLowerCase().includes(search.toLowerCase())) &&
    (eventTypeFilter === "all" || r.event_type === eventTypeFilter)
  );

  const totalPagesBatches = Math.ceil(filteredBatches.length / ITEMS_PER_PAGE) || 1;
  const paginatedBatches = filteredBatches.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const totalPagesLogs = Math.ceil(filteredLogs.length / ITEMS_PER_PAGE) || 1;
  const paginatedLogs = filteredLogs.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const totalDeaths = allBatches.reduce((s, b) => s + b.deaths, 0);
  const totalSales = allBatches.reduce((s, b) => s + b.sales, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Piglet History Log</h1>
          <p className="text-muted-foreground">Summary & detailed fate of piglets (deaths, sales, transfers)</p>
        </div>
        <Button onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Log Event</Button>
      </div>

      {/* Summary stat cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Piglets Died</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-destructive">{totalDeaths}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Piglets Sold</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-700">{totalSales}</div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs View: Batch Summary vs Event Log */}
      <Tabs defaultValue="summary" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="summary">Per-Batch Summary</TabsTrigger>
          <TabsTrigger value="timeline">Detailed Event Logs ({records.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="summary">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <History className="h-5 w-5" /> Per-Batch Summary
                </CardTitle>
                <div className="relative w-full sm:w-52">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search batch / litter ID..."
                    className="pl-8 w-full"
                    value={search}
                    onChange={e => { setSearch(e.target.value); setPage(1); }}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Batch / Litter ID</TableHead>
                      <TableHead className="text-center">Died</TableHead>
                      <TableHead className="text-center">Sold</TableHead>
                      <TableHead className="text-center">Transferred</TableHead>
                      <TableHead>Last Updated</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow><TableCell colSpan={5} className="text-center py-8">Loading...</TableCell></TableRow>
                    ) : paginatedBatches.length === 0 ? (
                      <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No batch records found.</TableCell></TableRow>
                    ) : paginatedBatches.map(b => (
                      <TableRow key={b.batch_id}>
                        <TableCell className="font-semibold font-mono text-xs">{b.batch_id}</TableCell>
                        <TableCell className="text-center">
                          {b.deaths > 0
                            ? <Badge variant="destructive">{b.deaths}</Badge>
                            : <span className="text-muted-foreground">0</span>}
                        </TableCell>
                        <TableCell className="text-center">
                          {b.sales > 0
                            ? <Badge variant="default" className="bg-green-600">{b.sales}</Badge>
                            : <span className="text-muted-foreground">0</span>}
                        </TableCell>
                        <TableCell className="text-center">
                          {b.transfers > 0
                            ? <Badge variant="outline">{b.transfers}</Badge>
                            : <span className="text-muted-foreground">0</span>}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(b.lastEvent).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex items-center justify-between mt-4">
                <p className="text-sm text-muted-foreground">Showing {paginatedBatches.length} of {filteredBatches.length} batches</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={page >= totalPagesBatches} onClick={() => setPage(p => p + 1)}>Next</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="timeline">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <CardTitle className="flex items-center gap-2"><History className="h-5 w-5" />Event Timeline</CardTitle>
                <div className="flex flex-col sm:flex-row w-full sm:w-auto gap-2">
                  <div className="relative flex-1 sm:flex-initial w-full">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="Search batch ID or notes..." className="pl-8 w-full sm:w-52" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
                  </div>
                  <Select value={eventTypeFilter} onValueChange={v => { setEventTypeFilter(v); setPage(1); }}>
                    <SelectTrigger className="w-36"><SelectValue placeholder="Event Type" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Events</SelectItem>
                      <SelectItem value="DEATH">Deaths</SelectItem>
                      <SelectItem value="SALE">Sales</SelectItem>
                      <SelectItem value="TRANSFER">Transfers</SelectItem>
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
                      <TableHead>Date</TableHead>
                      <TableHead>Batch / Litter ID</TableHead>
                      <TableHead>Event Type</TableHead>
                      <TableHead>Quantity</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow><TableCell colSpan={6} className="text-center py-8">Loading...</TableCell></TableRow>
                    ) : paginatedLogs.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No history logs found.</TableCell></TableRow>
                    ) : paginatedLogs.map(r => (
                      <TableRow key={r.id}>
                        <TableCell>{new Date(r.event_date).toLocaleDateString()}</TableCell>
                        <TableCell className="font-semibold font-mono text-xs">{r.batch_id}</TableCell>
                        <TableCell>
                          <Badge variant={r.event_type === 'DEATH' ? 'destructive' : r.event_type === 'SALE' ? 'default' : 'outline'}>
                            {r.event_type}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-bold">{r.quantity}</TableCell>
                        <TableCell className="text-muted-foreground text-sm max-w-[250px] truncate">{r.notes || "-"}</TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" className="h-8 w-8 p-0">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEdit(r)}><Edit className="mr-2 h-4 w-4"/> Edit</DropdownMenuItem>
                              {isAdmin && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => handleDelete(r.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4"/> Delete</DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex items-center justify-between mt-4">
                <p className="text-sm text-muted-foreground">Showing {paginatedLogs.length} of {filteredLogs.length} records</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={page >= totalPagesLogs} onClick={() => setPage(p => p + 1)}>Next</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <BatchHealthHistory timeline />

      {/* Log Event Dialog */}
      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => {
        if (!open) { setIsAddOpen(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="w-full sm:max-w-[450px]">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Event Log' : 'Log Piglet Event'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-1 gap-4 py-4">
            <div className="space-y-2">
              <Label>Batch / Litter ID</Label>
              {batchOptions.length > 0 ? (
                <Select value={form.batch_id} onValueChange={v => setForm(f => ({ ...f, batch_id: v }))}>
                  <SelectTrigger className="min-h-11">
                    <SelectValue placeholder="Select existing batch or litter ID" />
                  </SelectTrigger>
                  <SelectContent>
                    {batchOptions.map(bId => (
                      <SelectItem key={bId} value={bId}>{bId}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  placeholder="e.g. L-2026-001 or BATCH-001"
                  value={form.batch_id}
                  onChange={e => setForm(f => ({ ...f, batch_id: e.target.value }))}
                />
              )}
            </div>

            <div className="space-y-2">
              <Label>Event Type</Label>
              <Select value={form.event_type} onValueChange={v => setForm(f => ({ ...f, event_type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="DEATH">Death (Died)</SelectItem>
                  <SelectItem value="SALE">Sale (Sold)</SelectItem>
                  <SelectItem value="TRANSFER">Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Quantity of Piglets</Label>
              <Input
                type="number"
                placeholder="0"
                value={form.quantity}
                onChange={e => setForm(f => ({ ...f, quantity: e.target.value === "" ? "" : Number(e.target.value) }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Event Date</Label>
              <Input
                type="date"
                value={form.event_date}
                onChange={e => setForm(f => ({ ...f, event_date: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Notes / Reason</Label>
              <Input
                placeholder="Optional notes..."
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter className={staffDialogFooter}>
            <Button variant="outline" className={staffPrimaryBtn} onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }}>Cancel</Button>
            <Button className={staffPrimaryBtn} onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Event'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
