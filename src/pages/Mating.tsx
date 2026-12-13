import React, { useState, useMemo } from "react";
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
import api, { submitFarmEntry } from '../services/api';
import { toast } from 'sonner';
import { MatingMobileList } from '@/components/staff/MatingMobileList';
import { staffPrimaryBtn, staffFormGrid, staffDialogFooter } from '@/lib/staffMobile';
import { cn } from '@/lib/utils';
import { matingBoarLabel, matingSowLabel } from '@/lib/recordDisplay';
import { useBreedingStockList } from '@/hooks/useBreedingStockList';
import { isFemalePig, isMalePig } from '@/lib/pigGender';
import { computeMatingStats } from '@/lib/matingStats';
import { StatCards } from '@/components/StatCards';
import { useBreedingConfig } from '@/hooks/useBreedingConfig';
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import { addBreedingDays } from '@/lib/breedingConfig';


const formatDateLong = (dateStr: string | null | undefined) => {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

export default function Mating() {
  const { pigs: breedingPigs } = useBreedingStockList();
  const sows = breedingPigs.filter((p) => isFemalePig(p.gender));
  const boars = breedingPigs.filter((p) => isMalePig(p.gender));
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Breeding cycle standards — synced from backend Breeding Dates config
  const breedingConfig = useBreedingConfig();

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);

  // Form State
  const [formData, setFormData] = useState({
    sow_id: "", boar_id: "", heat_date: "", mating_date: "", 
    technician: "", expected_farrow_date: "", pregnancy_status: "Pending", notes: ""
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/mating');
      setRecords(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchData();
  }, []);
  useFarmDataRefresh(fetchData);

  const handleSave = async () => {
    if (!formData.sow_id || !formData.boar_id) {
      toast.error('Please select both a sow and a boar.');
      return;
    }
    const payload = {
      ...formData,
      heat_date: formData.heat_date === "" ? null : formData.heat_date,
      mating_date: formData.mating_date === "" ? new Date().toISOString().slice(0, 10) : formData.mating_date,
      expected_farrow_date: formData.expected_farrow_date === "" ? null : formData.expected_farrow_date,
    };
    try {
      if (isEditOpen) {
        await api.put(`/mating/${currentRecord.id}`, payload);
      } else {
        if (!await submitFarmEntry('/mating', payload)) {
          setIsAddOpen(false);
          return;
        }
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      setSearch("");
      await fetchData();
      toast.success(isEditOpen ? 'Record updated!' : 'Record added!');
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.error || 'Failed to save mating record.');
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
    const today = new Date();
    const testDate = addBreedingDays(today, breedingConfig.pregnancyCheck, 50);
    const farrowDate = addBreedingDays(today, breedingConfig.gestation, 114);

    setFormData({
      sow_id: "",
      boar_id: "",
      heat_date: testDate.toISOString().slice(0, 10),
      mating_date: today.toISOString().slice(0, 10),
      technician: "",
      expected_farrow_date: farrowDate.toISOString().slice(0, 10),
      pregnancy_status: "Pending",
      notes: "",
    });
    setIsAddOpen(true);
  };

  const handleMatingDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const date = new Date(val);
    if (Number.isFinite(date.getTime())) {
      const testDate = addBreedingDays(date, breedingConfig.pregnancyCheck, 50);
      const farrowDate = addBreedingDays(date, breedingConfig.gestation, 114);
      setFormData({
        ...formData,
        mating_date: val,
        heat_date: testDate.toISOString().slice(0, 10),
        expected_farrow_date: farrowDate.toISOString().slice(0, 10),
      });
    } else {
      setFormData({ ...formData, mating_date: val });
    }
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

  const q = search.toLowerCase();
  const filteredRecords = records.filter(
    (r) =>
      matingSowLabel(r).toLowerCase().includes(q) ||
      matingBoarLabel(r).toLowerCase().includes(q) ||
      (r.pregnancy_status ?? "").toLowerCase().includes(q)
  );

  const matingStats = useMemo(() => computeMatingStats(records), [records]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Mating Records</h1>
        <Button onClick={openAdd} className={staffPrimaryBtn}>
          <Plus className="mr-2 h-4 w-4" /> Add Mating Record
        </Button>
      </div>

      <StatCards
        items={[
          {
            label: "Total Matings (This Month)",
            value: matingStats.matingsThisMonth,
            hint: "Mating date in current month",
          },
          {
            label: "Conception Rate",
            value: `${matingStats.conceptionRate}%`,
            valueClassName: "text-primary",
            hint: "Confirmed or farrowed vs all records",
          },
          {
            label: "Pending Checks",
            value: matingStats.pendingChecks,
            hint: "Pregnancy status pending",
          },
          {
            label: "Expected Farrows (Next 30 Days)",
            value: matingStats.expectedFarrows30,
            hint: "Due within 30 days",
          },
        ]}
      />

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <CardTitle>Mating History</CardTitle>
            <div className="flex w-full sm:w-auto items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search records, sow, boar..."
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
          <MatingMobileList
            records={filteredRecords}
            loading={loading}
            onEdit={openEdit}
            onDelete={handleDelete}
          />
          <div className="hidden md:block rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mating Date</TableHead>
                  <TableHead>Sow ID</TableHead>
                  <TableHead>Boar ID</TableHead>
                  <TableHead>Breed Combo</TableHead>
                  <TableHead>Test Date</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Expected Date of Delivery</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-4">Loading...</TableCell></TableRow>
                ) : filteredRecords.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell>{formatDateLong(record.mating_date)}</TableCell>
                    <TableCell>{matingSowLabel(record)}</TableCell>
                    <TableCell>{matingBoarLabel(record)}</TableCell>
                    <TableCell>N/A</TableCell>
                    <TableCell>{formatDateLong(record.heat_date)}</TableCell>
                    <TableCell>
                      <Badge variant={
                        (record.pregnancy_status === "Pregnant" || record.pregnancy_status === "Confirmed") ? "default" : 
                        record.pregnancy_status === "Farrowed" ? "secondary" : 
                        (record.pregnancy_status === "Not Pregnant" || record.pregnancy_status === "Failed") ? "destructive" : "outline"
                      }>
                        {record.pregnancy_status}
                      </Badge>
                    </TableCell>
                    <TableCell className="flex items-center gap-2">
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                      {formatDateLong(record.expected_farrow_date)}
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
          <div className={cn(staffFormGrid, "py-4")}>
            <div className="space-y-2">
              <Label>Sow *</Label>
              <Select value={formData.sow_id} onValueChange={(v) => setFormData({ ...formData, sow_id: v })}>
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Select sow" />
                </SelectTrigger>
                <SelectContent>
                  {sows.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.pig_id} — {p.breed}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Boar *</Label>
              <Select value={formData.boar_id} onValueChange={(v) => setFormData({ ...formData, boar_id: v })}>
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Select boar" />
                </SelectTrigger>
                <SelectContent>
                  {boars.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.pig_id} — {p.breed}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Test Date</Label>
              <Input disabled value={formatDateLong(formData.heat_date)} className="bg-muted text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <Label>Mating Date</Label>
              <Input type="date" value={formData.mating_date} onChange={handleMatingDateChange} />
            </div>
            <div className="space-y-2">
              <Label>Expected Date of Delivery</Label>
              <Input disabled value={formatDateLong(formData.expected_farrow_date)} className="bg-muted text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <Label>Technician</Label>
              <Input value={formData.technician} onChange={(e) => setFormData({...formData, technician: e.target.value})} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Result</Label>
              <Select value={formData.pregnancy_status} onValueChange={(v) => setFormData({ ...formData, pregnancy_status: v })}>
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Select Result" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Pregnant">Pregnant</SelectItem>
                  <SelectItem value="Not Pregnant">Not Pregnant</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Notes</Label>
              <Input value={formData.notes} onChange={(e) => setFormData({...formData, notes: e.target.value})} />
            </div>
          </div>
          <DialogFooter className={staffDialogFooter}>
            <Button variant="outline" className={staffPrimaryBtn} onClick={() => {setIsAddOpen(false); setIsEditOpen(false);}}>Cancel</Button>
            <Button className={staffPrimaryBtn} onClick={handleSave}>Save Record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
