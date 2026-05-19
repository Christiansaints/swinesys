import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Wallet, Search, Plus, Download, TrendingUp, TrendingDown, DollarSign, Receipt, Edit, Trash2, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from "recharts";
import api from '../services/api';
import { toast } from 'sonner';

const ITEMS_PER_PAGE = 8;

const typeVariant: Record<string, "default" | "secondary" | "outline"> = {
  "Income": "default", "Expense": "secondary"
};

export default function IncomeExpenditure() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CRUD States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState<any>(null);

  const [form, setForm] = useState({ transaction_type: "Income", category: "", description: "", amount: 0, payment_method: "Cash", transaction_date: "", receipt_status: "Issued", notes: "" });

  const fetchData = () => {
    setLoading(true);
    api.get('/financials')
      .then(res => setRecords(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSave = async () => {
    try {
      if (isEditOpen) {
        await api.put(`/financials/${currentRecord.id}`, form);
      } else {
        await api.post('/financials', form);
      }
      setIsAddOpen(false);
      setIsEditOpen(false);
      fetchData();
      toast.success(isEditOpen ? 'Transaction updated!' : 'Transaction added!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to save transaction.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this transaction?')) return;
    try {
      await api.delete(`/financials/${id}`);
      fetchData();
      toast.success('Transaction deleted.');
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete transaction.');
    }
  };

  const openAdd = () => {
    setForm({ transaction_type: "Income", category: "", description: "", amount: 0, payment_method: "Cash", transaction_date: "", receipt_status: "Issued", notes: "" });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      transaction_type: rec.transaction_type || "Income", 
      category: rec.category || "", 
      description: rec.description || "", 
      amount: rec.amount || 0, 
      payment_method: rec.payment_method || "Cash", 
      transaction_date: rec.transaction_date ? rec.transaction_date.substring(0, 10) : "", 
      receipt_status: rec.receipt_status || "Issued", 
      notes: rec.notes || ""
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    (r.description?.toLowerCase().includes(search.toLowerCase()) || r.category?.toLowerCase().includes(search.toLowerCase())) &&
    (typeFilter === "all" || r.transaction_type === typeFilter) &&
    (categoryFilter === "all" || r.category === categoryFilter)
  );
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1;
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const totalIncome = records.filter(r => r.transaction_type === "Income").reduce((s, r) => s + Number(r.amount), 0);
  const totalExpense = records.filter(r => r.transaction_type === "Expense").reduce((s, r) => s + Number(r.amount), 0);
  const netProfit = totalIncome - totalExpense;

  const categories = [...new Set(records.map(r => r.category))];

  // Build monthly cash-flow from live records
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const monthlyFlow = months.map((month, i) => ({
    month,
    income: records.filter(r => r.transaction_type === "Income" && r.transaction_date && new Date(r.transaction_date).getMonth() === i).reduce((s, r) => s + Number(r.amount), 0),
    expense: records.filter(r => r.transaction_type === "Expense" && r.transaction_date && new Date(r.transaction_date).getMonth() === i).reduce((s, r) => s + Number(r.amount), 0),
  }));

  // Build expense breakdown by category from live records
  const CHART_COLORS = ["#22c55e","#3b82f6","#f59e0b","#8b5cf6","#ef4444","#06b6d4","#ec4899","#84cc16"];
  const expenseCats = [...new Set(records.filter(r => r.transaction_type === "Expense").map(r => r.category))];
  const expenseBreakdown = expenseCats.map((cat, i) => ({
    name: cat,
    value: records.filter(r => r.transaction_type === "Expense" && r.category === cat).reduce((s, r) => s + Number(r.amount), 0),
    color: CHART_COLORS[i % CHART_COLORS.length],
  }));


  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Income & Expenditure</h1>
          <p className="text-muted-foreground">Track all farm financial transactions, revenue streams, and expenses</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><Download className="h-4 w-4 mr-2" />Export</Button>
          <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Transaction</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Revenue</CardTitle><TrendingUp className="h-4 w-4 text-green-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-green-700">₱{totalIncome.toLocaleString()}</div><p className="text-xs text-muted-foreground">All income this period</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Expenses</CardTitle><TrendingDown className="h-4 w-4 text-red-500" /></CardHeader><CardContent><div className="text-2xl font-bold text-red-600">₱{totalExpense.toLocaleString()}</div><p className="text-xs text-muted-foreground">All expenses this period</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Net Profit</CardTitle><DollarSign className="h-4 w-4 text-blue-500" /></CardHeader><CardContent><div className={`text-2xl font-bold ${netProfit >= 0 ? "text-blue-700" : "text-red-600"}`}>₱{netProfit.toLocaleString()}</div><p className="text-xs text-muted-foreground">{totalIncome > 0 ? ((netProfit / totalIncome) * 100).toFixed(1) : 0}% profit margin</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Transactions</CardTitle><Receipt className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{records.length}</div><p className="text-xs text-muted-foreground">Recorded this period</p></CardContent></Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Income vs Expenses</CardTitle><CardDescription>Monthly cash flow comparison</CardDescription></CardHeader>
          <CardContent className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyFlow}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => `₱${v.toLocaleString()}`} />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#22c55e" radius={[4,4,0,0]} />
                <Bar dataKey="expense" name="Expense" fill="#ef4444" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Expense Breakdown</CardTitle><CardDescription>Distribution by category</CardDescription></CardHeader>
          <CardContent className="h-[220px] flex items-center">
            <ResponsiveContainer width="50%" height="100%">
              <PieChart>
                <Pie data={expenseBreakdown} dataKey="value" cx="50%" cy="50%" outerRadius={80} paddingAngle={3}>
                  {expenseBreakdown.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(v: number) => `₱${v.toLocaleString()}`} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-col gap-2 ml-2">
              {expenseBreakdown.map(e => (
                <div key={e.name} className="flex items-center gap-2 text-xs">
                  <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: e.color }} />
                  <span className="text-muted-foreground">{e.name}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" />Transaction Ledger</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search transactions..." className="pl-8 w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
              <Select value={typeFilter} onValueChange={v => { setTypeFilter(v); setPage(1); }}>
                <SelectTrigger className="w-32"><SelectValue placeholder="Type" /></SelectTrigger>
                <SelectContent><SelectItem value="all">All Types</SelectItem><SelectItem value="Income">Income</SelectItem><SelectItem value="Expense">Expense</SelectItem></SelectContent>
              </Select>
              <Select value={categoryFilter} onValueChange={v => { setCategoryFilter(v); setPage(1); }}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Category" /></SelectTrigger>
                <SelectContent><SelectItem value="all">All Categories</SelectItem>{categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>TX ID</TableHead><TableHead>Type</TableHead><TableHead>Category</TableHead>
                <TableHead>Description</TableHead><TableHead>Amount</TableHead><TableHead>Method</TableHead>
                <TableHead>Date</TableHead><TableHead>Staff</TableHead><TableHead>Receipt</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={10} className="text-center py-8">Loading...</TableCell></TableRow>
              ) : paginated.length === 0
                ? <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-8">No transactions found.</TableCell></TableRow>
                : paginated.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">{r.id.substring(0,8)}</TableCell>
                    <TableCell><Badge variant={typeVariant[r.transaction_type]}>{r.transaction_type}</Badge></TableCell>
                    <TableCell className="text-sm">{r.category}</TableCell>
                    <TableCell className="text-sm max-w-[200px] truncate">{r.description}</TableCell>
                    <TableCell className={`font-semibold ${r.transaction_type === "Income" ? "text-green-700" : "text-red-600"}`}>
                      {r.transaction_type === "Income" ? "+" : "-"}₱{Number(r.amount).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-sm">{r.payment_method}</TableCell>
                    <TableCell>{new Date(r.transaction_date).toLocaleDateString()}</TableCell>
                    <TableCell className="text-sm">{r.notes?.substring(0,20) || '-'}</TableCell>
                    <TableCell><Badge variant={r.receipt_status === "Issued" ? "default" : r.receipt_status === "Pending" ? "secondary" : "outline"} className="text-xs">{r.receipt_status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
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
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-muted-foreground">Showing {paginated.length} of {filtered.length} transactions</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => {
        if (!open) { setIsAddOpen(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Transaction' : 'Add Transaction'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            {([ 
              ["transaction_type","Transaction Type", "text"], 
              ["category","Category", "text"], 
              ["description","Description", "text"], 
              ["amount","Amount (₱)", "number"], 
              ["payment_method","Payment Method", "text"], 
              ["transaction_date","Transaction Date", "date"], 
              ["receipt_status","Receipt Status", "text"], 
              ["notes","Notes", "text"] 
            ] as [string,string,string][]).map(([key, label, type]) => (
              <div key={key} className={["description","notes"].includes(key) ? "col-span-2" : ""}>
                <Label className="text-xs font-medium">{label}</Label>
                {key === "transaction_type" ? (
                  <Select value={(form as any)[key]} onValueChange={v => setForm(f => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="Income">Income</SelectItem><SelectItem value="Expense">Expense</SelectItem></SelectContent>
                  </Select>
                ) : key === "receipt_status" ? (
                  <Select value={(form as any)[key]} onValueChange={v => setForm(f => ({ ...f, [key]: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Issued">Issued</SelectItem>
                      <SelectItem value="Pending">Pending</SelectItem>
                      <SelectItem value="Not Required">Not Required</SelectItem>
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
            <Button onClick={handleSave}>Save Transaction</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
