import React, { useState, useEffect } from "react";
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import { useBreedingStockList } from '@/hooks/useBreedingStockList';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"; // kept for status filter
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Stethoscope, Search, Plus, Download, Edit, Trash2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import api, { offlineEntriesEvent, submitFarmEntry, submitTreatmentChange } from '../services/api';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import BatchHealthHistory from '@/components/BatchHealthHistory';
import { methodLabel, riskLabel, type Assessment } from '@/lib/healthAssessment';
import { listOfflineEntries } from '@/lib/offlineEntries';
import { useSearchParams } from 'react-router-dom';

import { staffPrimaryBtn, staffFormGrid, staffDialogFooter } from '@/lib/staffMobile';
import { cn } from '@/lib/utils';
import { StatCards } from '@/components/StatCards';
import BatchHealthPredictions from '@/components/BatchHealthPredictions';
import { pigDisplayLabel } from '@/lib/recordDisplay';

const ITEMS_PER_PAGE = 8;

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    "Recovered": "default",
  "Recovering": "secondary",
  "Under Treatment": "outline",
  "In Treatment": "outline",
  "Critical": "destructive",
  "Deceased": "destructive",
  "Healthy": "default"
};

const defaultHealthForm = {
  administered_to: "",
  medication: "",
  purpose: "",
  treatment_date: "",
  comments: "",
  batch_number: "",
  assessment_id: "",
  illness: "",
  symptoms: "",
  diagnosis: "",
  dosage: "",
  veterinarian: "",
  recovery_status: "",
  notes: "",
};

function buildHealthPayload(form: typeof defaultHealthForm) {
  return {
    administered_to: form.administered_to || null,
    medication: form.medication || null,
    purpose: form.purpose || null,
    treatment_date: form.treatment_date || new Date().toISOString().slice(0, 10),
    comments: form.comments || null,
    batch_number: form.batch_number || null,
    assessment_id: form.assessment_id || null,
    illness: form.illness || null,
    symptoms: form.symptoms || null,
    diagnosis: form.diagnosis || null,
    dosage: form.dosage || null,
    veterinarian: form.veterinarian || null,
    recovery_status: form.recovery_status || null,
    notes: form.notes || null,
  };
}

function assessmentLabel(value: Assessment) {
  return [riskLabel(value.risk), methodLabel(value.source), new Date(value.recorded_at).toLocaleString()].join(' · ');
}

