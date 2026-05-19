import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Wheat, Search, Plus, CheckCircle2, Clock, XCircle, Edit, Trash2, MoreHorizontal } from "lucide-react";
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
  "Completed": "default", "In Progress": "secondary", "Pending": "outline", "Missed": "destructive"
};

export default function FeedingSchedule() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);

  const [form, setForm] = useState({ pig_group: "", feed_type: "", feeding_time: "", quantity: 0, nutrition_type: "", assigned_staff: "", feeding_status: "Pending", notes: "" });

  const fetchData = () => {
    setLoading(true);
    api.get('/feeding')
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
        await api.put(`/feeding/${currentRecord.id}`, form);
      } else {
        await api.post('/feeding', form);
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
      toast.success(isEditOpen ? 'Schedule updated!' : 'Schedule added!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save feeding schedule.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this schedule?')) return;
    try {
      await api.delete(`/feeding/${id}`);
      fetchData();
      toast.success('Schedule deleted.');
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete schedule.');
    }
  };

  const openAdd = () => {
    setForm({ pig_group: "", feed_type: "", feeding_time: "", quantity: 0, nutrition_type: "", assigned_staff: "", feeding_status: "Pending", notes: "" });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      pig_group: rec.pig_group || "", 
      feed_type: rec.feed_type || "", 
      feeding_time: rec.feeding_time || "", 
      quantity: rec.quantity || 0, 
      nutrition_type: rec.nutrition_type || "", 
      assigned_staff: rec.assigned_staff || "", 
      feeding_status: rec.feeding_status || "Pending", 
      notes: rec.notes || ""
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    (r.pig_group?.toLowerCase().includes(search.toLowerCase()) || r.feed_type?.toLowerCase().includes(search.toLowerCase()) || r.assigned_staff?.toLowerCase().includes(search.toLowerCase())) &&
    (statusFilter === "all" || r.feeding_status === statusFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const completed = records.filter(r => r.feeding_status === "Completed").length;
  const pending = records.filter(r => r.feeding_status === "Pending").length;
  const scheduled = records.filter(r => r.feeding_status === "Scheduled").length;
  const missed = records.filter(r => r.feeding_status === "Missed").length;
  const totalFeed = records.reduce((s, r) => s + r.quantity, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Feeding Schedule</h1>
          <p className="text-muted-foreground">Daily feeding plans, feed types, and consumption tracking</p>
        </div>
        <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Schedule</Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Completed</CardTitle><CheckCircle2 className="h-4 w-4 text-green-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-green-700">{completed}</div><p className="text-xs text-muted-foreground">Feedings done today</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Pending</CardTitle><Clock className="h-4 w-4 text-amber-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-amber-600">{pending}</div><p className="text-xs text-muted-foreground">Awaiting completion</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Scheduled</CardTitle><Clock className="h-4 w-4 text-blue-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-blue-600">{scheduled}</div><p className="text-xs text-muted-foreground">Upcoming feedings</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Feed Today</CardTitle><Wheat className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{totalFeed.toFixed(1)} kg</div><p className="text-xs text-muted-foreground">{missed > 0 ? <span className="text-red-500">{missed} missed</span> : "All on track"}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Wheat className="h-5 w-5" />Today's Feeding Schedule</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search group, feed, staff..." className="pl-8 w-52" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
              <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead><TableHead>Pig Group</TableHead><TableHead>Feed Type</TableHead>
                <TableHead>Time</TableHead><TableHead>Qty (kg)</TableHead><TableHead>Nutrition Type</TableHead>
                <TableHead>Staff</TableHead><TableHead>Status</TableHead><TableHead>Notes</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={10} className="text-center py-8">Loading...</TableCell></TableRow>
              ) : paginated.length === 0
                ? <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-8">No schedules found.</TableCell></TableRow>
                : paginated.map(r => (
                  <TableRow key={r.id} className={r.feeding_status === "Missed" ? "bg-red-50/50" : ""}>
                    <TableCell className="font-mono text-xs">{r.id.substring(0,8)}</TableCell>
                    <TableCell className="font-medium text-sm">{r.pig_group}</TableCell>
                    <TableCell className="text-sm">{r.feed_type}</TableCell>
                    <TableCell className="font-mono text-sm">{r.feeding_time}</TableCell>
                    <TableCell className="font-semibold">{r.quantity}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.nutrition_type}</TableCell>
                    <TableCell className="text-sm">{r.assigned_staff}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        {statusIcon[r.feeding_status]}
                        <Badge variant={statusVariant[r.feeding_status]}>{r.feeding_status}</Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[160px] truncate">{r.notes || "—"}</TableCell>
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
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-muted-foreground">Showing {paginated.length} of {filtered.length} schedules</p>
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
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Schedule' : 'Add Feeding Schedule'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            {([ 
              ["pig_group","Pig Group", "text"], 
              ["feed_type","Feed Type", "text"], 
              ["feeding_time","Feeding Time", "time"], 
              ["quantity","Quantity (kg)", "number"], 
              ["nutrition_type","Nutrition Type", "text"], 
              ["assigned_staff","Assigned Staff", "text"], 
              ["feeding_status","Status", "text"], 
              ["notes","Notes", "text"] 
            ] as [string,string,string][]).map(([key, label, type]) => (
              <div key={key} className={key === "notes" ? "col-span-2" : ""}>
                <Label className="text-xs font-medium">{label}</Label>
                {key === "feeding_status" ? (
                  <Select value={(form as any)[key]} onValueChange={v => setForm(f => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Completed">Completed</SelectItem>
                      <SelectItem value="Pending">Pending</SelectItem>
                      <SelectItem value="Scheduled">Scheduled</SelectItem>
                      <SelectItem value="Missed">Missed</SelectItem>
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
            <Button onClick={handleSave}>Save Schedule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
