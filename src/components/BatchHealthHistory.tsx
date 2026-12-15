import { useEffect, useId, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import api from '@/services/api';
import { useSearchParams } from 'react-router-dom';
import { riskLabel, methodLabel, unavailableReason, healthHistoryChanged, type Assessment } from '@/lib/healthAssessment';
import AlertFactors from '@/components/AlertFactors';

const levels = { NORMAL: 1, AT_RISK: 2, CRITICAL: 3 };
const levelLabels = ['', 'Low Risk', 'Moderate Risk', 'High Risk'];
const time = (value: string) => new Date(value).toLocaleString();
const dateOnly = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
const units = [
  ['mortalityPercent', 'Mortality', '%'],
  ['feedKgPerWeanedPiglet', 'Feed per piglet', ' kg'],
  ['averageWeightKg', 'Avg. weight', ' kg'],
] as const;

type Event = { date: string } & (
  | { kind: 'assessment'; data: Assessment }
  | { kind: 'treatment'; data: { id: string; medication?: string; illness?: string; symptoms?: string; diagnosis?: string; notes?: string; purpose?: string; comments?: string; recovery_status?: string; assessment?: Assessment } }
  | { kind: 'piglet_event'; data: { id: string; event_type: string; quantity: number; notes?: string } }
  | { kind: 'farrowing_mortality' | 'weaning_mortality'; data: { id: string; mortality: number } }
);

type HistoryPage<T> = { rows: T[]; truncated: boolean };

function EventDetail({ event }: { event: Event }) {
  const { kind, data } = event;
  if (kind === 'assessment') {
    const detail = data.source ? methodLabel(data.source) : unavailableReason(data.evidence);
    return <>{riskLabel(data.risk)}{detail && <> · {detail}</>}</>;
  }
  if (kind === 'treatment') {
    const details = [
      data.medication, data.illness === 'None' ? undefined : data.illness, data.purpose,
      data.symptoms, data.diagnosis, data.notes, data.comments, data.recovery_status,
    ].filter(Boolean);
    return <>Health record{details.length ? ' · ' + details.join(' · ') : ''}
      {data.assessment && <span className="block text-muted-foreground">
        Assessment: {riskLabel(data.assessment.risk)} · {methodLabel(data.assessment.source)} · {time(data.assessment.recorded_at)}
      </span>}
    </>;
  }
  if (kind === 'piglet_event') return <>
    <span className="capitalize">{data.event_type.toLowerCase()}</span> · {data.quantity}
    {data.notes && <p className="mt-1 text-muted-foreground">{data.notes}</p>}
  </>;
  return <>{kind === 'farrowing_mortality' ? 'Farrowing' : 'Weaning'} mortality · {data.mortality}</>;
}

export default function BatchHealthHistory({ timeline = false }: { timeline?: boolean }) {
  const batchSelectId = useId();
  const [params] = useSearchParams();
  const [batches, setBatches] = useState<string[]>([]);
  const requestedBatch = params.get('batch') ?? '';
  const [selection, setSelection] = useState<{ route: string; batch: string }>();
  const preferredBatch = selection?.route === requestedBatch ? selection.batch : requestedBatch;
  const batch = batches.includes(preferredBatch) ? preferredBatch : batches[0] ?? '';
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [version, setVersion] = useState(0);
  const queryKey = JSON.stringify([batch, from, to, timeline, version]);
  const [result, setResult] = useState<{
    key: string; history?: HistoryPage<Assessment>; events?: HistoryPage<Event>; error?: boolean;
  }>();
  const { history, events, error: loadError } = result?.key === queryKey ? result : {};
  const [batchError, setBatchError] = useState(false);
  useFarmDataRefresh(() => setVersion(value => value + 1));
  useEffect(() => {
    const refresh = () => setVersion(value => value + 1);
    window.addEventListener(healthHistoryChanged, refresh);
    return () => window.removeEventListener(healthHistoryChanged, refresh);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void api.get<string[]>('/health/batches', { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      setBatches(data);
      setBatchError(false);
    }).catch(() => { if (!controller.signal.aborted) setBatchError(true); });
    return () => controller.abort();
  }, [version]);

  useEffect(() => {
    if (!batch || (from && to && from > to)) return;
    const controller = new AbortController();
    const config = { params: { batch, from: from || undefined, to: to || undefined }, signal: controller.signal };
    const request = timeline
      ? api.get<HistoryPage<Event>>('/health/batch-timeline', config).then(({ data }) => ({ events: data }))
      : api.get<HistoryPage<Assessment>>('/health/batch-predictions/history', config).then(({ data }) => ({ history: data }));
    void request.then(data => {
      if (!controller.signal.aborted) setResult({ key: queryKey, ...data });
    }).catch(() => { if (!controller.signal.aborted) setResult({ key: queryKey, error: true }); });
    return () => controller.abort();
  }, [batch, from, to, timeline, queryKey]);

  const points = history?.rows.map(row => ({
    timestamp: new Date(row.recorded_at).getTime(),
    risk: row.risk ? levels[row.risk] : null,
    lstm: row.source === 'LSTM' && row.risk ? levels[row.risk] : null,
    rules: row.source === 'RULE_BASED' && row.risk ? levels[row.risk] : null,
  })) ?? [];
  const hasClassifiedAssessment = history?.rows.some(row => row.risk !== null);

  return <Card>
    <CardHeader><CardTitle>{timeline ? 'Batch health timeline' : 'Batch health risk trend'}</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid w-full min-w-0 gap-1 text-sm sm:max-w-sm">
          <label htmlFor={batchSelectId}>Batch</label>
          <Select value={batch} onValueChange={value => setSelection({ route: requestedBatch, batch: value })} disabled={!batches.length}>
            <SelectTrigger id={batchSelectId}>
              <SelectValue placeholder="No batches" />
            </SelectTrigger>
            <SelectContent>
              {batches.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <label className="grid gap-1 text-sm">From (UTC)<input className="rounded-md border bg-background px-2 py-1" type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label className="grid gap-1 text-sm">Through (UTC)<input className="rounded-md border bg-background px-2 py-1" type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
        <button type="button" className="rounded-md border px-3 py-1 text-sm" onClick={() => setVersion(value => value + 1)}>Refresh</button>
      </div>
      {batchError ? <p role="status">Could not load batches.</p>
        : from && to && from > to ? <p role="status">Start date must be on or before end date.</p>
        : loadError ? <p role="status">Could not load this batch history.</p>
        : batch && !history && !events ? <p role="status">Loading batch history…</p>
        : null}
      {!timeline && history && (
        history.rows.length ? <>
          {hasClassifiedAssessment ? <>
            <div className="h-56" aria-label="Recorded risk classes over time. Full observations follow.">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" scale="time" dataKey="timestamp" domain={['dataMin', 'dataMax']} tickFormatter={value => new Date(value).toLocaleDateString()} />
                  <YAxis width={96} domain={[1, 3]} ticks={[1, 2, 3]} tickFormatter={value => levelLabels[value]} />
                  <Tooltip labelFormatter={value => new Date(Number(value)).toLocaleString()} formatter={value => levelLabels[Number(value)]} />
                  <Line type="stepAfter" dataKey="risk" name="Risk" stroke="#64748b" dot={false} isAnimationActive={false} />
                  <Line dataKey="lstm" name="LSTM" stroke="#0369a1" strokeWidth={0} dot={{ r: 5, fill: '#0369a1' }} isAnimationActive={false} />
                  <Line dataKey="rules" name="Rule-based" stroke="#b45309" strokeWidth={0} dot={{ r: 5, fill: '#b45309' }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-muted-foreground">Blue points show LSTM classifications. Amber points show rule-based assessments. Insufficient-data checks leave a gap.</p>
          </> : <p className="text-sm text-muted-foreground">No classified assessments in this date range.</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr>{['Recorded', 'Risk', 'Method', ...units.map(([, label]) => label)].map(label => <th className="p-2" key={label}>{label}</th>)}</tr></thead>
              <tbody>{history.rows.map(row => {
                const recorded = time(row.recorded_at);
                const checked = row.checked_at ? time(row.checked_at) : undefined;
                const reason = !row.risk && unavailableReason(row.evidence);
                return <tr className="border-t align-top" key={row.id}>
                  <td className="p-2">
                    <time dateTime={row.recorded_at}>{recorded}</time>
                    {checked && checked !== recorded && (
                      <div className="mt-1 text-xs text-muted-foreground">Last checked <time dateTime={row.checked_at}>{checked}</time></div>
                    )}
                  </td>
                  <td className="p-2">
                    <div>{riskLabel(row.risk)}</div>
                    {reason && <div className="mt-1 text-xs text-muted-foreground">{reason}</div>}
                    {row.risk && row.risk !== 'NORMAL' && <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-primary">Why this alert?</summary>
                      <AlertFactors risk={row.risk} source={row.source} evidence={row.evidence} />
                    </details>}
                  </td>
                  <td className="p-2">{row.source ? methodLabel(row.source) : '—'}</td>
                  {units.map(([key, , unit]) => <td className="p-2" key={key}>
                    {row.indicators?.[key] == null ? 'Missing' : row.indicators[key].toLocaleString(undefined, { maximumFractionDigits: 2 }) + unit}
                  </td>)}
                </tr>;
              })}</tbody>
            </table>
          </div>
        </> : <p>No assessments were recorded in this date range.</p>
      )}
      {events && (events.rows.length ? <ol className="space-y-2">
        {events.rows.map(event => <li className="space-y-1 border-b pb-2 text-sm" key={event.kind + event.data.id}>
          <time className="block text-xs text-muted-foreground" dateTime={event.date}>
            {event.kind !== 'assessment' && event.date.endsWith('T00:00:00.000Z')
              ? dateOnly.format(new Date(event.date))
              : time(event.date)}
          </time>
          <div><EventDetail event={event} /></div>
        </li>)}
      </ol> : <p>No linked events were recorded in this date range.</p>)}
      {(history?.truncated || events?.truncated) && <p role="status">Showing the latest 250 entries. Narrow the dates to see older records.</p>}
    </CardContent>
  </Card>;
}
