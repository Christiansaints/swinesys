import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Edit, Trash2 } from "lucide-react";
import api, { submitFarmEntry } from '../services/api';
import { toast } from 'sonner';

export default function Survey() {
  const [surveys, setSurveys] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentSurvey, setCurrentSurvey] = useState<any>(null);
  
  const [form, setForm] = useState({
    title: "",
    description: "",
    survey_type: "general",
    status: "ACTIVE",
    target_audience: "",
    start_date: "",
    end_date: ""
  });

  const fetchSurveys = () => {
    setLoading(true);
    api.get('/surveys')
      .then((res) => setSurveys(res.data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchSurveys();
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const openAdd = () => {
    setForm({
      title: "",
      description: "",
      survey_type: "general",
      status: "ACTIVE",
      target_audience: "",
      start_date: "",
      end_date: ""
    });
    setIsAddOpen(true);
  };

  const openEdit = (survey: any) => {
    setCurrentSurvey(survey);
    setForm({
      title: survey.title || "",
      description: survey.description || "",
      survey_type: survey.survey_type || "general",
      status: survey.status || "ACTIVE",
      target_audience: survey.target_audience || "",
      start_date: survey.start_date ? survey.start_date.substring(0, 10) : "",
      end_date: survey.end_date ? survey.end_date.substring(0, 10) : ""
    });
    setIsEditOpen(true);
  };

  const handleSave = async () => {
    try {
      if (isEditOpen && currentSurvey) {
        await api.put(`/surveys/${currentSurvey.id}`, form);
        toast.success("Survey updated");
      } else {
        if (!await submitFarmEntry('/surveys', form)) { setIsAddOpen(false); return; }
        toast.success("Survey created");
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchSurveys();
    } catch (err) {
      console.error(err);
      toast.error("Failed to save survey");
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure?")) return;
    try {
      await api.delete(`/surveys/${id}`);
      toast.success("Survey deleted");
      fetchSurveys();
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete survey");
    }
  };

  // Replace string function with correct typing for c
  const formatText = (text: string) => {
    return text.replace(/_/g, (c: string) => " ");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold tracking-tight">Surveys</h1>
        <Button onClick={openAdd}><Plus className="h-4 w-4 mr-2" /> Add Survey</Button>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>Survey List</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={4} className="text-center py-8">Loading...</TableCell></TableRow>
              ) : surveys.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center py-8">No surveys found.</TableCell></TableRow>
              ) : (
                surveys.map(s => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.title}</TableCell>
                    <TableCell>{formatText(s.survey_type)}</TableCell>
                    <TableCell>{s.status}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(s)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => handleDelete(s.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => { if (!open) { setIsAddOpen(false); setIsEditOpen(false); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{isEditOpen ? "Edit Survey" : "Add Survey"}</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Title</Label>
              <Input name="title" value={form.title} onChange={handleInputChange} />
            </div>
            <div className="grid gap-2">
              <Label>Description</Label>
              <textarea 
                name="description" 
                value={form.description} 
                onChange={handleInputChange}
                className="flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <div className="grid gap-2">
              <Label>Survey Type</Label>
              <Input name="survey_type" value={form.survey_type} onChange={handleInputChange} />
            </div>
            <div className="grid gap-2">
              <Label>Status</Label>
              <select 
                name="status" 
                value={form.status} 
                onChange={handleInputChange}
                className="flex h-10 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label>Target Audience</Label>
              <Input name="target_audience" value={form.target_audience} onChange={handleInputChange} />
            </div>
            <div className="grid gap-2">
              <Label>Start Date</Label>
              <Input type="date" name="start_date" value={form.start_date} onChange={handleInputChange} />
            </div>
            <div className="grid gap-2">
              <Label>End Date</Label>
              <Input type="date" name="end_date" value={form.end_date} onChange={handleInputChange} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }}>Cancel</Button>
            <Button onClick={handleSave}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
