import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import api from '../services/api';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CalendarDays, Search, Plus, Clock, CheckCircle, AlertCircle, Calendar, Edit, Trash2, MoreHorizontal } from "lucide-react";
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ITEMS_PER_PAGE = 8;

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  "Completed": "default", "Pregnant": "secondary", "Near Farrowing": "destructive", "Upcoming": "outline", "In Progress": "outline"
};
const statusColor: Record<string, string> = {
  "Completed": "text-green-700", "Pregnant": "text-blue-700",
  "Near Farrowing": "text-red-700", "Upcoming": "text-gray-600", "In Progress": "text-amber-600"
};

export default function BreedingDates() {
  const [breedingDates, setBreedingDates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [showAdd, setShowAdd] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);

  const [form, setForm] = useState({ pig_id: "", heat_cycle_date: "", planned_mating: "", pregnancy_check: "", expected_farrow: "", weaning_schedule: "", status: "Upcoming", assigned_staff: "", notes: "" });

  const fetchData = () => {
    setLoading(true);
    api.get('/schedules')
      .then(res => setBreedingDates(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSave = async () => {
    try {
      if (isEditOpen) {
        await api.put(`/schedules/${currentRecord.id}`, form);
      } else {
        await api.post('/schedules', form);
      }
      setShowAdd(false);
      setIsEditOpen(false);
      fetchData();
      toast.success(isEditOpen ? 'Schedule updated!' : 'Schedule added!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save schedule.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this schedule?')) return;
    try {
      await api.delete(`/schedules/${id}`);
      fetchData();
      toast.success('Schedule deleted.');
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete schedule.');
    }
  };

  const openAdd = () => {
    setForm({ pig_id: "", heat_cycle_date: "", planned_mating: "", pregnancy_check: "", expected_farrow: "", weaning_schedule: "", status: "Upcoming", assigned_staff: "", notes: "" });
    setShowAdd(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      pig_id: rec.pig_id || "", 
      heat_cycle_date: rec.heat_cycle_date ? rec.heat_cycle_date.substring(0, 10) : "", 
      planned_mating: rec.planned_mating ? rec.planned_mating.substring(0, 10) : "", 
      pregnancy_check: rec.pregnancy_check ? rec.pregnancy_check.substring(0, 10) : "", 
      expected_farrow: rec.expected_farrow ? rec.expected_farrow.substring(0, 10) : "", 
      weaning_schedule: rec.weaning_schedule ? rec.weaning_schedule.substring(0, 10) : "", 
      status: rec.status || "Upcoming", 
      assigned_staff: rec.assigned_staff || "", 
      notes: rec.notes || ""
    });
    setIsEditOpen(true);
  };

  const filtered = breedingDates.filter(s =>
    (s.pig_id?.toLowerCase().includes(search.toLowerCase())) &&
    (statusFilter === "all" || s.status === statusFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const upcoming = breedingDates.filter(r => r.status === "Upcoming").length;
  const pregnant = breedingDates.filter(r => r.status === "Pregnant").length;
  const nearFarrowing = breedingDates.filter(r => r.status === "Near Farrowing").length;
  const completed = breedingDates.filter(r => r.status === "Completed").length;

  const reminderItems = breedingDates.filter(r => ["Upcoming", "Near Farrowing"].includes(r.status));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Breeding Dates</h1>
          <p className="text-muted-foreground">Manage heat cycles, mating schedules, and farrowing timelines</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Schedule</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Upcoming</CardTitle><Clock className="h-4 w-4 text-blue-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-blue-700">{upcoming}</div><p className="text-xs text-muted-foreground">Scheduled this week</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Pregnant Sows</CardTitle><Calendar className="h-4 w-4 text-green-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-green-700">{pregnant}</div><p className="text-xs text-muted-foreground">Confirmed pregnancies</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Near Farrowing</CardTitle><AlertCircle className="h-4 w-4 text-red-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-red-600">{nearFarrowing}</div><p className="text-xs text-muted-foreground">Due within 2 weeks</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Completed Cycles</CardTitle><CheckCircle className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{completed}</div><p className="text-xs text-muted-foreground">Farrowed successfully</p></CardContent></Card>
      </div>

      {reminderItems.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {reminderItems.map(r => (
            <Card key={r.id} className={`border-l-4 ${r.status === "Near Farrowing" ? "border-l-red-500 bg-red-50/50" : "border-l-blue-400 bg-blue-50/50"}`}>
              <CardContent className="py-3 px-4 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm">{r.pig_id} — {r.status}</p>
                  <p className="text-xs text-muted-foreground">Expected farrow: {r.expected_farrow ? new Date(r.expected_farrow).toLocaleDateString() : 'N/A'} · Staff: {r.staff}</p>
                </div>
                <Badge variant={statusVariant[r.status]}>{r.status}</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5" />Breeding Schedule</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search sow, staff..." className="pl-8 w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
              <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="Upcoming">Upcoming</SelectItem>
                  <SelectItem value="In Progress">In Progress</SelectItem>
                  <SelectItem value="Pregnant">Pregnant</SelectItem>
                  <SelectItem value="Near Farrowing">Near Farrowing</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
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
                  <TableHead>Pig ID</TableHead><TableHead>Heat Cycle</TableHead>
                  <TableHead>Planned Mating</TableHead><TableHead>Pregnancy Check</TableHead>
                  <TableHead>Expected Farrow</TableHead><TableHead>Weaning</TableHead>
                  <TableHead>Status</TableHead><TableHead>Staff</TableHead><TableHead>Notes</TableHead><TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8">Loading...</TableCell></TableRow>
                ) : paginated.length === 0
                  ? <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-8">No schedules found.</TableCell></TableRow>
                  : paginated.map(s => (
                    <TableRow key={s.id}>
                      <TableCell><Badge variant="outline">{s.pig_id}</Badge></TableCell>
                      <TableCell>{s.heat_cycle_date ? new Date(s.heat_cycle_date).toLocaleDateString() : 'N/A'}</TableCell>
                      <TableCell>{s.planned_mating ? new Date(s.planned_mating).toLocaleDateString() : 'N/A'}</TableCell>
                      <TableCell>{s.pregnancy_check ? new Date(s.pregnancy_check).toLocaleDateString() : 'N/A'}</TableCell>
                      <TableCell className="font-medium">{s.expected_farrow ? new Date(s.expected_farrow).toLocaleDateString() : 'N/A'}</TableCell>
                      <TableCell>{s.weaning_schedule ? new Date(s.weaning_schedule).toLocaleDateString() : 'N/A'}</TableCell>
                      <TableCell><Badge variant={statusVariant[s.status] || "outline"} className={`text-xs ${statusColor[s.status]}`}>{s.status}</Badge></TableCell>
                      <TableCell className="text-sm">{s.assigned_staff || '-'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[150px] truncate">{s.notes}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEdit(s)}><Edit className="mr-2 h-4 w-4"/> Edit</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => handleDelete(s.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4"/> Delete</DropdownMenuItem>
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

      <Dialog open={showAdd || isEditOpen} onOpenChange={(open) => {
        if (!open) { setShowAdd(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Breeding Schedule' : 'Add Breeding Schedule'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            {([ 
              ["pig_id","Pig ID", "text"], 
              ["heat_cycle_date","Heat Cycle Date", "date"], 
              ["planned_mating","Planned Mating Date", "date"], 
              ["pregnancy_check","Pregnancy Check Date", "date"], 
              ["expected_farrow","Expected Farrow Date", "date"], 
              ["weaning_schedule","Weaning Schedule Date", "date"], 
              ["status","Status", "text"], 
              ["assigned_staff","Assigned Staff", "text"], 
              ["notes","Notes", "text"] 
            ] as [string,string,string][]).map(([key, label, type]) => (
              <div key={key} className={key === "notes" ? "col-span-2" : ""}>
                <Label className="text-xs font-medium">{label}</Label>
                {key === "status" ? (
                  <Select value={(form as any)[key]} onValueChange={v => setForm(f => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Upcoming">Upcoming</SelectItem>
                      <SelectItem value="In Progress">In Progress</SelectItem>
                      <SelectItem value="Pregnant">Pregnant</SelectItem>
                      <SelectItem value="Near Farrowing">Near Farrowing</SelectItem>
                      <SelectItem value="Completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Input type={type} value={(form as any)[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />
                )}
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowAdd(false); setIsEditOpen(false); }}>Cancel</Button>
            <Button onClick={handleSave}>Save Schedule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
