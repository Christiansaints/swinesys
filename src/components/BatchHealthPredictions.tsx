import { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';
import { healthHistoryChanged, modelStatusMessage, riskLabel, unavailableReason, type Assessment,
  type AssessmentFinding } from '@/lib/healthAssessment';
import api from '@/services/api';
import AlertFactors from '@/components/AlertFactors';

const indicators = [
  ['mortalityPercent', 'Recorded mortality', '%'],
  ['feedConsumptionKg', 'Total recorded feed', ' kg'],
  ['feedKgPerWeanedPiglet', 'Feed per weaned piglet', ' kg'],
  ['averageWeightKg', 'Average weaning weight', ' kg'],
  ['weightChangeKg', 'Comparable weight change', ' kg'],
] as const;

type BatchAssessmentResult = {
  risk: Assessment['risk'];
  predictionMethod: 'lstm' | 'rule_based';
  assessmentStatus: 'completed' | 'configuration_required' | 'insufficient_data';
  healthIndicators: Record<typeof indicators[number][0], number | null>;
  findings: AssessmentFinding[];
  recommendations: string[];
  healthObservations: { date: string; symptoms: string }[];
  assessedAt: string;
  policyRevision: string | null;
  evidence?: Assessment['evidence'];
};

const riskVariants = { NORMAL: 'default', AT_RISK: 'secondary', CRITICAL: 'destructive' } as const;
const formatNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function CurrentAssessment({ batchNumber }: { batchNumber: string }) {
  const { user } = useAuth();
  const [result, setResult] = useState<BatchAssessmentResult>();
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState(true);
  useFarmDataRefresh(() => setRefresh(value => value + 1));

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function check() {
      setPending(true);
      try {
        const { data } = await api.post<BatchAssessmentResult>(
          '/health/batch-predictions', { batchNumber }, { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setResult(data);
        setFailed(false);
        window.dispatchEvent(new Event(healthHistoryChanged));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) {
          setPending(false);
          timer = window.setTimeout(check, 60_000);
        }
      }
    }
    void check();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [batchNumber, refresh]);

  const modelStatus = modelStatusMessage(result?.evidence);
  const modelWindow = result?.evidence?.modelWindow;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      {result && <>
        <Badge variant={result.risk ? riskVariants[result.risk] : 'outline'}>{riskLabel(result.risk)}</Badge>
        <Badge variant="outline">{result.predictionMethod === 'lstm' ? 'LSTM assessment'
          : result.risk ? 'Rule-based assessment' : 'No classification'}</Badge>
      </>}
      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => setRefresh(value => value + 1)}>
        {pending ? 'Checking…' : 'Check now'}
      </Button>
    </div>
    {failed && <p role="status" className="text-sm text-muted-foreground">
      {result ? 'Could not refresh. Showing the last successful check.' : 'Could not check this batch. Try again.'}
    </p>}
    {result && <>
      {modelStatus && <p className="text-sm text-muted-foreground">{modelStatus}</p>}
      {modelWindow && <p className="text-sm text-muted-foreground">Model observation dates {modelWindow.from} through {modelWindow.through} (UTC).</p>}
      {result.assessmentStatus === 'configuration_required' && <p role="status" className="text-sm text-muted-foreground">
        Farm-approved thresholds are needed before a risk level can be assigned.
        {user?.role.toUpperCase() === 'ADMIN' && <> <Link className="text-primary underline" to="/settings/batch-health">Configure thresholds</Link></>}
      </p>}
      {result.assessmentStatus === 'insufficient_data' && unavailableReason(result.evidence) && (
        <p role="status" className="text-sm text-muted-foreground">{unavailableReason(result.evidence)}</p>
      )}
      <dl aria-label="Latest recorded batch measurements" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {indicators.map(([key, label, unit]) => {
          const value = result.healthIndicators[key];
          return <div key={key} className="rounded-md border p-2">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value == null
              ? key === 'weightChangeKg' ? 'No comparable records' : 'Not recorded or incomplete'
              : formatNumber.format(value) + unit}</dd>
          </div>;
        })}
      </dl>
      {result.predictionMethod === 'lstm' ? <AlertFactors risk={result.risk} source="LSTM" evidence={result.evidence} /> :
      <section className="space-y-1 text-sm" aria-label="Assessment findings">
        <h3 className="font-medium">Findings</h3>
        {result.findings.length ? <ul className="list-disc space-y-1 pl-5">
          {result.findings.map(finding => <li key={finding.indicator}>{finding.message}</li>)}
        </ul> : <p className="text-muted-foreground">
          {result.assessmentStatus === 'completed' ? 'Recorded measurements are within the configured ranges.' : 'No thresholds have been applied.'}
        </p>}
      </section>}
      {result.recommendations.length > 0 && <section className="space-y-1 text-sm" aria-label="Recommended follow-up">
        <h3 className="font-medium">Recommended follow-up</h3>
        <ul className="list-disc space-y-1 pl-5">
          {result.recommendations.map(action => <li key={action}>{action}</li>)}
        </ul>
      </section>}
      <section className="space-y-1 text-sm" aria-label="Recorded symptoms">
        <h3 className="font-medium">Recent recorded symptoms</h3>
        {result.healthObservations.length ? <ul className="list-disc space-y-1 pl-5">
          {result.healthObservations.map((entry, index) => <li key={entry.date + ':' + index}>
            <time dateTime={entry.date}>{new Date(entry.date).toLocaleDateString()}</time> · {entry.symptoms}
          </li>)}
        </ul> : <p className="text-muted-foreground">No symptom entries are linked to this batch.</p>}
      </section>
      <p className="text-xs text-muted-foreground">
        Last assessed <time dateTime={result.assessedAt}>{new Date(result.assessedAt).toLocaleString()}</time>
        {result.policyRevision && <> · Policy {result.policyRevision}</>}
      </p>
    </>}
  </div>;
}

