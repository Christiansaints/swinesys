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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import api, { submitFarmEntry } from '../services/api';
import { toast } from 'sonner';
import { staffPrimaryBtn, staffDialogFooter } from '@/lib/staffMobile';
import { useBreedingConfig } from '@/hooks/useBreedingConfig';
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';

const ITEMS_PER_PAGE = 5;

export default function FarrowRecords() {
  const [farrowRecords, setFarrowRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [complicationFilter, setComplicationFilter] = useState("all");
  const [page, setPage] = useState(1);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);

  // Breeding cycle standards — synced from backend Breeding Dates config
  const breedingConfig = useBreedingConfig();
  const weaningDays = breedingConfig.weaning;

  // Form State
  const [formData, setFormData] = useState({
    sow_id: "",
    mating_id: "",
    litter_id: "",
    boar_id: "",
    farrow_date: "",
    total_born: "" as number | string,
    born_alive: "" as number | string,
    stillborn: "" as number | string,
    weak_piglets: "" as number | string,
    male_piglets: "" as number | string,
    female_piglets: "" as number | string,
    mortality: "" as number | string,
    total_left: "" as number | string,
    weaning_due_date: "",
    complications: "None",
    notes: ""
  });

  // Fetch mating records for auto‑populate sow selector
  const [matingOptions, setMatingOptions] = useState<any[]>([]);

  const fetchMatingOptions = () => {
    void api.get('/mating')
      .then(res => setMatingOptions(res.data))
      .catch(console.error);
  };
  useEffect(fetchMatingOptions, []);


  // Synchronize Mortality (Piglet History Quantity = Total Born - Still Alive/Born Alive) and Total Left
  useEffect(() => {
    if (formData.total_born !== "" && formData.born_alive !== "") {
      const born = Number(formData.total_born) || 0;
      const alive = Number(formData.born_alive) || 0;
      const calcMortality = Math.max(0, born - alive);
      setFormData(prev => ({
        ...prev,
        mortality: calcMortality,
        total_left: alive
      }));
    } else if (formData.total_born !== "") {
      const born = Number(formData.total_born) || 0;
      const mort = Number(formData.mortality) || 0;
      setFormData(prev => ({
        ...prev,
        total_left: Math.max(0, born - mort)
      }));
    }
  }, [formData.total_born, formData.born_alive]);

  // Sync total_left if mortality is manually adjusted without born_alive
  useEffect(() => {
    if (formData.total_born !== "" && formData.born_alive === "") {
      const born = Number(formData.total_born) || 0;
      const mort = Number(formData.mortality) || 0;
      setFormData(prev => ({
        ...prev,
        total_left: Math.max(0, born - mort)
      }));
    }
  }, [formData.mortality]);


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
  useFarmDataRefresh(() => { fetchData(); fetchMatingOptions(); });

  const handleSave = async () => {
    if (!formData.sow_id) {
      toast.error('Please select a sow from the dropdown before saving.');
      return;
    }
    try {
      const payload = {
        ...formData,
        total_born: formData.total_born === "" ? 0 : Number(formData.total_born),
        born_alive: formData.born_alive === "" ? 0 : Number(formData.born_alive),
        stillborn: formData.stillborn === "" ? 0 : Number(formData.stillborn),
        weak_piglets: formData.weak_piglets === "" ? 0 : Number(formData.weak_piglets),
        male_piglets: formData.male_piglets === "" ? 0 : Number(formData.male_piglets),
        female_piglets: formData.female_piglets === "" ? 0 : Number(formData.female_piglets),
        mortality: formData.mortality === "" ? 0 : Number(formData.mortality),
        total_left: formData.total_left === "" ? 0 : Number(formData.total_left),
        farrow_date: formData.farrow_date === "" ? new Date().toISOString() : formData.farrow_date,
        weaning_due_date: formData.weaning_due_date === "" ? null : formData.weaning_due_date,
      };
      if (isEditOpen) {
        await api.put(`/farrow/${currentRecord.id}`, payload);
      } else {
        if (!await submitFarmEntry('/farrow', payload)) {
          setIsAddOpen(false);
          return;
        }
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
      toast.success(isEditOpen ? 'Record updated!' : 'Record added!');
    } catch (err: any) {
      console.error(err);
      const msg = err?.response?.data?.error || 'Failed to save record.';
      toast.error(msg);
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
    setFormData({
      sow_id: "",
      mating_id: "",
      litter_id: "",
      boar_id: "",
      farrow_date: "",
      total_born: "",
      born_alive: "",
      stillborn: "",
      weak_piglets: "",
      male_piglets: "",
      female_piglets: "",
      mortality: "",
      total_left: "",
      weaning_due_date: "",
      complications: "None",
      notes: ""
    });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setFormData({
      sow_id: rec.sow_id || "",
      mating_id: rec.mating_id || "",
      litter_id: rec.litter_id || "",
      boar_id: rec.boar_id || "",
      farrow_date: rec.farrow_date ? rec.farrow_date.substring(0, 10) : "",
      total_born: rec.total_born || 0,
      born_alive: rec.born_alive || 0,
      stillborn: rec.stillborn || 0,
      weak_piglets: rec.weak_piglets || 0,
      male_piglets: rec.male_piglets || 0,
      female_piglets: rec.female_piglets || 0,
      mortality: rec.mortality || 0,
      total_left: rec.total_left || 0,
      weaning_due_date: rec.weaning_due_date ? rec.weaning_due_date.substring(0, 10) : "",
      complications: rec.complications || "None",
      notes: rec.notes || "",
    });
    setIsEditOpen(true);
  };

  const filtered = farrowRecords.filter(r =>
    (r.sow_id?.toLowerCase().includes(search.toLowerCase()) || r.litter_id?.toLowerCase().includes(search.toLowerCase())) &&
    (complicationFilter === "all" ||
      (complicationFilter === "none" && r.complications === "None") ||
      (complicationFilter === "has" && r.complications !== "None"))
  );

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const totalBorn = farrowRecords.reduce((sum, r) => sum + r.total_born, 0);
  const totalAlive = farrowRecords.reduce((sum, r) => sum + r.born_alive, 0);
  const aliveRate = totalBorn > 0 ? ((totalAlive / totalBorn) * 100).toFixed(1) : "0.0";
  const totalStillborn = farrowRecords.reduce((sum, r) => sum + r.stillborn, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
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
            <div className="text-2xl font-bold">{farrowRecords.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Avg. Born Alive</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{aliveRate}%</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Stillborn Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{totalBorn > 0 ? ((totalStillborn / totalBorn) * 100).toFixed(1) : "0.0"}%</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Piglets Born (YTD)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalBorn}</div>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <CardTitle>Farrowing Log</CardTitle>
            <div className="flex w-full sm:w-auto items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search ID, sow, litter..."
                  className="pl-8 w-full sm:w-[250px]"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Button variant="outline" size="icon" className="shrink-0">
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
                  <TableHead>Date Farrowed</TableHead>
                  <TableHead>Litter ID</TableHead>
                  <TableHead>Boar ID</TableHead>
                  <TableHead>Sow ID</TableHead>
                  <TableHead className="text-center">No. Born</TableHead>
                  <TableHead className="text-center">Males</TableHead>
                  <TableHead className="text-center">Females</TableHead>
                  <TableHead className="text-center">Mortality</TableHead>
                  <TableHead className="text-center">Total Left</TableHead>
                  <TableHead>Weaning Due Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-8">Loading...</TableCell>
                  </TableRow>
                ) : paginated.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center text-muted-foreground py-8">No records found.</TableCell>
                  </TableRow>
                ) : (
                  paginated.map((record) => (
                    <TableRow key={record.id}>
                      <TableCell>{record.farrow_date ? new Date(record.farrow_date).toLocaleDateString() : "-"}</TableCell>
                      <TableCell className="font-semibold text-xs font-mono">{record.litter_id || "-"}</TableCell>
                      <TableCell className="font-mono text-xs">{record.boar_id || "-"}</TableCell>
                      <TableCell>{record.sow?.pig_id || record.sow_id || "-"}</TableCell>
                      <TableCell className="text-center font-bold">{record.total_born}</TableCell>
                      <TableCell className="text-center">{record.male_piglets}</TableCell>
                      <TableCell className="text-center">{record.female_piglets}</TableCell>
                      <TableCell className="text-center">
                        {record.mortality > 0 ? (
                          <Badge variant="destructive">{record.mortality}</Badge>
                        ) : (
                          <span>0</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-semibold text-green-700">{record.total_left}</TableCell>
                      <TableCell>{record.weaning_due_date ? new Date(record.weaning_due_date).toLocaleDateString() : "-"}</TableCell>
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
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => { if (!open) { setIsAddOpen(false); setIsEditOpen(false); } }}>
        <DialogContent className="w-full sm:max-w-[700px]">
          <DialogHeader>
            <DialogTitle>{isEditOpen ? 'Edit Farrow Record' : 'Add New Farrow Record'}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 py-4">
            <div className="space-y-2">
              <Label>Sow (Pregnant)</Label>
              <Select
                value={formData.mating_id}
                disabled={isEditOpen}
                onValueChange={val => {
                  const rec = matingOptions.find(o => o.id === val);
                  if (rec) {
                    setFormData(prev => ({
                      ...prev,
                      sow_id: rec.sow_id || "",
                      boar_id: rec.boar?.pig_id || rec.boar_id || "",
                      mating_id: rec.id || "",
                      farrow_date: rec.expected_farrow_date?.slice(0, 10) || prev.farrow_date,
                    }));
                  }
                }}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Select sow" />
                </SelectTrigger>
                <SelectContent>
                  {matingOptions
                    .filter(r => {
                      const status = (r.pregnancy_status || "").trim().toLowerCase();
                      // Match any pregnancy status that means the sow could farrow
                      return ["pregnant", "confirmed"].includes(status);
                    })
                    .map(r => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.sow?.pig_id ?? r.sow_id} — {r.boar?.pig_id ?? r.boar_id}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Litter ID</Label>
              <Input value={formData.litter_id} onChange={(e) => setFormData({ ...formData, litter_id: e.target.value })} placeholder="e.g. L-2026-001" />
            </div>
            <div className="space-y-2">
              <Label>Boar ID</Label>
              <Input value={formData.boar_id} onChange={(e) => setFormData({ ...formData, boar_id: e.target.value })} placeholder="e.g. BOAR-55" />
            </div>
            <div className="space-y-2">
              <Label>Date Farrowed</Label>
              <Input type="date" value={formData.farrow_date} onChange={(e) => setFormData({ ...formData, farrow_date: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>No. Born</Label>
              <Input type="number" value={formData.total_born} onChange={(e) => setFormData({ ...formData, total_born: e.target.value === "" ? "" : Number(e.target.value) })} />
            </div>
            <div className="space-y-2">
              <Label>Born Alive</Label>
              <Input type="number" value={formData.born_alive} onChange={(e) => setFormData({ ...formData, born_alive: e.target.value === "" ? "" : Number(e.target.value) })} />
            </div>
            <div className="space-y-2">
              <Label>Stillborn</Label>
              <Input type="number" value={formData.stillborn} onChange={(e) => setFormData({ ...formData, stillborn: e.target.value === "" ? "" : Number(e.target.value) })} />
            </div>
            <div className="space-y-2">
              <Label>Weak Piglets</Label>
              <Input type="number" value={formData.weak_piglets} onChange={(e) => setFormData({ ...formData, weak_piglets: e.target.value === "" ? "" : Number(e.target.value) })} />
            </div>
            <div className="space-y-2">
              <Label>Male Piglets (Males)</Label>
              <Input type="number" value={formData.male_piglets} onChange={(e) => setFormData({ ...formData, male_piglets: e.target.value === "" ? "" : Number(e.target.value) })} />
            </div>
            <div className="space-y-2">
              <Label>Female Piglets (Females)</Label>
              <Input type="number" value={formData.female_piglets} onChange={(e) => setFormData({ ...formData, female_piglets: e.target.value === "" ? "" : Number(e.target.value) })} />
            </div>
            <div className="space-y-2">
              <Label>Mortality</Label>
              <Input type="number" value={formData.mortality} onChange={(e) => setFormData({ ...formData, mortality: e.target.value === "" ? "" : Number(e.target.value) })} />
            </div>
            <div className="space-y-2">
              <Label>Total Left</Label>
              <Input type="number" value={formData.total_left} readOnly className="bg-muted text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <Label>Weaning Due Date</Label>
              <Input type="date" value={formData.weaning_due_date} onChange={(e) => setFormData({ ...formData, weaning_due_date: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Complications</Label>
              <Input value={formData.complications} onChange={(e) => setFormData({ ...formData, complications: e.target.value })} />
            </div>
            <div className="space-y-2 col-span-full">
              <Label>Notes</Label>
              <Input value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} />
            </div>
          </div>
          <DialogFooter className={staffDialogFooter}>
            <Button variant="outline" className={staffPrimaryBtn} onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }}>Cancel</Button>
            <Button className={staffPrimaryBtn} onClick={handleSave}>Save Record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
