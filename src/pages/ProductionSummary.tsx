import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TrendingUp, Download, Baby, ShoppingCart, Activity, Wheat, BarChart2, Users } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from "recharts";
import api from '../services/api';



export default function ProductionSummary() {
  const [activeChart, setActiveChart] = useState<"births" | "revenue">("births");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/analytics/production')
      .then(res => setData(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <div className="p-8 text-center text-muted-foreground">Loading summary...</div>;

  const { productionData } = data;
  
  const totalFeed = productionData.reduce((s: any, r: any) => s + r.feedUsed, 0);
  const totalExpenses = productionData.reduce((s: any, r: any) => s + r.expenses, 0);
  const totalNet = productionData.reduce((s: any, r: any) => s + r.net, 0);
  const totalMortality = productionData.reduce((s: any, r: any) => s + r.mortality, 0);

  const summaryCards = [
    { label: "Total Piglets Produced", value: data.totalBirths.toLocaleString(), icon: Baby, sub: "Year to date", color: "text-green-700" },
    { label: "Total Weaned", value: data.totalWeaned.toLocaleString(), icon: Users, sub: "Successfully weaned", color: "text-blue-700" },
    { label: "Total Sales", value: `₱${data.totalSales.toLocaleString()}`, icon: ShoppingCart, sub: "All recorded sales", color: "text-emerald-700" },
    { label: "Avg Growth Rate", value: `${data.avgGrowthRate} kg/day`, icon: Activity, sub: "Farm-wide average", color: "" },
    { label: "Mortality %", value: `${data.mortalityRate}%`, icon: TrendingUp, sub: "Below industry avg", color: "text-red-600" },
    { label: "Active Breeders", value: data.activeBreeders.toString(), icon: BarChart2, sub: "Sows + Boars", color: "" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Production Summary</h1>
          <p className="text-muted-foreground">Monthly overview of farm production metrics and financial performance</p>
        </div>
        <Button variant="outline" size="sm"><Download className="h-4 w-4 mr-2" />Export Report</Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {summaryCards.map(c => (
          <Card key={c.label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{c.label}</CardTitle>
              <c.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${c.color}`}>{c.value}</div>
              <p className="text-xs text-muted-foreground">{c.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Birth vs Weaning Trend</CardTitle>
            <CardDescription>Monthly piglet births and successfully weaned</CardDescription>
          </CardHeader>
          <CardContent className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={productionData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="births" name="Births" fill="#22c55e" radius={[4,4,0,0]} />
                <Bar dataKey="weaned" name="Weaned" fill="#86efac" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Revenue vs Expenses</CardTitle>
            <CardDescription>Monthly financial performance</CardDescription>
          </CardHeader>
          <CardContent className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={productionData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={v => `₱${(v/1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => `₱${v.toLocaleString()}`} />
                <Legend />
                <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#22c55e" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#ef4444" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="net" name="Net" stroke="#3b82f6" strokeWidth={2} strokeDasharray="4 4" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Wheat className="h-5 w-5" />Monthly Production Table</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead><TableHead>Total Births</TableHead><TableHead>Total Weaned</TableHead>
                <TableHead>Mortality</TableHead><TableHead>Feed Used (kg)</TableHead>
                <TableHead>Revenue</TableHead><TableHead>Expenses</TableHead><TableHead>Net Value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {productionData.map((r: any) => (
                <TableRow key={r.month}>
                  <TableCell className="font-semibold">{r.month} 2026</TableCell>
                  <TableCell>{r.births}</TableCell>
                  <TableCell className="text-green-700 font-medium">{r.weaned}</TableCell>
                  <TableCell className="text-red-600">{r.mortality}</TableCell>
                  <TableCell>{r.feedUsed.toLocaleString()}</TableCell>
                  <TableCell className="text-green-700">₱{r.revenue.toLocaleString()}</TableCell>
                  <TableCell className="text-red-600">₱{r.expenses.toLocaleString()}</TableCell>
                  <TableCell className="font-bold text-blue-700">₱{r.net.toLocaleString()}</TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/30 font-bold">
                <TableCell>TOTAL</TableCell>
                <TableCell>{data.totalBirths}</TableCell>
                <TableCell className="text-green-700">{data.totalWeaned}</TableCell>
                <TableCell className="text-red-600">{totalMortality}</TableCell>
                <TableCell>{totalFeed.toLocaleString()}</TableCell>
                <TableCell className="text-green-700">₱{data.totalSales.toLocaleString()}</TableCell>
                <TableCell className="text-red-600">₱{totalExpenses.toLocaleString()}</TableCell>
                <TableCell className="text-blue-700">₱{totalNet.toLocaleString()}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