function exportTreatments(records: any[]) {
  const rows = [['Date', 'Recipient', 'Batch', 'Medication', 'Dosage', 'Purpose', 'Illness', 'Symptoms', 'Diagnosis', 'Veterinarian', 'Recovery', 'Notes', 'Comments', 'Risk', 'Method', 'Assessment date'],
    ...records.map(r => [r.treatment_date, r.administered_to || pigDisplayLabel(r), r.batch_number, r.medication,
      r.dosage, r.purpose, r.illness, r.symptoms, r.diagnosis, r.veterinarian, r.recovery_status, r.notes, r.comments,
      r.assessment ? riskLabel(r.assessment.risk) : '', r.assessment ? methodLabel(r.assessment.source) : '', r.assessment?.recorded_at])];
  const csv = rows.map(row => row.map(value => {
    const cell = String(value ?? '');
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'swinesys-health-records.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function HealthMedication() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const canDelete = user?.role?.toUpperCase() === 'ADMIN';
  const { pigs } = useBreedingStockList();
  const [search, setSearch] = useState(() => params.get('q') ?? '');
const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);
  const [viewRecord, setViewRecord] = useState<any | null>(null);

  const [form, setForm] = useState({ ...defaultHealthForm });
  const [batches, setBatches] = useState<string[]>([]);
  const [queuedBatches, setQueuedBatches] = useState<Array<{ number: string; id: string }>>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [saving, setSaving] = useState(false);
  const dialogOpen = isAddOpen || isEditOpen;

  useEffect(() => {
    if (!dialogOpen || !user?.id || !('indexedDB' in window)) return;
    const ownerId = user.id;
    let active = true;
    const refresh = () => {
      void listOfflineEntries(ownerId).then(entries => {
        if (active) setQueuedBatches(entries.flatMap(entry => {
          const { batch_number } = entry.data as { batch_number?: string };
          return entry.path === '/weaning' && !entry.review && batch_number?.trim()
            ? [{ id: entry.id, number: batch_number }] : [];
        }));
      }).catch(() => {});
    };
    refresh();
    window.addEventListener(offlineEntriesEvent, refresh);
    return () => { active = false; window.removeEventListener(offlineEntriesEvent, refresh); };
  }, [dialogOpen, user?.id]);

  useEffect(() => {
    const controller = new AbortController();
    void api.get<string[]>('/health/batches', { signal: controller.signal })
      .then(({ data }) => setBatches(data)).catch(() => {});
    return () => controller.abort();
  }, [dialogOpen]);

  useEffect(() => {
    setAssessments([]);
    if (!dialogOpen || !form.batch_number || !batches.includes(form.batch_number)) return;
    const controller = new AbortController();
    void api.get<{ rows: Assessment[] }>('/health/batch-predictions/history', {
      params: { batch: form.batch_number }, signal: controller.signal,
    }).then(({ data }) => setAssessments(data.rows.filter(row => row.risk).reverse())).catch(() => {});
    return () => controller.abort();
  }, [dialogOpen, form.batch_number, batches]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/health');
      setRecords(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);
  useFarmDataRefresh(fetchData);

  const handleSave = async () => {
    if (saving) return;
    if (!form.administered_to && !form.batch_number) {
      toast.error('Please enter who/what this was administered to.');
      return;
    }
    if (!form.treatment_date) {
      toast.error('Please set a treatment date.');
      return;
    }
    const payload = buildHealthPayload(form);
    setSaving(true);
    try {
      if (isEditOpen) {
        const saved = await submitTreatmentChange('PUT', currentRecord.id, currentRecord.revision, payload);
        if (!saved) { setIsEditOpen(false); return; }
      } else {
        const parent = batches.includes(form.batch_number) ? undefined
          : queuedBatches.find(batch => batch.number === form.batch_number);
        if (!await submitFarmEntry('/health', payload, parent?.id)) {
          setIsAddOpen(false);
          return;
        }
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      setPage(1);
      setSearch("");
      await fetchData();
      toast.success(isEditOpen ? 'Record updated!' : 'Record added!');
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.error || err.message || 'Failed to save health record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record: { id: string; revision: number }) => {
    if (!canDelete) return;
    if (!confirm('Are you sure you want to delete this record?')) return;
    try {
      if (!await submitTreatmentChange('DELETE', record.id, record.revision)) return;
      fetchData();
  toast.success('Record deleted.');
    
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Failed to delete record.');
    }
  };

  const openAdd = () => {
    setForm({
      ...defaultHealthForm,
      treatment_date: new Date().toISOString().slice(0, 10),
    });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      administered_to: rec.administered_to || rec.pig?.pig_id || "",
      medication: rec.medication || "",
      purpose: rec.purpose || "",
      treatment_date: rec.treatment_date ? rec.treatment_date.substring(0, 10) : "",
      comments: rec.comments || "",
      batch_number: rec.batch_number || "",
      assessment_id: rec.assessment_id || "",
      illness: rec.illness || "",
      symptoms: rec.symptoms || "",
      diagnosis: rec.diagnosis || "",
      dosage: rec.dosage || "",
      veterinarian: rec.veterinarian || "",
      recovery_status: rec.recovery_status || "",
      notes: rec.notes || "",
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter((r) => {
    const selectedRecord = params.get('record');
    const administeredTo = (r.administered_to || r.pig?.pig_id || "").toLowerCase();
    const q = search.toLowerCase();
    const matchSearch = administeredTo.includes(q) || r.medication?.toLowerCase().includes(q) || r.purpose?.toLowerCase().includes(q);
    const matchStatus = statusFilter === "all" || r.recovery_status === statusFilter;
    return (!selectedRecord || r.id === selectedRecord) && matchSearch && matchStatus;
  });
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const healthy = records.filter(r => ["Healthy","Recovered"].includes(r.recovery_status)).length;
  const inTreatment = records.filter(r => r.recovery_status === "In Treatment").length;
  const recovering = records.filter(r => r.recovery_status === "Recovering").length;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const vaccinated = records.filter((r) => {
    if (!r.medication?.toLowerCase().includes("vaccin")) return false;
    if (!r.treatment_date) return false;
    const d = new Date(r.treatment_date);
    return d >= monthStart && d <= now;
  }).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Health & Medication</h1>
          <p className="text-muted-foreground">Monitor pig health records, treatments, and vaccination schedules</p>
        </div>
        <div className="flex w-full sm:w-auto gap-2">
          <Button variant="outline" size="sm" disabled={!filtered.length} onClick={() => exportTreatments(filtered)} className="flex-1 sm:flex-initial"><Download className="h-4 w-4 mr-2" />Export</Button>
          <Button onClick={openAdd} className={cn(staffPrimaryBtn, "flex-1 sm:flex-initial")}><Plus className="h-4 w-4 mr-2" />Add Record</Button>
        </div>
      </div>

      <BatchHealthPredictions />
      <BatchHealthHistory />

      <StatCards
        items={[
          {
            label: "Healthy / Recovered",
            value: healthy,
            valueClassName: "text-green-700",
            hint: "No active concerns",
          },
          {
            label: "In Treatment",
            value: inTreatment,
            valueClassName: "text-red-600",
            hint: "Requires monitoring",
          },
          {
            label: "Recovering",
            value: recovering,
            valueClassName: "text-amber-600",
            hint: "Under observation",
          },
          {
            label: "Vaccinated (Month)",
            value: vaccinated,
            hint: "Vaccination logged this month",
          },
        ]}
      />

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Stethoscope className="h-5 w-5" />Health Records</CardTitle>
            <div className="flex flex-col sm:flex-row w-full sm:w-auto gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search pig, illness..." className="pl-8 w-full sm:w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
              </div>
              <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                <SelectTrigger className="w-full sm:w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="Healthy">Healthy</SelectItem>
                  <SelectItem value="Recovered">Recovered</SelectItem>
                  <SelectItem value="Recovering">Recovering</SelectItem>
                  <SelectItem value="In Treatment">In Treatment</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead><TableHead>Medication</TableHead><TableHead>Purpose</TableHead><TableHead>Administered To</TableHead><TableHead>Comments</TableHead><TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">Loading...</TableCell>
                </TableRow>
              ) : paginated.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No records found.</TableCell>
                </TableRow>
              ) : (
                paginated.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{new Date(r.treatment_date).toLocaleDateString()}</TableCell>
                    <TableCell className="text-sm">{r.medication}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.purpose}</TableCell>
                    <TableCell className="text-sm font-medium">{r.administered_to || pigDisplayLabel(r)}
                      {r.batch_number && <span className="block text-xs text-muted-foreground">{r.batch_number}</span>}
                      {r.assessment && <span className="block text-xs text-muted-foreground">{assessmentLabel(r.assessment)}</span>}
                    </TableCell>
                    <TableCell className="text-sm">{r.comments}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setViewRecord(r)}><Stethoscope className="mr-2 h-4 w-4"/> View</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openEdit(r)}><Edit className="mr-2 h-4 w-4"/> Edit</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {canDelete && <DropdownMenuItem onClick={() => handleDelete(r)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4"/> Delete</DropdownMenuItem>}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          </div>

          {/* Mobile card view */}
          <div className="flex flex-col gap-3 md:hidden">
            {loading ? (
              <p className="text-center text-muted-foreground py-8">Loading...</p>
            ) : paginated.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No records found.</p>
            ) : (
              paginated.map((r) => (
                <div key={r.id} className="border rounded-lg p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{new Date(r.treatment_date).toLocaleDateString()}</p>
                    <span className="text-sm font-medium">{r.administered_to || pigDisplayLabel(r)}</span>
                  </div>
                  {r.medication && <p className="text-sm"><span className="font-medium">Medication:</span> {r.medication}</p>}
                  {r.purpose && <p className="text-sm"><span className="font-medium">Purpose:</span> {r.purpose}</p>}
                  {r.comments && <p className="text-sm text-muted-foreground">{r.comments}</p>}
                  {r.assessment && <p className="text-sm text-muted-foreground">{assessmentLabel(r.assessment)}</p>}
                  <div className="flex gap-2 mt-1">
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => setViewRecord(r)}><Stethoscope className="h-3 w-3 mr-1"/>View</Button>
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => openEdit(r)}><Edit className="h-3 w-3 mr-1"/>Edit</Button>
                    {canDelete && <Button size="sm" variant="outline" className="flex-1 text-destructive" onClick={() => handleDelete(r)}><Trash2 className="h-3 w-3 mr-1"/>Delete</Button>}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mt-4">
            <p className="text-sm text-muted-foreground">Showing {paginated.length} of {filtered.length} records</p>
            <div className="flex gap-2">
              <Button variant="outline" className="min-h-11 flex-1 sm:flex-initial" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <Button variant="outline" className="min-h-11 flex-1 sm:flex-initial" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        </CardContent>
      </Card>
      <BatchHealthHistory timeline />

      <Dialog open={!!viewRecord} onOpenChange={() => setViewRecord(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Health Record — {viewRecord?.id?.substring(0,8)}</DialogTitle></DialogHeader>
          {viewRecord && (
            <div className="grid grid-cols-1 gap-3 text-sm py-2 sm:grid-cols-2">
              {([
        ["Date", new Date(viewRecord.treatment_date).toLocaleDateString()],
        ["Medication", viewRecord.medication],
        ["Purpose", viewRecord.purpose],
        ["Administered To", viewRecord.administered_to || pigDisplayLabel(viewRecord)],
        ["Comments", viewRecord.comments],
        ["Batch", viewRecord.batch_number],
        ["Assessment", viewRecord.assessment ? assessmentLabel(viewRecord.assessment) : ""],
        ["Illness", viewRecord.illness], ["Symptoms", viewRecord.symptoms], ["Diagnosis", viewRecord.diagnosis],
        ["Dosage", viewRecord.dosage], ["Veterinarian", viewRecord.veterinarian],
        ["Recovery", viewRecord.recovery_status], ["Notes", viewRecord.notes],
      ] as [string, string][]).map(([label, value]) => (
                <div key={label} className={["Symptoms","Diagnosis","Notes", "Comments", "Administered To"].includes(label) ? "sm:col-span-2" : ""}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-medium">{value}</p>
                </div>
              ))}
            </div>
          )}
          <DialogFooter><Button className={staffPrimaryBtn} onClick={() => setViewRecord(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => {
        if (!open) { setIsAddOpen(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Health Record' : 'Add Health Record'}</DialogTitle></DialogHeader>
          <div className={cn(staffFormGrid, "py-2")}>
            {(
              [
  ["administered_to", "Administered To", "text"],
  ["medication", "Medication", "text"],
  ["purpose", "Purpose", "text"],
  ["treatment_date", "Date", "date"],
  ["comments", "Comments", "text"],
  ["illness", "Illness", "text"], ["symptoms", "Symptoms", "text"], ["diagnosis", "Diagnosis", "text"],
  ["dosage", "Dosage", "text"], ["veterinarian", "Veterinarian", "text"],
  ["recovery_status", "Recovery Status", "text"], ["notes", "Observation Notes", "text"]
] as [string, string, string][]
            ).map(([key, label, type]) => (
              <div key={key} className="space-y-1">
                <Label className="text-xs font-medium">{label}</Label>
                <Input
                  type={type}
                  className="min-h-11"
                  list={key === "administered_to" ? "treatment-pigs" : undefined}
                  placeholder={key === "administered_to" ? "Select a pig ID or enter a group" : ""}
                  value={(form as Record<string, string>)[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                />
              </div>
            ))}
            <label className="grid gap-1 text-sm">Batch
              <select className="rounded-md border bg-background min-h-11 px-2" value={form.batch_number}
                onChange={e => setForm(f => ({ ...f, batch_number: e.target.value, assessment_id: '' }))}>
                <option value="">No batch</option>
                {[...new Set([...batches, ...(form.batch_number ? [form.batch_number] : [])])].map(batch => <option key={batch}>{batch}</option>)}
                {!isEditOpen && queuedBatches.filter(batch => !batches.includes(batch.number) && batch.number !== form.batch_number)
                  .map(batch => <option value={batch.number} key={batch.id}>{batch.number} (pending weaning)</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Recorded assessment
              <select className="rounded-md border bg-background min-h-11 px-2" disabled={!form.batch_number}
                value={form.assessment_id} onChange={e => setForm(f => ({ ...f, assessment_id: e.target.value }))}>
                <option value="">No assessment</option>
                {isEditOpen && currentRecord?.assessment?.id === form.assessment_id &&
                  !assessments.some(row => row.id === form.assessment_id) &&
                  <option value={form.assessment_id}>{assessmentLabel(currentRecord.assessment)}</option>}
                {assessments.map(row => <option key={row.id} value={row.id}>{assessmentLabel(row)}</option>)}
              </select>
            </label>
            <datalist id="treatment-pigs">
              {pigs.map(pig => <option key={pig.id} value={pig.pig_id} />)}
            </datalist>
          </div>
          <DialogFooter className={staffDialogFooter}>
            <Button variant="outline" className={staffPrimaryBtn} onClick={() => {setIsAddOpen(false); setIsEditOpen(false);}}>Cancel</Button>
            <Button className={staffPrimaryBtn} onClick={handleSave} disabled={saving}>Save Record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
