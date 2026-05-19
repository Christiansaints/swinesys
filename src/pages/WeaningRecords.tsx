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
import api from '../services/api';
import { toast } from 'sonner';

const ITEMS_PER_PAGE = 8;

export default function WeaningRecords() {
  const [search, setSearch] = useState("");
  const [penFilter, setPenFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);

  const [form, setForm] = useState({ sow_id: "", batch_number: "", weaning_date: "", piglets_weaned: 0, average_weight: 0, mortality: 0, feed_consumption: 0, transfer_pen: "", remarks: "" });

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

  const handleSave = async () => {
    try {
      if (isEditOpen) {
        await api.put(`/weaning/${currentRecord.id}`, form);
      } else {
        await api.post('/weaning', form);
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
  toast.success(isEditOpen ? 'Record updated!' : 'Record added!');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to save record.');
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
    setForm({ sow_id: "", batch_number: "", weaning_date: "", piglets_weaned: 0, average_weight: 0, mortality: 0, feed_consumption: 0, transfer_pen: "PEN-W1", remarks: "" });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      sow_id: rec.sow_id || "", 
      batch_number: rec.batch_number || "", 
      weaning_date: rec.weaning_date ? rec.weaning_date.substring(0, 10) : "",
      piglets_weaned: rec.piglets_weaned || 0, 
      average_weight: rec.average_weight || 0, 
      mortality: rec.mortality || 0, 
      feed_consumption: rec.feed_consumption || 0, 
      transfer_pen: rec.transfer_pen || "", 
      remarks: rec.remarks || ""
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    (r.sow_id?.toLowerCase().includes(search.toLowerCase()) || r.batch_number?.toLowerCase().includes(search.toLowerCase())) &&
    (penFilter === "all" || r.transfer_pen === penFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const totalWeaned = records.reduce((s, r) => s + r.piglets_weaned, 0);
  const totalMortality = records.reduce((s, r) => s + r.mortality, 0);
  const avgWeight = records.length > 0 ? (records.reduce((s, r) => s + r.average_weight, 0) / records.length).toFixed(1) : "0.0";
  const totalFeed = records.reduce((s, r) => s + (r.feed_consumption || 0), 0).toFixed(1);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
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
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Weaned</CardTitle><Users className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{totalWeaned}</div><p className="text-xs text-muted-foreground">Across {records.length} batches</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Weaning Weight</CardTitle><Scale className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{avgWeight} kg</div><p className="text-xs text-muted-foreground">Target: 7.0+ kg</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Pre-Weaning Mortality</CardTitle><TrendingDown className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{totalMortality}</div><p className="text-xs text-muted-foreground">{totalWeaned + totalMortality > 0 ? ((totalMortality / (totalWeaned + totalMortality)) * 100).toFixed(1) : 0}% mortality rate</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Feed Consumed</CardTitle><Wheat className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{totalFeed} kg</div><p className="text-xs text-muted-foreground">Across all weaning batches</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Baby className="h-5 w-5" />Weaning Batches</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search sow or batch..." className="pl-8 w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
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
                <TableHead>Weaning ID</TableHead><TableHead>Sow ID</TableHead><TableHead>Batch</TableHead>
                <TableHead>Weaning Date</TableHead><TableHead>Weaned</TableHead><TableHead>Avg Weight</TableHead>
                <TableHead>Mortality</TableHead><TableHead>Feed (kg)</TableHead><TableHead>Transfer Pen</TableHead>
                <TableHead>Remarks</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={11} className="text-center py-8">Loading...</TableCell></TableRow>
              ) : paginated.length === 0 ? (
                <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground py-8">No records found.</TableCell></TableRow>
              ) : paginated.map(r => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs font-medium">{r.id.substring(0,8)}</TableCell>
                  <TableCell><Badge variant="outline">{r.sow_id}</Badge></TableCell>
                  <TableCell>{r.batch_number}</TableCell>
                  <TableCell>{new Date(r.weaning_date).toLocaleDateString()}</TableCell>
                  <TableCell><span className="font-semibold text-green-700">{r.piglets_weaned}</span></TableCell>
                  <TableCell>{r.average_weight} kg</TableCell>
                  <TableCell><Badge variant={r.mortality === 0 ? "default" : r.mortality <= 1 ? "secondary" : "destructive"}>{r.mortality}</Badge></TableCell>
                  <TableCell>{r.feed_consumption || 0}</TableCell>
                  <TableCell><Badge variant="outline">{r.transfer_pen}</Badge></TableCell>
                  <TableCell className="max-w-[180px] truncate text-muted-foreground text-xs">{r.remarks}</TableCell>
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
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Weaning Record' : 'Add Weaning Record'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            {[
              ["sow_id","Sow ID","SOW-XXX", "text"],
              ["batch_number","Batch Number","BATCH-XXX", "text"],
              ["weaning_date","Weaning Date","", "date"],
              ["piglets_weaned","Piglets Weaned","0", "number"],
              ["average_weight","Avg Weight (kg)","0.0", "number"],
              ["mortality","Mortality","0", "number"],
              ["feed_consumption","Feed Consumed (kg)","0.0", "number"],
              ["transfer_pen","Transfer Pen","PEN-W1", "text"],
              ["remarks","Remarks","", "text"]
            ].map(([key, label, placeholder, type]) => (
              <div key={key} className={key === "remarks" ? "col-span-2" : ""}>
                <Label className="text-xs font-medium">{label}</Label>
                <Input type={type} placeholder={placeholder} value={(form as any)[key]} onChange={e => setForm(f => ({ ...f, [key]: type === 'number' ? Number(e.target.value) : e.target.value }))} />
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
