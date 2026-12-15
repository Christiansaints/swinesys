import React, { useState, useEffect } from "react";
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Wallet, Search, Plus, Download, TrendingUp, TrendingDown, DollarSign, Receipt, Edit, Trash2, MoreHorizontal, FileText, PieChart as PieChartIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from "recharts";
import api, { submitFarmEntry } from '../services/api';
import { toast } from 'sonner';

const ITEMS_PER_PAGE = 8;
const CHART_COLORS = ["#22c55e","#3b82f6","#f59e0b","#8b5cf6","#ef4444","#06b6d4","#ec4899","#84cc16"];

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

  const [form, setForm] = useState<any>({ 
    transaction_type: "Income", category: "Pig Sales", description: "", amount: "", 
    payment_method: "Cash", transaction_date: "", receipt_status: "Issued", notes: "",
    quantity: "", unit_price: "", supplier: "", receipt_number: "" 
  });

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
  useFarmDataRefresh(fetchData);

  const handleSave = async () => {
    if (typeof form.amount !== 'number' || !Number.isFinite(form.amount) || !form.transaction_date || !form.category) {
      toast.error('Enter an amount, date, and category for the transaction.');
      return;
    }
    const payload = {
      ...form,
      quantity: form.quantity === '' ? null : form.quantity,
      unit_price: form.unit_price === '' ? null : form.unit_price,
    };
    try {
      if (isEditOpen) {
        await api.put(`/financials/${currentRecord.id}`, payload);
      } else {
        if (!await submitFarmEntry('/financials', payload)) {
          setIsAddOpen(false);
          return;
        }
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
    setForm({ 
      transaction_type: "Income", category: "Pig Sales", description: "", amount: "", 
      payment_method: "Cash", transaction_date: "", receipt_status: "Issued", notes: "",
      quantity: "", unit_price: "", supplier: "", receipt_number: ""
    });
    setIsAddOpen(true);
  };

  const openEdit = (rec: any) => {
    setCurrentRecord(rec);
    setForm({
      transaction_type: rec.transaction_type || "Income", 
      category: rec.category || (rec.transaction_type === "Expense" ? "Feeds" : "Pig Sales"), 
      description: rec.description || "", 
      amount: rec.amount || "", 
      payment_method: rec.payment_method || "Cash", 
      transaction_date: rec.transaction_date ? rec.transaction_date.substring(0, 10) : "", 
      receipt_status: rec.receipt_status || "Issued", 
      notes: rec.notes || "",
      quantity: rec.quantity || "",
      unit_price: rec.unit_price || "",
      supplier: rec.supplier || "",
      receipt_number: rec.receipt_number || ""
    });
    setIsEditOpen(true);
  };

  const filtered = records.filter(r =>
    (r.description?.toLowerCase().includes(search.toLowerCase()) || r.category?.toLowerCase().includes(search.toLowerCase())) &&
    (typeFilter === "all" || r.transaction_type === typeFilter) &&
    (categoryFilter === "all" || r.category === categoryFilter)
  );
  
  const sortedFiltered = [...filtered].sort((a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime());
  const totalPages = Math.ceil(sortedFiltered.length / ITEMS_PER_PAGE) || 1;
  const paginated = sortedFiltered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const totalIncome = records.filter(r => r.transaction_type === "Income").reduce((s, r) => s + Number(r.amount), 0);
  const totalExpense = records.filter(r => r.transaction_type === "Expense").reduce((s, r) => s + Number(r.amount), 0);
  const netProfit = totalIncome - totalExpense;

  const byMonth = new Map<string, { month: string; income: number; expense: number; net: number }>();
  for (const record of records) {
    const date = new Date(record.transaction_date);
    if (!Number.isFinite(date.getTime()) || !['Income', 'Expense'].includes(record.transaction_type)) continue;
    const month = date.toISOString().slice(0, 7);
    const totals = byMonth.get(month) ?? { month, income: 0, expense: 0, net: 0 };
    if (record.transaction_type === 'Income') totals.income += Number(record.amount);
    else totals.expense += Number(record.amount);
    totals.net = totals.income - totals.expense;
    byMonth.set(month, totals);
  }
  const monthlyFlow = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));

  const incomeBreakdownList = records
    .filter(r => r.transaction_type === "Income")
    .reduce((acc: any, r) => {
      const dateStr = new Date(r.transaction_date).toISOString().slice(0, 10);
      const key = `${r.category}_${dateStr}`;
      if (!acc[key]) acc[key] = { category: r.category, date: dateStr, amount: 0 };
      acc[key].amount += Number(r.amount);
      return acc;
    }, {});
  const incomeBreakdownTable = Object.values(incomeBreakdownList).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const incomeCats = [...new Set(records.filter(r => r.transaction_type === "Income").map(r => r.category))];
  const incomePieData = incomeCats.map((cat, i) => ({
    name: cat as string,
    value: records.filter(r => r.transaction_type === "Income" && r.category === cat).reduce((s, r) => s + Number(r.amount), 0),
    color: CHART_COLORS[i % CHART_COLORS.length],
  })).filter(d => d.value > 0);

  const expenseBreakdownList = records
    .filter(r => r.transaction_type === "Expense")
    .reduce((acc: any, r) => {
      const dateStr = new Date(r.transaction_date).toISOString().slice(0, 10);
      const key = `${r.category}_${dateStr}`;
      if (!acc[key]) acc[key] = { category: r.category, date: dateStr, amount: 0 };
      acc[key].amount += Number(r.amount);
      return acc;
    }, {});
  const expenseBreakdownTable = Object.values(expenseBreakdownList).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const expenseCats = [...new Set(records.filter(r => r.transaction_type === "Expense").map(r => r.category))];
  const expensePieData = expenseCats.map((cat, i) => ({
    name: cat as string,
    value: records.filter(r => r.transaction_type === "Expense" && r.category === cat).reduce((s, r) => s + Number(r.amount), 0),
    color: CHART_COLORS[i % CHART_COLORS.length],
  })).filter(d => d.value > 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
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

      <Tabs defaultValue="ledger" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="ledger"><FileText className="w-4 h-4 mr-2" /> Transaction Ledger</TabsTrigger>
          <TabsTrigger value="summary"><TrendingUp className="w-4 h-4 mr-2" /> Monthly Summary</TabsTrigger>
          <TabsTrigger value="income"><PieChartIcon className="w-4 h-4 mr-2" /> Income Breakdown</TabsTrigger>
          <TabsTrigger value="expense"><PieChartIcon className="w-4 h-4 mr-2" /> Expense Breakdown</TabsTrigger>
        </TabsList>

        <TabsContent value="ledger">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" />Detailed Transactions</CardTitle>
                <div className="flex flex-col sm:flex-row w-full sm:w-auto gap-2">
                  <div className="relative flex-1 sm:flex-initial w-full"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input placeholder="Search..." className="pl-8 w-full sm:w-48" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div>
                  <Select value={typeFilter} onValueChange={v => { setTypeFilter(v); setPage(1); }}>
                    <SelectTrigger className="w-full sm:w-32"><SelectValue placeholder="Type" /></SelectTrigger>
                    <SelectContent><SelectItem value="all">All Types</SelectItem><SelectItem value="Income">Income</SelectItem><SelectItem value="Expense">Expense</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Particulars</TableHead>
                    <TableHead>Income Category</TableHead>
                    <TableHead className="text-right">Inc Amount</TableHead>
                    <TableHead>Expense Category</TableHead>
                    <TableHead className="text-right">Exp Amount</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8">Loading...</TableCell></TableRow>
                  ) : paginated.length === 0
                    ? <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No transactions found.</TableCell></TableRow>
                    : paginated.map(r => (
                      <TableRow key={r.id}>
                        <TableCell className="whitespace-nowrap">{new Date(r.transaction_date).toLocaleDateString()}</TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{r.description}</div>
                          {r.transaction_type === "Income" && r.quantity ? <div className="text-xs text-muted-foreground">{r.quantity} units @ ₱{r.unit_price}</div> : null}
                          {r.transaction_type === "Expense" && r.supplier ? <div className="text-xs text-muted-foreground">Supplier: {r.supplier}</div> : null}
                        </TableCell>
                        <TableCell>{r.transaction_type === "Income" ? <Badge variant="outline">{r.category}</Badge> : "-"}</TableCell>
                        <TableCell className="text-right font-semibold text-green-600">{r.transaction_type === "Income" ? `₱${Number(r.amount).toLocaleString()}` : "-"}</TableCell>
                        <TableCell>{r.transaction_type === "Expense" ? <Badge variant="secondary">{r.category}</Badge> : "-"}</TableCell>
                        <TableCell className="text-right font-semibold text-red-600">{r.transaction_type === "Expense" ? `₱${Number(r.amount).toLocaleString()}` : "-"}</TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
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
        </TabsContent>

        <TabsContent value="summary">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle>Monthly Summary</CardTitle><CardDescription>Aggregated totals per month</CardDescription></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Month</TableHead>
                      <TableHead className="text-right text-green-600">Sum of Inc</TableHead>
                      <TableHead className="text-right text-red-600">Sum of Exp</TableHead>
                      <TableHead className="text-right">Profit/Loss</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {monthlyFlow.length === 0 && <TableRow><TableCell colSpan={4} className="text-center py-4">No data available</TableCell></TableRow>}
                    {monthlyFlow.map(m => (
                      <TableRow key={m.month}>
                        <TableCell className="font-medium">{m.month}</TableCell>
                        <TableCell className="text-right text-green-600 font-medium">₱{m.income.toLocaleString()}</TableCell>
                        <TableCell className="text-right text-red-600 font-medium">₱{m.expense.toLocaleString()}</TableCell>
                        <TableCell className={`text-right font-bold ${m.net >= 0 ? 'text-blue-600' : 'text-orange-600'}`}>₱{m.net.toLocaleString()}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Monthly Cash Flow</CardTitle><CardDescription>Visual comparison</CardDescription></CardHeader>
              <CardContent className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyFlow}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v: any) => `₱${v.toLocaleString()}`} />
                    <Legend />
                    <Bar dataKey="income" name="Income" fill="#22c55e" radius={[4,4,0,0]} />
                    <Bar dataKey="expense" name="Expense" fill="#ef4444" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="income">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle>Income Breakdown</CardTitle><CardDescription>Grouped by category and date</CardDescription></CardHeader>
              <CardContent>
                <div className="max-h-[400px] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Income Category</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Sum of Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {incomeBreakdownTable.length === 0 && <TableRow><TableCell colSpan={3} className="text-center py-4">No income data available</TableCell></TableRow>}
                      {incomeBreakdownTable.map((row: any, i) => (
                        <TableRow key={i}>
                          <TableCell><Badge variant="outline">{row.category}</Badge></TableCell>
                          <TableCell>{row.date}</TableCell>
                          <TableCell className="text-right font-medium text-green-600">₱{row.amount.toLocaleString()}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Income Distribution</CardTitle><CardDescription>Total income by category</CardDescription></CardHeader>
              <CardContent className="h-[300px] flex items-center justify-center">
                {incomePieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={incomePieData} dataKey="value" cx="50%" cy="50%" outerRadius={100} paddingAngle={3} label={(entry) => entry.name}>
                        {incomePieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                      </Pie>
                      <Tooltip formatter={(v: any) => `₱${v.toLocaleString()}`} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="text-muted-foreground">No data for chart</div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="expense">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle>Expense Breakdown</CardTitle><CardDescription>Grouped by category and date</CardDescription></CardHeader>
              <CardContent>
                <div className="max-h-[400px] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Expense Category</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Sum of Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {expenseBreakdownTable.length === 0 && <TableRow><TableCell colSpan={3} className="text-center py-4">No expense data available</TableCell></TableRow>}
                      {expenseBreakdownTable.map((row: any, i) => (
                        <TableRow key={i}>
                          <TableCell><Badge variant="secondary">{row.category}</Badge></TableCell>
                          <TableCell>{row.date}</TableCell>
                          <TableCell className="text-right font-medium text-red-600">₱{row.amount.toLocaleString()}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Expense Distribution</CardTitle><CardDescription>Total expenses by category</CardDescription></CardHeader>
              <CardContent className="h-[300px] flex items-center justify-center">
                {expensePieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={expensePieData} dataKey="value" cx="50%" cy="50%" outerRadius={100} paddingAngle={3} label={(entry) => entry.name}>
                        {expensePieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                      </Pie>
                      <Tooltip formatter={(v: any) => `₱${v.toLocaleString()}`} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="text-muted-foreground">No data for chart</div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={isAddOpen || isEditOpen} onOpenChange={(open) => {
        if (!open) { setIsAddOpen(false); setIsEditOpen(false); }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{isEditOpen ? 'Edit Transaction' : 'Add Transaction'}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="col-span-2">
              <Label className="text-xs font-medium">Transaction Type</Label>
              <Select value={form.transaction_type} onValueChange={v => setForm((f: any) => ({ ...f, transaction_type: v, category: v === "Income" ? "Pig Sales" : "Feeds" }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="Income">Income</SelectItem><SelectItem value="Expense">Expense</SelectItem></SelectContent>
              </Select>
            </div>
            
            <div className="col-span-2">
              <Label className="text-xs font-medium">Category</Label>
              <Select value={form.category} onValueChange={v => setForm((f: any) => ({ ...f, category: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {form.transaction_type === "Income" ? (
                    <>
                      <SelectItem value="Pig Sales">Pig Sales</SelectItem>
                      <SelectItem value="Breeding Services">Breeding Services</SelectItem>
                      <SelectItem value="Artificial Insemination">Artificial Insemination</SelectItem>
                      <SelectItem value="Meat Sales">Meat Sales</SelectItem>
                      <SelectItem value="Manure Sales">Manure Sales</SelectItem>
                      <SelectItem value="Other Farm Revenue">Other Farm Revenue</SelectItem>
                    </>
                  ) : (
                    <>
                      <SelectGroup>
                        <SelectLabel>Fixed Expenses</SelectLabel>
                        {["Building Depreciation", "Equipment Depreciation", "Salaries", "Farm Rent", "Insurance"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectGroup>
                      <SelectGroup>
                        <SelectLabel>Variable Expenses</SelectLabel>
                        {["Feeds", "Medicines", "Vaccines", "Veterinary Services", "Utilities", "Transportation", "Labor", "Breeding Costs", "Maintenance"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectGroup>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="col-span-2">
              <Label className="text-xs font-medium">Description (Particulars)</Label>
              <Input value={form.description} onChange={e => setForm((f: any) => ({ ...f, description: e.target.value }))} />
            </div>

            {form.transaction_type === "Income" && (
              <>
                <div>
                  <Label className="text-xs font-medium">Quantity</Label>
                  <Input type="number" value={form.quantity} onChange={e => {
                    const q = e.target.value === "" ? "" : Number(e.target.value);
                    setForm((f: any) => ({ ...f, quantity: q, amount: (q === "" || f.unit_price === "") ? "" : Number(q) * Number(f.unit_price) }));
                  }} />
                </div>
                <div>
                  <Label className="text-xs font-medium">Unit Price (₱)</Label>
                  <Input type="number" value={form.unit_price} onChange={e => {
                    const p = e.target.value === "" ? "" : Number(e.target.value);
                    setForm((f: any) => ({ ...f, unit_price: p, amount: (f.quantity === "" || p === "") ? "" : Number(f.quantity) * Number(p) }));
                  }} />
                </div>
              </>
            )}

            {form.transaction_type === "Expense" && (
              <>
                <div>
                  <Label className="text-xs font-medium">Supplier</Label>
                  <Input value={form.supplier} onChange={e => setForm((f: any) => ({ ...f, supplier: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs font-medium">Receipt Number</Label>
                  <Input value={form.receipt_number} onChange={e => setForm((f: any) => ({ ...f, receipt_number: e.target.value }))} />
                </div>
              </>
            )}

            <div>
              <Label className="text-xs font-medium">Total Amount (₱)</Label>
              <Input type="number" value={form.amount} onChange={e => setForm((f: any) => ({ ...f, amount: e.target.value === "" ? "" : Number(e.target.value) }))} />
            </div>
            <div>
              <Label className="text-xs font-medium">Payment Method</Label>
              <Input value={form.payment_method} onChange={e => setForm((f: any) => ({ ...f, payment_method: e.target.value }))} />
            </div>

            <div>
              <Label className="text-xs font-medium">Transaction Date</Label>
              <Input type="date" value={form.transaction_date} onChange={e => setForm((f: any) => ({ ...f, transaction_date: e.target.value }))} />
            </div>
            <div>
              <Label className="text-xs font-medium">Receipt Status</Label>
              <Select value={form.receipt_status} onValueChange={v => setForm((f: any) => ({ ...f, receipt_status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Issued">Issued</SelectItem>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Not Required">Not Required</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="col-span-2">
              <Label className="text-xs font-medium">Remarks / Notes</Label>
              <Input value={form.notes} onChange={e => setForm((f: any) => ({ ...f, notes: e.target.value }))} />
            </div>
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
