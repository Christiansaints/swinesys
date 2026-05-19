import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BadgeDollarSign, Search, Plus, Download, TrendingUp, ShoppingCart, Truck, FileText, Edit, Trash2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import api from '../services/api';
import { toast } from 'sonner';

const ITEMS_PER_PAGE = 8;

const paymentVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  "Paid": "default",
  "Pending": "secondary",
  "Partial": "outline",
  "Overdue": "destructive",
};

const deliveryVariant: Record<string, "default" | "secondary" | "outline"> = {
  "Delivered": "default",
  "Pending": "secondary",
  "In Transit": "outline",
};

export default function SalesRecord() {
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);
  const [viewInvoice, setViewInvoice] = useState<any | null>(null);

  const [form, setForm] = useState({ buyer_name: "", pig_id: "", category: "", quantity: 1, weight: 0, price_per_kg: 0, payment_status: "Pending", delivery_status: "Pending Pickup", sale_date: "", notes: "" });

  const fetchData = () => {
    setLoading(true);
    api.get('/sales')
      .then(res => setRecords(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSave = async () => {
    const total_amount = form.quantity * form.weight * form.price_per_kg;
    try {
      if (isEditOpen) {
        await api.put(`/sales/${currentRecord.id}`, { ...form, total_amount });
      } else {
        await api.post('/sales', { ...form, total_amount });
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
  toast.success(isEditOpen ? 'Record updated!' : 'Record added!');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to save sale record.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this record?')) return;
    try {
      await api.delete(`/sales/${id}`);
      fetchData();
  toast.success('Record deleted.');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record.');
    }
  };

  const openAdd = () => {
    setForm({ buyer_name: "", pig_id: "", category: "", quantity: 1, weight: 0, price_per_kg: 0, payment_status: "Pending", delivery_status: "Pending Pickup", sale_date: "", notes: "" });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      buyer_name: rec.buyer_name || "", 
      pig_id: rec.pig_id || "", 
      category: rec.category || "", 
      quantity: rec.quantity || 1, 
      weight: rec.weight || 0, 
      price_per_kg: rec.price_per_kg || 0, 
      payment_status: rec.payment_status || "Pending", 
      delivery_status: rec.delivery_status || "Pending Pickup", 
      sale_date: rec.sale_date ? rec.sale_date.substring(0, 10) : "", 
      notes: rec.notes || ""
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    (r.buyer_name?.toLowerCase().includes(search.toLowerCase()) || r.pig_id?.toLowerCase().includes(search.toLowerCase()) || r.category?.toLowerCase().includes(search.toLowerCase())) &&
    (paymentFilter === "all" || r.payment_status === paymentFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const totalRevenue = records.reduce((s, r) => s + Number(r.total_amount || 0), 0);
  const totalPigs = records.reduce((s, r) => s + Number(r.quantity || 0), 0);
  const pending = records.filter(r => r.payment_status !== "Paid").length;
  const delivered = records.filter(r => r.delivery_status === "Delivered").length;

  // Build monthly chart data from live records
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const salesChartData = months.map((month, i) => ({
    month,
    revenue: records
      .filter(r => r.sale_date && new Date(r.sale_date).getMonth() === i)
      .reduce((s, r) => s + Number(r.total_amount || 0), 0)
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Sales Record</h1>
          <p className="text-muted-foreground">Track pig sales, buyer information, and payment status</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><Download className="h-4 w-4 mr-2" />Export</Button>
          <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Sale</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Revenue</CardTitle><BadgeDollarSign className="h-4 w-4 text-green-600" /></CardHeader><CardContent><div className="text-2xl font-bold text-green-700">₱{totalRevenue.toLocaleString()}</div><p className="text-xs text-muted-foreground">All-time sales</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Pigs Sold</CardTitle><ShoppingCart className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{totalPigs}</div><p className="text-xs text-muted-foreground">Across {records.length} transactions</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Pending Payments</CardTitle><TrendingUp className="h-4 w-4 text-amber-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-amber-600">{pending}</div><p className="text-xs text-muted-foreground">Require collection follow-up</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Delivered</CardTitle><Truck className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{delivered}</div><p className="text-xs text-muted-foreground">Successfully delivered batches</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Monthly Sales Revenue</CardTitle><CardDescription>Revenue trend for the current year</CardDescription></CardHeader>
        <CardContent className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={salesChartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number) => `₱${v.toLocaleString()}`} />
              <Bar dataKey="revenue" fill="currentColor" radius={[4, 4, 0, 0]} className="fill-primary" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><BadgeDollarSign className="h-5 w-5" />Sales Transactions</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search buyer, pig, category..." className="pl-8 w-52" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
              <Select value={paymentFilter} onValueChange={v => { setPaymentFilter(v); setPage(1); }}>
                <SelectTrigger className="w-36"><SelectValue placeholder="Payment" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Payments</SelectItem>
                  <SelectItem value="Paid">Paid</SelectItem>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Partial">Partial</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sale ID</TableHead><TableHead>Buyer</TableHead><TableHead>Pig ID</TableHead>
                  <TableHead>Category</TableHead><TableHead>Qty</TableHead><TableHead>Weight (kg)</TableHead>
                  <TableHead>Price/kg</TableHead><TableHead>Total</TableHead>
                  <TableHead>Payment</TableHead><TableHead>Delivery</TableHead><TableHead>Date</TableHead><TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={12} className="text-center py-8">Loading...</TableCell></TableRow>
                ) : paginated.length === 0
                  ? <TableRow><TableCell colSpan={12} className="text-center text-muted-foreground py-8">No sales found.</TableCell></TableRow>
                  : paginated.map(r => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs font-medium">{r.id.substring(0,8)}</TableCell>
                      <TableCell className="font-medium">{r.buyer_name}</TableCell>
                      <TableCell><Badge variant="outline">{r.pig_id}</Badge></TableCell>
                      <TableCell className="text-sm">{r.category}</TableCell>
                      <TableCell>{r.quantity}</TableCell>
                      <TableCell>{r.weight}</TableCell>
                      <TableCell>₱{r.price_per_kg}</TableCell>
                      <TableCell className="font-semibold text-green-700">₱{Number(r.total_amount).toLocaleString()}</TableCell>
                      <TableCell><Badge variant={paymentVariant[r.payment_status]}>{r.payment_status}</Badge></TableCell>
                      <TableCell><Badge variant={deliveryVariant[r.delivery_status] ?? "outline"}>{r.delivery_status}</Badge></TableCell>
                      <TableCell>{new Date(r.sale_date).toLocaleDateString()}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setViewInvoice(r)}><FileText className="mr-2 h-4 w-4"/> Invoice</DropdownMenuItem>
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
          </div>
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-muted-foreground">Showing {paginated.length} of {filtered.length} records</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Invoice Dialog */}
      <Dialog open={!!viewInvoice} onOpenChange={() => setViewInvoice(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><FileText className="h-5 w-5" />Invoice — {viewInvoice?.id?.substring(0,8)}</DialogTitle></DialogHeader>
          {viewInvoice && (
            <div className="space-y-3 text-sm py-2">
              <div className="flex justify-between border-b pb-2"><span className="text-muted-foreground">Buyer</span><span className="font-semibold">{viewInvoice.buyer_name}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Pig ID</span><span>{viewInvoice.pig_id}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Category</span><span>{viewInvoice.category}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Quantity</span><span>{viewInvoice.quantity} head</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Weight</span><span>{viewInvoice.weight} kg</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Price / kg</span><span>₱{viewInvoice.price_per_kg}</span></div>
              <div className="flex justify-between border-t pt-2 font-bold text-base"><span>Total Amount</span><span className="text-green-700">₱{Number(viewInvoice.total_amount).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Payment Status</span><Badge variant={paymentVariant[viewInvoice.payment_status]}>{viewInvoice.payment_status}</Badge></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Delivery Status</span><Badge variant={deliveryVariant[viewInvoice.delivery_status] ?? "outline"}>{viewInvoice.delivery_status}</Badge></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Sale Date</span><span>{new Date(viewInvoice.sale_date).toLocaleDateString()}</span></div>
              {viewInvoice.notes && <div className="text-xs text-muted-foreground border-t pt-2">Notes: {viewInvoice.notes}</div>}
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setViewInvoice(null)}>Close</Button><Button>Print Invoice</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Sale Dialog */}
      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => {
        if (!open) { setIsAddOpen(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Sale Record' : 'Add Sale Record'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            {([ 
              ["buyer_name","Buyer Name", "text"], 
              ["pig_id","Pig ID", "text"], 
              ["category","Category", "text"], 
              ["quantity","Quantity", "number"], 
              ["weight","Total Weight (kg)", "number"], 
              ["price_per_kg","Price Per KG (₱)", "number"], 
              ["sale_date","Sale Date", "date"], 
              ["payment_status","Payment Status", "text"], 
              ["delivery_status","Delivery Status", "text"], 
              ["notes","Notes", "text"] 
            ] as [string,string,string][]).map(([key, label, type]) => (
              <div key={key} className={key === "notes" ? "col-span-2" : ""}>
                <Label className="text-xs font-medium">{label}</Label>
                {key === "payment_status" ? (
                  <Select value={(form as any)[key]} onValueChange={v => setForm(f => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Paid">Paid</SelectItem>
                      <SelectItem value="Pending">Pending</SelectItem>
                      <SelectItem value="Partial">Partial</SelectItem>
                    </SelectContent>
                  </Select>
                ) : key === "delivery_status" ? (
                  <Select value={(form as any)[key]} onValueChange={v => setForm(f => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Delivered">Delivered</SelectItem>
                      <SelectItem value="Pending Pickup">Pending Pickup</SelectItem>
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
            <Button onClick={handleSave}>Save Sale</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
