import React, { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Search, Filter } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import api, { submitFarmEntry } from "../services/api";
import { toast } from "sonner";
import { PigListSection } from "@/components/breeding/PigListSection";
import { StatCards } from "@/components/StatCards";
import { staffPrimaryBtn, staffFormGrid, staffDialogFooter } from "@/lib/staffMobile";
import { cn } from "@/lib/utils";
import { PIG_GENDER_OPTIONS } from "@/lib/pigGender";
import { useFarmDataRefresh } from "@/hooks/useFarmDataRefresh";
import {
  computeBreedingStockStats,
  partitionBreedingStockByCategory,
} from "@/lib/breedingStockStats";

const BREEDING_STATUS_OPTIONS = [
  "Active",
  "Pregnant",
  "Lactating",
  "Open",
  "Gilt",
  "Resting",
] as const;

export default function BreedingStock() {
  const [searchTerm, setSearchTerm] = useState(() => new URLSearchParams(window.location.search).get("q") ?? "");
  const [pigs, setPigs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentPig, setCurrentPig] = useState<any>(null);

  const [formData, setFormData] = useState({
    breed: "",
    gender: "SOW",
    birth_date: "",
    age: "" as number | string,
    weight: "" as number | string,
    breeding_status: "Active",
    farm_section: "",
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get("/breeding-stock");
      setPigs(res.data);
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

  const stats = useMemo(() => computeBreedingStockStats(pigs), [pigs]);

  const q = searchTerm.trim().toLowerCase();
  const filteredStock = useMemo(
    () =>
      q
        ? pigs.filter(
            (pig) =>
              pig.pig_id?.toLowerCase().includes(q) ||
              pig.tag_number?.toLowerCase().includes(q) ||
              pig.breed?.toLowerCase().includes(q) ||
              pig.farm_section?.toLowerCase().includes(q) ||
              pig.gender?.toLowerCase().includes(q) ||
              pig.breeding_status?.toLowerCase().includes(q)
          )
        : pigs,
    [pigs, q]
  );

  const { sows, gilts, boars, other } = useMemo(
    () => partitionBreedingStockByCategory(filteredStock),
    [filteredStock]
  );

  const handleSave = async () => {
    try {
      const payload = {
        ...formData,
        age: formData.age === "" ? null : Number(formData.age),
        weight: formData.weight === "" ? null : Number(formData.weight),
        birth_date: formData.birth_date === "" ? new Date().toISOString() : formData.birth_date,
      };
      if (isEditOpen) {
        await api.put(`/breeding-stock/${currentPig.id}`, payload);
        toast.success("Record updated!");
      } else {
        const response = await submitFarmEntry<{ pig_id: string }>("/breeding-stock", payload);
        if (response) toast.success(`Animal added with Pig ID ${response.data.pig_id}.`);
        else { setIsAddOpen(false); return; }
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      setSearchTerm("");
      await fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error(
        "Failed to save record: " +
          (err.response?.data?.details || err.response?.data?.error || err.message)
      );
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this record?")) return;
    try {
      await api.delete(`/breeding-stock/${id}`);
      await fetchData();
      toast.success("Record deleted.");
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete record.");
    }
  };

  const openEdit = (pig: any) => {
    setCurrentPig(pig);
    setFormData({
      breed: pig.breed || "",
      gender: pig.gender || "SOW",
      birth_date: pig.birth_date ? pig.birth_date.substring(0, 10) : "",
      age: pig.age || 0,
      weight: pig.weight || 0,
      breeding_status: pig.breeding_status || "Active",
      farm_section: pig.farm_section || "",
    });
    setIsEditOpen(true);
  };

  const openAdd = () => {
    setFormData({
      breed: "",
      gender: "SOW",
      birth_date: "",
      age: "",
      weight: "",
      breeding_status: "Active",
      farm_section: "",
    });
    setIsAddOpen(true);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Breeding Stock</h1>
        <Button onClick={openAdd} className={staffPrimaryBtn}>
          <Plus className="mr-2 h-4 w-4" /> Add Animal
        </Button>
      </div>

      <StatCards
        items={[
          { label: "Total Sows", value: stats.totalSows, hint: "Adult females (SOW)" },
          { label: "Total Boars", value: stats.totalBoars, hint: "Breeding males" },
          {
            label: "Pregnant Sows",
            value: stats.pregnantSows,
            valueClassName: "text-primary",
            hint: "Females marked pregnant",
          },
          { label: "Replacement Gilts", value: stats.replacementGilts, hint: "GILT or gilt status" },
        ]}
      />

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <CardTitle>Animal Directory</CardTitle>
            <div className="flex w-full sm:w-auto items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search ID, tag, breed..."
                  className="pl-8 w-full sm:w-[250px]"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <Button variant="outline" size="icon" className="shrink-0">
                <Filter className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-8">
            {q ? (
              <PigListSection
                title="Search Results"
                pigs={filteredStock}
                loading={loading}
                emptyMessage="No matching records found."
                onEdit={openEdit}
                onDelete={handleDelete}
              />
            ) : (
              <>
                <PigListSection
                  title="Sows"
                  pigs={sows}
                  loading={loading}
                  emptyMessage="No sows recorded yet."
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
                <PigListSection
                  title="Replacement Gilts"
                  pigs={gilts}
                  loading={loading}
                  emptyMessage="No replacement gilts recorded yet."
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
                <PigListSection
                  title="Boars"
                  pigs={boars}
                  loading={loading}
                  emptyMessage="No boars recorded yet."
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
                {other.length > 0 ? (
                  <PigListSection
                    title="Other"
                    pigs={other}
                    loading={loading}
                    emptyMessage="No other animals."
                    onEdit={openEdit}
                    onDelete={handleDelete}
                  />
                ) : null}
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={isAddOpen || isEditOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsAddOpen(false);
            setIsEditOpen(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>{isEditOpen ? "Edit Animal Record" : "Add New Animal"}</DialogTitle>
            <DialogDescription>Fill out the details for the breeding stock animal.</DialogDescription>
          </DialogHeader>
          <div className={cn(staffFormGrid, "py-4")}>
            <div className="space-y-2">
              <Label htmlFor="breeding-pig-id">Pig ID</Label>
              <Input
                id="breeding-pig-id"
                value={isEditOpen ? currentPig?.pig_id ?? "" : ""}
                placeholder="Generated when saved"
                readOnly
              />
            </div>
            <div className="space-y-2">
              <Label>Gender</Label>
              <Select
                value={formData.gender}
                onValueChange={(v) => setFormData({ ...formData, gender: v })}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  {PIG_GENDER_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Breed</Label>
              <Input
                value={formData.breed}
                onChange={(e) => setFormData({ ...formData, breed: e.target.value })}
                placeholder="e.g. Large White, Landrace"
              />
            </div>
            <div className="space-y-2">
              <Label>Birth Date</Label>
              <Input
                type="date"
                value={formData.birth_date}
                onChange={(e) => {
                  const birth = e.target.value;
                  const ageMonths = birth
                    ? Math.floor(
                        (Date.now() - new Date(birth).getTime()) / (1000 * 60 * 60 * 24 * 30.44)
                      )
                    : 0;
                  setFormData({ ...formData, birth_date: birth, age: ageMonths });
                }}
              />
            </div>
            <div className="space-y-2">
              <Label>Weight (kg)</Label>
              <Input
                type="number"
                step="0.1"
                value={formData.weight}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    weight: e.target.value === "" ? "" : Number(e.target.value),
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={formData.breeding_status}
                onValueChange={(v) => setFormData({ ...formData, breeding_status: v })}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Breeding status" />
                </SelectTrigger>
                <SelectContent>
                  {BREEDING_STATUS_OPTIONS.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Farm Section</Label>
              <Input
                value={formData.farm_section}
                onChange={(e) => setFormData({ ...formData, farm_section: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter className={staffDialogFooter}>
            <Button
              variant="outline"
              className={staffPrimaryBtn}
              onClick={() => {
                setIsAddOpen(false);
                setIsEditOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button className={staffPrimaryBtn} onClick={handleSave}>
              Save Animal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
