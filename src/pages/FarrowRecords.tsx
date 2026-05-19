import React, { useState, useEffect } from "react";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, Filter, MoreHorizontal, Download, Edit, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import api from '../services/api';
import { toast } from 'sonner';

const ITEMS_PER_PAGE = 5;

export default function FarrowRecords() {
  const [farrowRecords, setFarrowRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [complicationFilter, setComplicationFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [showAdd, setShowAdd] = useState(false);
  const [viewRecord, setViewRecord] = useState<any | null>(null);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);

  // Form State
  const [formData, setFormData] = useState({
    sow_id: "", farrow_date: "", total_born: 0, born_alive: 0, stillborn: 0,
    weak_piglets: 0, male_piglets: 0, female_piglets: 0, complications: "None", notes: ""
  });

  const fetchData = () => {
    setLoading(true);
    api.get('/farrow')
      .then(res => setFarrowRecords(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSave = async () => {
    try {
      if (isEditOpen) {
        await api.put(`/farrow/${currentRecord.id}`, formData);
      } else {
        await api.post('/farrow', formData);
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
      await api.delete(`/farrow/${id}`);
      fetchData();
  toast.success('Record deleted.');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record.');
    }
  };

  const openAdd = () => {
    setFormData({ sow_id: "", farrow_date: "", total_born: 0, born_alive: 0, stillborn: 0, weak_piglets: 0, male_piglets: 0, female_piglets: 0, complications: "None", notes: "" });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setFormData({
      sow_id: rec.sow_id || "", 
      farrow_date: rec.farrow_date ? rec.farrow_date.substring(0, 10) : "",
      total_born: rec.total_born || 0,
      born_alive: rec.born_alive || 0,
      stillborn: rec.stillborn || 0,
      weak_piglets: rec.weak_piglets || 0,
      male_piglets: rec.male_piglets || 0,
      female_piglets: rec.female_piglets || 0,
      complications: rec.complications || "None",
      notes: rec.notes || ""
    });
    setIsEditOpen(true);
  };

  const filtered = farrowRecords.filter(r =>
    (r.sow_id?.toLowerCase().includes(search.toLowerCase())) &&
    (complicationFilter === "all" || 
      (complicationFilter === "none" && r.complications === "None") ||
      (complicationFilter === "has" && r.complications !== "None")
    )
  );
  
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const totalBorn = farrowRecords.reduce((sum, r) => sum + r.total_born, 0);
  const totalAlive = farrowRecords.reduce((sum, r) => sum + r.born_alive, 0);
  const aliveRate = totalBorn > 0 ? ((totalAlive / totalBorn) * 100).toFixed(1) : "0.0";
  const totalStillborn = farrowRecords.reduce((sum, r) => sum + r.stillborn, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Farrowing Records</h1>
        <div className="flex gap-2">
          <Button variant="outline">
            <Download className="mr-2 h-4 w-4" /> Export
          </Button>
          <Button onClick={openAdd}>
            <Plus className="mr-2 h-4 w-4" /> New Record
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Litters (YTD)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">245</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Avg. Born Alive</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">11.2</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Stillborn Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">4.5%</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Piglets Born (YTD)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">2,744</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <CardTitle>Farrowing Log</CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search ID, sow..."
                  className="pl-8 w-[250px]"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Button variant="outline" size="icon">
                <Filter className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Farrow ID</TableHead>
                  <TableHead>Sow ID</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-center">Total Born</TableHead>
                  <TableHead className="text-center">Alive</TableHead>
                  <TableHead className="text-center">Stillborn</TableHead>
                  <TableHead className="text-center">Male / Female</TableHead>
                  <TableHead>Assisted</TableHead>
                  <TableHead>Staff</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8">Loading...</TableCell></TableRow>
                ) : paginated.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-8">No records found.</TableCell></TableRow>
                ) : paginated.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell className="font-medium text-xs font-mono">{record.id.substring(0,8)}</TableCell>
                    <TableCell>{record.sow_id}</TableCell>
                    <TableCell>{new Date(record.farrow_date).toLocaleDateString()}</TableCell>
                    <TableCell className="text-center">{record.total_born}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="default" className="bg-green-600 hover:bg-green-700">{record.born_alive}</Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      {record.stillborn > 0 ? (
                        <Badge variant="destructive">{record.stillborn}</Badge>
                      ) : (
                        <span>0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">{record.male_piglets} / {record.female_piglets}</TableCell>
                    <TableCell>{record.complications !== 'None' ? 'Yes' : 'No'}</TableCell>
                    <TableCell>{record.staff_id ? 'Admin' : 'N/A'}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <span className="sr-only">Open menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuItem onClick={() => openEdit(record)}><Edit className="mr-2 h-4 w-4"/> Edit Details</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => handleDelete(record.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4"/> Delete Record</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => {
        if (!open) { setIsAddOpen(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="sm:max-w-[700px]">
          <DialogHeader>
            <DialogTitle>{isEditOpen ? 'Edit Farrow Record' : 'Add New Farrow Record'}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-4 py-4">
            <div className="space-y-2">
              <Label>Sow ID</Label>
              <Input value={formData.sow_id} onChange={(e) => setFormData({...formData, sow_id: e.target.value})} placeholder="e.g. SOW-101" />
            </div>
            <div className="space-y-2">
              <Label>Farrow Date</Label>
              <Input type="date" value={formData.farrow_date} onChange={(e) => setFormData({...formData, farrow_date: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Total Born</Label>
              <Input type="number" value={formData.total_born} onChange={(e) => setFormData({...formData, total_born: Number(e.target.value)})} />
            </div>
            <div className="space-y-2">
              <Label>Born Alive</Label>
              <Input type="number" value={formData.born_alive} onChange={(e) => setFormData({...formData, born_alive: Number(e.target.value)})} />
            </div>
            <div className="space-y-2">
              <Label>Stillborn</Label>
              <Input type="number" value={formData.stillborn} onChange={(e) => setFormData({...formData, stillborn: Number(e.target.value)})} />
            </div>
            <div className="space-y-2">
              <Label>Weak Piglets</Label>
              <Input type="number" value={formData.weak_piglets} onChange={(e) => setFormData({...formData, weak_piglets: Number(e.target.value)})} />
            </div>
            <div className="space-y-2">
              <Label>Male Piglets</Label>
              <Input type="number" value={formData.male_piglets} onChange={(e) => setFormData({...formData, male_piglets: Number(e.target.value)})} />
            </div>
            <div className="space-y-2">
              <Label>Female Piglets</Label>
              <Input type="number" value={formData.female_piglets} onChange={(e) => setFormData({...formData, female_piglets: Number(e.target.value)})} />
            </div>
            <div className="space-y-2">
              <Label>Complications</Label>
              <Input value={formData.complications} onChange={(e) => setFormData({...formData, complications: e.target.value})} />
            </div>
            <div className="space-y-2 col-span-3">
              <Label>Notes</Label>
              <Input value={formData.notes} onChange={(e) => setFormData({...formData, notes: e.target.value})} />
            </div>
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
