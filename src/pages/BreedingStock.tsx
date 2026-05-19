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
import { Plus, Search, Filter, MoreHorizontal, Eye, Edit, Trash2 } from "lucide-react";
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

const mockBreedingStock = [
  { id: "SOW-101", tag: "T-8921", breed: "Yorkshire", gender: "Female", age: "2.5 yrs", weight: "185 kg", status: "Pregnant", lastBreeding: "2026-03-12", section: "Gestation A" },
  { id: "SOW-102", tag: "T-8922", breed: "Landrace", gender: "Female", age: "1.8 yrs", weight: "160 kg", status: "Open", lastBreeding: "2025-11-05", section: "Breeding B" },
  { id: "BOAR-01", tag: "T-7711", breed: "Duroc", gender: "Male", age: "3.1 yrs", weight: "240 kg", status: "Active", lastBreeding: "2026-05-15", section: "Boar Pen 1" },
  { id: "SOW-103", tag: "T-8924", breed: "Yorkshire", gender: "Female", age: "2.1 yrs", weight: "175 kg", status: "Lactating", lastBreeding: "2026-01-20", section: "Farrowing C" },
  { id: "BOAR-02", tag: "T-7712", breed: "Hampshire", gender: "Male", age: "2.0 yrs", weight: "210 kg", status: "Resting", lastBreeding: "2026-05-01", section: "Boar Pen 2" },
  { id: "SOW-104", tag: "T-8930", breed: "Large White", gender: "Female", age: "3.5 yrs", weight: "195 kg", status: "Pregnant", lastBreeding: "2026-02-18", section: "Gestation B" },
  { id: "SOW-105", tag: "T-8933", breed: "Landrace", gender: "Female", age: "1.5 yrs", weight: "145 kg", status: "Gilt", lastBreeding: "-", section: "Gilts Pen" },
];

export default function BreedingStock() {
  const [searchTerm, setSearchTerm] = useState("");
  const [pigs, setPigs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentPig, setCurrentPig] = useState<any>(null);
  
  // Form State
  const [formData, setFormData] = useState({
    pig_id: "", tag_number: "", breed: "", gender: "SOW", birth_date: "", age: 0, weight: 0, breeding_status: "Active", farm_section: ""
  });

  const fetchData = () => {
    setLoading(true);
    api.get('/breeding-stock')
      .then(res => setPigs(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSave = async () => {
    try {
      if (isEditOpen) {
        await api.put(`/breeding-stock/${currentPig.id}`, formData);
      } else {
        await api.post('/breeding-stock', formData);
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
      await api.delete(`/breeding-stock/${id}`);
      fetchData();
  toast.success('Record deleted.');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record.');
    }
  };

  const openEdit = (pig: any) => {
    setCurrentPig(pig);
    setFormData({
      pig_id: pig.pig_id || "", tag_number: pig.tag_number || "", breed: pig.breed || "", 
      gender: pig.gender || "SOW", birth_date: pig.birth_date ? pig.birth_date.substring(0, 10) : "", 
      age: pig.age || 0, weight: pig.weight || 0, breeding_status: pig.breeding_status || "Active", 
      farm_section: pig.farm_section || ""
    });
    setIsEditOpen(true);
  };

  const openAdd = () => {
    setFormData({ pig_id: "", tag_number: "", breed: "", gender: "SOW", birth_date: "", age: 0, weight: 0, breeding_status: "Active", farm_section: "" });
    setIsAddOpen(true);
  };

  const filteredStock = pigs.filter(pig => 
    pig.pig_id?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    pig.tag_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pig.breed?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Breeding Stock</h1>
        <Button onClick={openAdd}>
          <Plus className="mr-2 h-4 w-4" /> Add Animal
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Sows</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">285</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Boars</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">14</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pregnant Sows</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">142</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Replacement Gilts</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">38</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <CardTitle>Animal Directory</CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search ID, tag, breed..."
                  className="pl-8 w-[250px]"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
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
                  <TableHead>Pig ID</TableHead>
                  <TableHead>Tag Number</TableHead>
                  <TableHead>Breed</TableHead>
                  <TableHead>Gender</TableHead>
                  <TableHead>Age</TableHead>
                  <TableHead>Weight</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last Breeding</TableHead>
                  <TableHead>Section</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-4">Loading...</TableCell></TableRow>
                ) : filteredStock.map((pig) => (
                  <TableRow key={pig.id}>
                    <TableCell className="font-medium">{pig.pig_id}</TableCell>
                    <TableCell>{pig.tag_number}</TableCell>
                    <TableCell>{pig.breed}</TableCell>
                    <TableCell>{pig.gender}</TableCell>
                    <TableCell>{pig.age}</TableCell>
                    <TableCell>{pig.weight}</TableCell>
                    <TableCell>
                      <Badge variant={
                        pig.breeding_status === "Pregnant" ? "default" : 
                        pig.breeding_status === "Active" ? "default" :
                        pig.breeding_status === "Lactating" ? "secondary" : "outline"
                      }>
                        {pig.breeding_status}
                      </Badge>
                    </TableCell>
                    <TableCell>{pig.lastBreeding || '-'}</TableCell>
                    <TableCell>{pig.farm_section}</TableCell>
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
                          <DropdownMenuItem onClick={() => openEdit(pig)}><Edit className="mr-2 h-4 w-4"/> Edit Record</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => handleDelete(pig.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4"/> Delete</DropdownMenuItem>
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
            <DialogTitle>{isEditOpen ? 'Edit Animal Record' : 'Add New Animal'}</DialogTitle>
            <DialogDescription>Fill out the details for the breeding stock animal.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-4">
            <div className="space-y-2">
              <Label>Pig ID</Label>
              <Input value={formData.pig_id} onChange={(e) => setFormData({...formData, pig_id: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Tag Number</Label>
              <Input value={formData.tag_number} onChange={(e) => setFormData({...formData, tag_number: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Breed</Label>
              <Input value={formData.breed} onChange={(e) => setFormData({...formData, breed: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Gender</Label>
              <Select value={formData.gender} onValueChange={(v) => setFormData({...formData, gender: v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="SOW">Sow</SelectItem>
                  <SelectItem value="BOAR">Boar</SelectItem>
                  <SelectItem value="GILT">Gilt</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Birth Date</Label>
              <Input type="date" value={formData.birth_date} onChange={(e) => setFormData({...formData, birth_date: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Age (months)</Label>
              <Input type="number" value={formData.age} onChange={(e) => setFormData({...formData, age: Number(e.target.value)})} />
            </div>
            <div className="space-y-2">
              <Label>Weight (kg)</Label>
              <Input type="number" step="0.1" value={formData.weight} onChange={(e) => setFormData({...formData, weight: Number(e.target.value)})} />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={formData.breeding_status} onValueChange={(v) => setFormData({...formData, breeding_status: v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Pregnant">Pregnant</SelectItem>
                  <SelectItem value="Lactating">Lactating</SelectItem>
                  <SelectItem value="Open">Open</SelectItem>
                  <SelectItem value="Culled">Culled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 col-span-2">
              <Label>Farm Section</Label>
              <Input value={formData.farm_section} onChange={(e) => setFormData({...formData, farm_section: e.target.value})} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {setIsAddOpen(false); setIsEditOpen(false);}}>Cancel</Button>
            <Button onClick={handleSave}>Save Animal</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