export default function BatchHealthPredictions() {
  const [params] = useSearchParams();
  const requestedBatch = params.get('batch') ?? '';
  const batchId = useId();
  const [batches, setBatches] = useState<string[]>();
  const [selection, setSelection] = useState<{ route: string; batch: string }>();
  const preferredBatch = selection?.route === requestedBatch ? selection.batch : requestedBatch;
  const batch = batches?.includes(preferredBatch) ? preferredBatch : batches?.[0] ?? '';
  const [loadError, setLoadError] = useState(false);
  const [listVersion, setListVersion] = useState(0);
  useFarmDataRefresh(() => setListVersion(value => value + 1));

  useEffect(() => {
    const controller = new AbortController();
    void api.get<string[]>('/health/batches', { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setBatches(data);
        setLoadError(false);
      })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [listVersion]);

  return <Card>
    <CardHeader><CardTitle>Batch health assessment</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      {loadError && <div className="flex items-center gap-3 text-sm" role="status">
        Could not load batches.
        <Button size="sm" variant="outline" onClick={() => setListVersion(value => value + 1)}>Retry</Button>
      </div>}
      {!loadError && !batches && <p className="text-sm text-muted-foreground">Loading batches…</p>}
      {batches?.length === 0 && <p className="text-sm text-muted-foreground">No batches have been recorded.</p>}
      {batch && <>
        <div className="max-w-sm space-y-1">
          <Label htmlFor={batchId}>Batch</Label>
          <Select value={batch} onValueChange={value => setSelection({ route: requestedBatch, batch: value })}>
            <SelectTrigger id={batchId}><SelectValue /></SelectTrigger>
            <SelectContent>{batches?.map(number => <SelectItem key={number} value={number}>{number}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <CurrentAssessment key={batch} batchNumber={batch} />
      </>}
    </CardContent>
  </Card>;
}
