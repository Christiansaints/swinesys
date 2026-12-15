import React, { useState, useEffect } from "react";
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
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
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import api, { submitFarmEntry } from '../services/api';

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
  "Pending Pickup": "secondary",
  "In Transit": "outline",
};

export default function SalesRecord() {
  const { user } = useAuth();
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get("q") ?? "");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);
  const [viewInvoice, setViewInvoice] = useState<any | null>(null);

  const [form, setForm] = useState<any>({ buyer_name: "", pig_id: "", category: "", quantity: "", weight: "", price_per_kg: "", payment_status: "Pending", delivery_status: "Pending Pickup", sale_date: "", notes: "" });

  // Category availability
  const [availability, setAvailability] = useState<Record<string, number>>({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);

  const fetchAvailability = () => {
    setAvailabilityLoading(true);
    api.get('/analytics/availability')
      .then((res: any) => setAvailability(res.data))
      .catch(console.error)
      .finally(() => setAvailabilityLoading(false));
  };

  const fetchData = () => {
    setLoading(true);
    api.get('/sales')
      .then((res: any) => setRecords(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
    fetchAvailability();
  }, []);
  useFarmDataRefresh(() => { fetchData(); fetchAvailability(); });

  const handleSave = async () => {
    const total_amount = Math.round(form.quantity * form.weight * form.price_per_kg * 100) / 100;
    try {
      if (isEditOpen) {
        await api.put(`/sales/${currentRecord.id}`, { ...form, total_amount });
      } else {
        if (!await submitFarmEntry('/sales', { ...form, total_amount })) {
          setIsAddOpen(false);
          return;
        }
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
      fetchAvailability();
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
      fetchAvailability();
  toast.success('Record deleted.');
    
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete record.');
    }
  };

  const openAdd = () => {
    setForm({ buyer_name: "", pig_id: "", category: "", quantity: "", weight: "", price_per_kg: "", payment_status: "Pending", delivery_status: "Pending Pickup", sale_date: "", notes: "" });
    fetchAvailability();
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      buyer_name: rec.buyer_name || "", 
      pig_id: rec.pig_id || "", 
      category: rec.category || "", 
      quantity: rec.quantity || "", 
      weight: rec.weight || "", 
      price_per_kg: rec.price_per_kg || "", 
      payment_status: rec.payment_status || "Pending", 
      delivery_status: rec.delivery_status || "Pending Pickup", 
      sale_date: rec.sale_date ? rec.sale_date.substring(0, 10) : "", 
      notes: rec.notes || ""
    });
    fetchAvailability();
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    (r.buyer_name?.toLowerCase().includes(search.toLowerCase()) || r.pig_id?.toLowerCase().includes(search.toLowerCase()) || r.category?.toLowerCase().includes(search.toLowerCase())) &&
    (paymentFilter === "all" || r.payment_status === paymentFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const currentTotalQty = filtered.reduce((s, r) => s + Number(r.quantity || 0), 0);
  const currentTotalAmount = filtered.reduce((s, r) => s + Number(r.total_amount || 0), 0);

  const totalRevenue = records.reduce((s, r) => s + Number(r.total_amount || 0), 0);
  const totalPigs = records.reduce((s, r) => s + Number(r.quantity || 0), 0);
  const pending = records.filter(r => r.payment_status !== "Paid").length;
  const delivered = records.filter(r => r.delivery_status === "Delivered").length;

  // Build daily chart/table data from live records
  const salesByDateMap = records.reduce((acc, r) => {
    if (!r.sale_date) return acc;
    const date = new Date(r.sale_date).toLocaleDateString();
    if (!acc[date]) acc[date] = { date, qty: 0, amount: 0 };
    acc[date].qty += Number(r.quantity || 0);
    acc[date].amount += Number(r.total_amount || 0);
    return acc;
  }, {} as Record<string, { date: string, qty: number, amount: number }>);
  const salesByDate = (Object.values(salesByDateMap) as { date: string, qty: number, amount: number }[]).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const grandTotalDateQty = salesByDate.reduce((sum, item) => sum + item.qty, 0);
  const grandTotalDateAmount = salesByDate.reduce((sum, item) => sum + item.amount, 0);

  // Build category chart/table data from live records
  const salesByCategoryMap = records.reduce((acc, r) => {
    const cat = r.category || "Unknown";
    if (!acc[cat]) acc[cat] = { category: cat, qty: 0 };
    acc[cat].qty += Number(r.quantity || 0);
    return acc;
  }, {} as Record<string, { category: string, qty: number }>);
  const salesByCategory = (Object.values(salesByCategoryMap) as { category: string, qty: number }[]).sort((a, b) => b.qty - a.qty);
  const grandTotalCategoryQty = salesByCategory.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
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

      <Card className="bg-muted/30">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Current Inventory Availability</CardTitle>
          <CardDescription>Number of pigs remaining in each category (after deducting sold pigs)</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div className="p-4 rounded-lg bg-background border">
              <div className="text-sm text-muted-foreground font-medium mb-1">Weaners</div>
              <div className="text-2xl font-bold">{availabilityLoading ? '...' : availability['weaners'] ?? 0}</div>
            </div>
            <div className="p-4 rounded-lg bg-background border">
              <div className="text-sm text-muted-foreground font-medium mb-1">Growers</div>
              <div className="text-2xl font-bold">{availabilityLoading ? '...' : availability['growers'] ?? 0}</div>
            </div>
            <div className="p-4 rounded-lg bg-background border">
              <div className="text-sm text-muted-foreground font-medium mb-1">Matured Pigs</div>
              <div className="text-2xl font-bold">{availabilityLoading ? '...' : availability['matured pigs'] ?? 0}</div>
            </div>
            <div className="p-4 rounded-lg bg-background border">
              <div className="text-sm text-muted-foreground font-medium mb-1">Spent Breeders</div>
              <div className="text-2xl font-bold">{availabilityLoading ? '...' : availability['spent breeders'] ?? 0}</div>
            </div>
          </div>
        </CardContent>
      </Card>

        <div className="grid gap-4 md:grid-cols-2">
            <Card>
          <CardHeader><CardTitle>Daily Sales Summary</CardTitle></CardHeader>
          <CardContent className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesByDate}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: any) => `₱${v.toLocaleString()}`} />
                <Bar dataKey="amount" fill="currentColor" radius={[4, 4, 0, 0]} className="fill-primary" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Category Summary</CardTitle></CardHeader>
          <CardContent className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesByCategory}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="category" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="qty" fill="currentColor" radius={[4, 4, 0, 0]} className="fill-blue-500" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Sales Summary Table</CardTitle></CardHeader>
          <CardContent className="max-h-[300px] overflow-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Sum of No. sold</TableHead><TableHead className="text-right">Sum of Total Amount</TableHead></TableRow></TableHeader>
              <TableBody>
                {salesByDate.map(r => (
                  <TableRow key={r.date}><TableCell>{r.date}</TableCell><TableCell>{r.qty}</TableCell><TableCell className="text-right">₱{r.amount.toLocaleString()}</TableCell></TableRow>
                ))}
                <TableRow className="font-bold bg-muted/50"><TableCell>Grand Total</TableCell><TableCell>{grandTotalDateQty}</TableCell><TableCell className="text-right">₱{grandTotalDateAmount.toLocaleString()}</TableCell></TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Category Sold Summary</CardTitle></CardHeader>
          <CardContent className="max-h-[300px] overflow-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Category</TableHead><TableHead className="text-right">Sum of No. sold</TableHead></TableRow></TableHeader>
              <TableBody>
                {salesByCategory.map(r => (
                  <TableRow key={r.category}><TableCell className="capitalize">{r.category}</TableCell><TableCell className="text-right">{r.qty}</TableCell></TableRow>
                ))}
                <TableRow className="font-bold bg-muted/50"><TableCell>Grand Total</TableCell><TableCell className="text-right">{grandTotalCategoryQty}</TableCell></TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><BadgeDollarSign className="h-5 w-5" />Sales Transactions</CardTitle>
            <div className="flex flex-col sm:flex-row w-full sm:w-auto gap-2">
              <div className="relative flex-1 sm:flex-initial w-full"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search buyer, pig, category..." className="pl-8 w-full sm:w-52" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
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
                  <TableHead>Date</TableHead><TableHead>Particulars</TableHead><TableHead>Category</TableHead>
                  <TableHead>Customer's Name</TableHead><TableHead>No. sold</TableHead><TableHead>Total amount</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={12} className="text-center py-8">Loading...</TableCell></TableRow>
                ) : paginated.length === 0
                  ? <TableRow><TableCell colSpan={12} className="text-center text-muted-foreground py-8">No sales found.</TableCell></TableRow>
                  : paginated.map(r => (
                    <TableRow key={r.id}>
                      <TableCell>{new Date(r.sale_date).toLocaleDateString()}</TableCell>
                      <TableCell><Badge variant="outline">{r.pig_id}</Badge></TableCell>
                      <TableCell className="capitalize text-sm">{r.category}</TableCell>
                      <TableCell className="font-medium">{r.buyer_name}</TableCell>
                      <TableCell>{r.quantity}</TableCell>
                      <TableCell className="font-semibold text-green-700">₱{Number(r.total_amount).toLocaleString()}</TableCell>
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
                {paginated.length > 0 && (
                  <TableRow className="bg-muted/50 font-bold">
                    <TableCell colSpan={4} className="text-right">Total (Filtered):</TableCell>
                    <TableCell>{currentTotalQty}</TableCell>
                    <TableCell className="text-green-700">₱{currentTotalAmount.toLocaleString()}</TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                )}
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
              <div className="flex justify-between border-b pb-2"><span className="text-muted-foreground">Customer's Name</span><span className="font-semibold">{viewInvoice.buyer_name}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Particulars</span><span>{viewInvoice.pig_id}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Category</span><span className="capitalize">{viewInvoice.category}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">No. sold</span><span>{viewInvoice.quantity} head</span></div>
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
              ["sale_date","Date", "date"], 
              ["pig_id","Particulars", "text"], 
              ["category","Category", "select"], 
              ["buyer_name","Customer's Name", "text"], 
              ["quantity","No. sold", "number"], 
              ["weight","Total Weight (kg)", "number"], 
              ["price_per_kg","Price Per KG (₱)", "number"], 
              ["payment_status","Payment Status", "text"], 
              ["delivery_status","Delivery Status", "text"], 
              ["notes","Notes", "text"] 
            ] as [string,string,string][]).map(([key, label, type]) => (
              <div key={key} className={key === "notes" ? "col-span-2" : ""}>
                <Label className="text-xs font-medium">{label}</Label>
                {key === "payment_status" ? (
                  <Select value={(form as any)[key]} onValueChange={v => setForm((f: any) => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Paid">Paid</SelectItem>
                      <SelectItem value="Pending">Pending</SelectItem>
                      <SelectItem value="Partial">Partial</SelectItem>
                    </SelectContent>
                  </Select>
                ) : key === "delivery_status" ? (
                  <Select value={(form as any)[key]} onValueChange={v => setForm((f: any) => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Delivered">Delivered</SelectItem>
                      <SelectItem value="Pending Pickup">Pending Pickup</SelectItem>
                    </SelectContent>
                  </Select>
                ) : key === "category" ? (
                  <div className="space-y-1.5">
                    <Select value={(form as any)[key]} onValueChange={v => setForm((f: any) => ({ ...f, [key]: v }))}>
                      <SelectTrigger><SelectValue placeholder="Select Category" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="weaners">Weaners</SelectItem>
                        <SelectItem value="growers">Growers</SelectItem>
                        <SelectItem value="matured pigs">Matured Pigs</SelectItem>
                        <SelectItem value="spent breeders">Spent Breeders</SelectItem>
                      </SelectContent>
                    </Select>
                    {form.category && (
                      <div className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded-md border ${
                        availabilityLoading
                          ? 'text-muted-foreground bg-muted/40 border-border'
                          : (availability[form.category] ?? 0) > 0
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-950/40 dark:border-emerald-800'
                            : 'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-950/40 dark:border-amber-800'
                      }`}>
                        <span className={`inline-block w-1.5 h-1.5 rounded-full ${
                          availabilityLoading ? 'bg-muted-foreground' : (availability[form.category] ?? 0) > 0 ? 'bg-emerald-500' : 'bg-amber-500'
                        }`} />
                        {availabilityLoading
                          ? 'Loading availability…'
                          : `${availability[form.category] ?? 0} head available in this category`
                        }
                      </div>
                    )}
                  </div>
                ) : (
                  <Input type={type} value={(form as any)[key]} onChange={e => setForm((f: any) => ({ ...f, [key]: type === 'number' ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value }))} />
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
