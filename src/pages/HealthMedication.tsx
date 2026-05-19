import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Stethoscope, Search, Plus, Download, ShieldCheck, AlertTriangle, HeartPulse, Syringe, Edit, Trash2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import api from '../services/api';
import { toast } from 'sonner';

const ITEMS_PER_PAGE = 8;

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  "Recovered": "default", "Recovering": "secondary", "Under Treatment": "outline", "Critical": "destructive", "Deceased": "destructive"
};

export default function HealthMedication() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);
  const [viewRecord, setViewRecord] = useState<any | null>(null);

  const [form, setForm] = useState({ pig_id: "", illness: "", symptoms: "", diagnosis: "", medication: "", dosage: "", vaccination: "None", vet: "", treatment_date: "", recovery_status: "In Treatment", notes: "" });

  const fetchData = () => {
    setLoading(true);
    api.get('/health')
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
        await api.put(`/health/${currentRecord.id}`, form);
      } else {
        await api.post('/health', form);
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
  toast.success(isEditOpen ? 'Record updated!' : 'Record added!');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to save health record.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this record?')) return;
    try {
      await api.delete(`/health/${id}`);
      fetchData();
  toast.success('Record deleted.');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record.');
    }
  };

  const openAdd = () => {
    setForm({ pig_id: "", illness: "", symptoms: "", diagnosis: "", medication: "", dosage: "", vaccination: "None", vet: "", treatment_date: "", recovery_status: "In Treatment", notes: "" });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      pig_id: rec.pig_id || "", 
      illness: rec.illness || "", 
      symptoms: rec.symptoms || "", 
      diagnosis: rec.diagnosis || "", 
      medication: rec.medication || "", 
      dosage: rec.dosage || "", 
      vaccination: rec.vaccination || "None", 
      vet: rec.veterinarian || "", 
      treatment_date: rec.treatment_date ? rec.treatment_date.substring(0, 10) : "", 
      recovery_status: rec.recovery_status || "In Treatment", 
      notes: rec.notes || ""
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    (r.pig_id?.toLowerCase().includes(search.toLowerCase()) || r.illness?.toLowerCase().includes(search.toLowerCase())) &&
    (statusFilter === "all" || r.recovery_status === statusFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const healthy = records.filter(r => ["Healthy","Recovered"].includes(r.recovery_status)).length;
  const inTreatment = records.filter(r => r.recovery_status === "In Treatment").length;
  const recovering = records.filter(r => r.recovery_status === "Recovering").length;
  const vaccinated = records.filter(r => r.vaccination && r.vaccination !== "None").length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Health & Medication</h1>
          <p className="text-muted-foreground">Monitor pig health records, treatments, and vaccination schedules</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><Download className="h-4 w-4 mr-2" />Export</Button>
          <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Record</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Healthy / Recovered</CardTitle><ShieldCheck className="h-4 w-4 text-green-600" /></CardHeader><CardContent><div className="text-2xl font-bold text-green-700">{healthy}</div><p className="text-xs text-muted-foreground">No active concerns</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">In Treatment</CardTitle><AlertTriangle className="h-4 w-4 text-red-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-red-600">{inTreatment}</div><p className="text-xs text-muted-foreground">Requires monitoring</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Recovering</CardTitle><HeartPulse className="h-4 w-4 text-amber-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-amber-600">{recovering}</div><p className="text-xs text-muted-foreground">Under observation</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Vaccinated (Month)</CardTitle><Syringe className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{vaccinated}</div><p className="text-xs text-muted-foreground">Vaccination records logged</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Stethoscope className="h-5 w-5" />Health Records</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search pig, illness..." className="pl-8 w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
              <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Record ID</TableHead><TableHead>Pig ID</TableHead><TableHead>Illness</TableHead>
                <TableHead>Medication</TableHead><TableHead>Dosage</TableHead><TableHead>Vaccination</TableHead>
                <TableHead>Veterinarian</TableHead><TableHead>Date</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={10} className="text-center py-8">Loading...</TableCell></TableRow>
              ) : paginated.length === 0
                ? <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-8">No records found.</TableCell></TableRow>
                : paginated.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs font-medium">{r.id.substring(0,8)}</TableCell>
                    <TableCell><Badge variant="outline">{r.pig_id}</Badge></TableCell>
                    <TableCell>{r.illness === "None" ? <span className="text-muted-foreground text-xs">—</span> : r.illness}</TableCell>
                    <TableCell className="text-sm">{r.medication}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.dosage}</TableCell>
                    <TableCell>{r.vaccination === "None" || !r.vaccination ? <span className="text-muted-foreground text-xs">—</span> : <Badge variant="secondary" className="text-xs">{r.vaccination}</Badge>}</TableCell>
                    <TableCell className="text-sm">{r.veterinarian}</TableCell>
                    <TableCell>{new Date(r.treatment_date).toLocaleDateString()}</TableCell>
                    <TableCell><Badge variant={statusVariant[r.recovery_status] ?? "outline"}>{r.recovery_status}</Badge></TableCell>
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
                          <DropdownMenuItem onClick={() => handleDelete(r.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4"/> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              }
            </TableBody>
          </Table>
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-muted-foreground">Showing {paginated.length} of {filtered.length} records</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!viewRecord} onOpenChange={() => setViewRecord(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Health Record — {viewRecord?.id?.substring(0,8)}</DialogTitle></DialogHeader>
          {viewRecord && (
            <div className="grid grid-cols-2 gap-3 text-sm py-2">
              {([ ["Pig ID", viewRecord.pig_id], ["Illness", viewRecord.illness], ["Symptoms", viewRecord.symptoms], ["Diagnosis", viewRecord.diagnosis], ["Medication", viewRecord.medication], ["Dosage", viewRecord.dosage], ["Vaccination", viewRecord.vaccination], ["Veterinarian", viewRecord.veterinarian], ["Treatment Date", new Date(viewRecord.treatment_date).toLocaleDateString()], ["Recovery Status", viewRecord.recovery_status], ["Notes", viewRecord.notes] ] as [string, string][]).map(([label, value]) => (
                <div key={label} className={["Symptoms","Diagnosis","Notes"].includes(label) ? "col-span-2" : ""}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-medium">{value}</p>
                </div>
              ))}
            </div>
          )}
          <DialogFooter><Button onClick={() => setViewRecord(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => {
        if (!open) { setIsAddOpen(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Health Record' : 'Add Health Record'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            {([ 
              ["pig_id","Pig ID", "text"], 
              ["illness","Illness", "text"], 
              ["symptoms","Symptoms", "text"], 
              ["diagnosis","Diagnosis", "text"], 
              ["medication","Medication", "text"], 
              ["dosage","Dosage", "text"], 
              ["vaccination","Vaccination (Optional)", "text"], 
              ["vet","Veterinarian", "text"], 
              ["treatment_date","Treatment Date", "date"], 
              ["recovery_status","Recovery Status", "text"], 
              ["notes","Notes", "text"] 
            ] as [string, string, string][]).map(([key, label, type]) => (
              <div key={key} className={["symptoms","diagnosis","notes"].includes(key) ? "col-span-2" : ""}>
                <Label className="text-xs font-medium">{label}</Label>
                <Input type={type} value={(form as any)[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {setIsAddOpen(false); setIsEditOpen(false);}}>Cancel</Button>
            <Button onClick={handleSave}>Save Record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
