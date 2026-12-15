import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { Activity, DollarSign, PiggyBank, Users } from "lucide-react";
import api, { authErrorMessage } from '../services/api';
import BatchHealthHistory from '@/components/BatchHealthHistory';
import BatchHealthPredictions from '@/components/BatchHealthPredictions';
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';

export default function Dashboard() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = () => {
    setLoading(true);
    setError('');
    void api.get('/analytics/dashboard')
      .then(res => setData(res.data))
      .catch((failure: unknown) => setError(authErrorMessage(failure, 'Could not load the dashboard.')))
      .finally(() => setLoading(false));
  };
  useEffect(fetchDashboard, []);
  useFarmDataRefresh(fetchDashboard);

  if (!data) return (
    <div className="space-y-3 p-8 text-center text-muted-foreground">
      <p role="status">{loading ? 'Loading dashboard…' : error || 'Could not load the dashboard.'}</p>
      {!loading && <Button variant="outline" onClick={fetchDashboard}>Retry</Button>}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Dashboard Overview</h1>
      {error && <div className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm">
        <p role="status">{error} The dashboard is showing the last loaded values.</p>
        <Button size="sm" variant="outline" onClick={fetchDashboard}>Retry</Button>
      </div>}

      {/* Stat Cards — 2 columns on mobile, 4 on large screens */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Total Pigs</CardTitle>
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 rounded-lg">
              <PiggyBank className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{data.totalPigs.toLocaleString()}</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Active population</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Pregnant Sows</CardTitle>
            <div className="p-2 bg-amber-50 dark:bg-amber-950/50 rounded-lg">
              <Activity className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{data.pregnantSows}</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Currently gestating</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Piglets Born (YTD)</CardTitle>
            <div className="p-2 bg-blue-50 dark:bg-blue-950/50 rounded-lg">
              <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{data.totalBorn.toLocaleString()}</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">This year</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Recorded Revenue (YTD)</CardTitle>
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 rounded-lg">
              <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">₱{data.totalRevenue.toLocaleString()}</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Total recorded income</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts — stacked on mobile, side-by-side on desktop */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-1 md:col-span-2 lg:col-span-4">
          <CardHeader>
            <CardTitle>Population Trend</CardTitle>
            <CardDescription>Monthly pig population and birth rates</CardDescription>
          </CardHeader>
          <CardContent className="pl-2 h-[220px] sm:h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.populationData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" stroke="#888888" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#888888" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(value) => `${value}`} />
                <RechartsTooltip />
                <Bar dataKey="total" fill="currentColor" radius={[4, 4, 0, 0]} className="fill-primary" />
                <Bar dataKey="born" fill="currentColor" radius={[4, 4, 0, 0]} className="fill-primary/50" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="col-span-1 md:col-span-2 lg:col-span-3">
          <CardHeader>
            <CardTitle>Mortality Analytics</CardTitle>
            <CardDescription>Mortality counts per month</CardDescription>
          </CardHeader>
          <CardContent className="h-[220px] sm:h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.populationData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" stroke="#888888" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#888888" fontSize={11} tickLine={false} axisLine={false} />
                <RechartsTooltip />
                <Line type="monotone" dataKey="mortality" stroke="#ef4444" strokeWidth={2} activeDot={{ r: 8 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activities */}
      <Card>
        <CardHeader>
            <CardTitle>Recent Activities</CardTitle>
          <CardDescription>Latest events recorded in the farm.</CardDescription>
        </CardHeader>
        <CardContent>
          {/* Desktop table */}
          <div className="hidden sm:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Pig ID</TableHead>
                  <TableHead>Activity Type</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Staff</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recentActivities.map((act: any) => (
                  <TableRow key={act.id}>
                    <TableCell className="font-medium">{act.date}</TableCell>
                    <TableCell>{act.pigId}</TableCell>
                    <TableCell>{act.type}</TableCell>
                    <TableCell>{act.desc}</TableCell>
                    <TableCell>{act.staff}</TableCell>
                    <TableCell>
                      <Badge variant={act.status === "Completed" ? "default" : (act.status === "Pending Check" ? "secondary" : "destructive")}>
                        {act.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile card list */}
          <div className="flex flex-col gap-3 sm:hidden">
            {data.recentActivities.map((act: any) => (
              <div key={act.id} className="border rounded-lg p-3 flex flex-col gap-1.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{act.type}</span>
                  <Badge variant={act.status === "Completed" ? "default" : (act.status === "Pending Check" ? "secondary" : "destructive")}>
                    {act.status}
                  </Badge>
                </div>
                {act.pigId && <p className="text-muted-foreground">Pig: <span className="font-medium text-foreground">{act.pigId}</span></p>}
                {act.desc && <p className="text-muted-foreground">{act.desc}</p>}
                <div className="flex items-center justify-between text-xs text-muted-foreground mt-0.5">
                  <span>{act.date}</span>
                  {act.staff && <span>{act.staff}</span>}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <BatchHealthPredictions />
      <BatchHealthHistory />
    </div>
  );
}
