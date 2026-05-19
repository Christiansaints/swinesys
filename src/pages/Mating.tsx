import React, { useState } from "react";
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
import { Plus, Search, Filter, MoreHorizontal, Calendar as CalendarIcon, Edit, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import api from '../services/api';
import { toast } from 'sonner';

export default function Mating() {
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);

  // Form State
  const [formData, setFormData] = useState({
    sow_id: "", boar_id: "", heat_date: "", mating_date: "", 
    technician: "", expected_farrow_date: "", pregnancy_status: "Pending", notes: ""
  });

  const fetchData = () => {
    setLoading(true);
    api.get('/mating')
      .then(res => setRecords(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  React.useEffect(() => {
    fetchData();
  }, []);

  const handleSave = async () => {
    try {
      if (isEditOpen) {
        await api.put(`/mating/${currentRecord.id}`, formData);
      } else {
        await api.post('/mating', formData);
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
  toast.success(isEditOpen ? 'Record updated!' : 'Record added!');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to save mating record.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this mating record?')) return;
    try {
      await api.delete(`/mating/${id}`);
      fetchData();
  toast.success('Record deleted.');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record.');
    }
  };

  const openAdd = () => {
    setFormData({ sow_id: "", boar_id: "", heat_date: "", mating_date: "", technician: "", expected_farrow_date: "", pregnancy_status: "Pending", notes: "" });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setFormData({
      sow_id: rec.sow_id || "", boar_id: rec.boar_id || "",
      heat_date: rec.heat_date ? rec.heat_date.substring(0, 10) : "",
      mating_date: rec.mating_date ? rec.mating_date.substring(0, 10) : "",
      technician: rec.technician || "",
      expected_farrow_date: rec.expected_farrow_date ? rec.expected_farrow_date.substring(0, 10) : "",
      pregnancy_status: rec.pregnancy_status || "Pending",
      notes: rec.notes || ""
    });
    setIsEditOpen(true);
  };

  const filteredRecords = records.filter(r => 
    r.sow_id?.toLowerCase().includes(search.toLowerCase()) || 
    r.boar_id?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Mating Records</h1>
        <Button onClick={openAdd}>
          <Plus className="mr-2 h-4 w-4" /> Add Mating Record
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Matings (This Month)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">24</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Conception Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">92.5%</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending Checks</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">12</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Expected Farrows (Next 30 Days)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">18</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <CardTitle>Mating History</CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search records, sow, boar..."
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
                  <TableHead>Mating ID</TableHead>
                  <TableHead>Sow ID</TableHead>
                  <TableHead>Boar ID</TableHead>
                  <TableHead>Breed Combo</TableHead>
                  <TableHead>Heat Date</TableHead>
                  <TableHead>Mating Date</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Expected Farrow</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-4">Loading...</TableCell></TableRow>
                ) : filteredRecords.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell className="font-medium text-xs font-mono">{record.id.substring(0,8)}</TableCell>
                    <TableCell>{record.sow_id}</TableCell>
                    <TableCell>{record.boar_id || 'N/A'}</TableCell>
                    <TableCell>N/A</TableCell>
                    <TableCell>{record.heat_date ? new Date(record.heat_date).toLocaleDateString() : 'N/A'}</TableCell>
                    <TableCell>{record.mating_date ? new Date(record.mating_date).toLocaleDateString() : 'N/A'}</TableCell>
                    <TableCell>N/A</TableCell>
                    <TableCell className="flex items-center gap-2">
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                      {record.expected_farrow_date ? new Date(record.expected_farrow_date).toLocaleDateString() : 'N/A'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={
                        record.pregnancy_status === "Confirmed" ? "default" : 
                        record.pregnancy_status === "Farrowed" ? "secondary" : 
                        record.pregnancy_status === "Failed" ? "destructive" : "outline"
                      }>
                        {record.pregnancy_status}
                      </Badge>
                    </TableCell>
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
                          <DropdownMenuItem onClick={() => openEdit(record)}><Edit className="mr-2 h-4 w-4"/> Update Status</DropdownMenuItem>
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
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>{isEditOpen ? 'Edit Mating Record' : 'Add New Mating Record'}</DialogTitle>
            <DialogDescription>Fill out the mating details.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-4">
            <div className="space-y-2">
              <Label>Sow ID</Label>
              <Input value={formData.sow_id} onChange={(e) => setFormData({...formData, sow_id: e.target.value})} placeholder="e.g. SOW-102" />
            </div>
            <div className="space-y-2">
              <Label>Boar ID</Label>
              <Input value={formData.boar_id} onChange={(e) => setFormData({...formData, boar_id: e.target.value})} placeholder="e.g. BOAR-01" />
            </div>
            <div className="space-y-2">
              <Label>Heat Date</Label>
              <Input type="date" value={formData.heat_date} onChange={(e) => setFormData({...formData, heat_date: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Mating Date</Label>
              <Input type="date" value={formData.mating_date} onChange={(e) => setFormData({...formData, mating_date: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Expected Farrow Date</Label>
              <Input type="date" value={formData.expected_farrow_date} onChange={(e) => setFormData({...formData, expected_farrow_date: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Technician</Label>
              <Input value={formData.technician} onChange={(e) => setFormData({...formData, technician: e.target.value})} />
            </div>
            <div className="space-y-2 col-span-2">
              <Label>Pregnancy Status</Label>
              <Select value={formData.pregnancy_status} onValueChange={(v) => setFormData({...formData, pregnancy_status: v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Confirmed">Confirmed</SelectItem>
                  <SelectItem value="Failed">Failed</SelectItem>
                  <SelectItem value="Farrowed">Farrowed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 col-span-2">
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
