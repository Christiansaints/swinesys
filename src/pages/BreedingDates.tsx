import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CalendarDays, Save } from "lucide-react";
import { toast } from 'sonner';
import api from '../services/api';
import { parseBreedingCycles, parseBreedingDays } from '@/lib/breedingConfig';

export default function BreedingDates() {
  const [cycles, setCycles] = useState(() => parseBreedingCycles(null));

  useEffect(() => {
    api.get('/settings')
      .then(res => setCycles(parseBreedingCycles(res.data?.breedingCycleConfig)))
      .catch(() => {});
  }, []);

  const handleChange = (id: string, value: string) => {
    // Allow only numeric input or empty string
    if (value !== '' && !/^\d+$/.test(value)) {
      return;
    }

    setCycles(prev =>
      prev.map(c => c.id === id ? { ...c, days: value } : c)
    );
  };

  const handleSave = async () => {
    // Ensure no empty fields before saving
    if (cycles.some(c => parseBreedingDays(c.days) === undefined)) {
      toast.error("Enter a valid whole number of days for every stage.");
      return;
    }

    try {
      await api.put('/settings', { breedingCycleConfig: JSON.stringify(cycles) });
      toast.success("Breeding cycle configuration saved successfully!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save breeding cycle configuration.");
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Breeding Dates Configuration</h1>
          <p className="text-muted-foreground">Manage standard durations for breeding cycles</p>
        </div>
        <Button onClick={handleSave} className="gap-2">
          <Save className="h-4 w-4" /> Save Configuration
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5" /> Breeding Cycle Standards
          </CardTitle>
          <CardDescription>Configure the default number of days for various stages of the breeding cycle.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[60%]">Breeding Cycle</TableHead>
                  <TableHead className="w-[40%]">No. of days</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cycles.map((cycle) => (
                  <TableRow key={cycle.id}>
                    <TableCell className="font-medium text-sm">
                      {cycle.label}
                    </TableCell>
                    <TableCell>
                      <Input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={cycle.days}
                        onChange={(e) => handleChange(cycle.id, e.target.value)}
                        className="max-w-[150px]"
                        placeholder={cycle.defaultVal}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
