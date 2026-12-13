import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import api from '@/services/api';
import { useFarmDataRefresh } from '@/hooks/useFarmDataRefresh';

const indicators = {
  mortalityPercent: { label: 'Recorded mortality', unit: '%' },
  feedKgPerWeanedPiglet: { label: 'Feed per weaned piglet', unit: ' kg' },
  averageWeightKg: { label: 'Average weaning weight', unit: ' kg' },
};
type Indicator = keyof typeof indicators;

const riskLabels = { NORMAL: 'Normal', AT_RISK: 'At Risk', CRITICAL: 'Critical' };
const riskVariants = { NORMAL: 'default', AT_RISK: 'secondary', CRITICAL: 'destructive' } as const;
type Risk = keyof typeof riskLabels;
type AlertRisk = Exclude<Risk, 'NORMAL'>;
type ModelExplanation = {
  method: 'INTEGRATED_GRADIENTS';
  contributions: { feature: Indicator; contribution: number }[];
};

const fallbackReasons = {
  model_not_configured: 'The LSTM service is not configured.',
  model_unavailable: 'The LSTM service is unavailable.',
  model_retraining: 'The LSTM model is retraining.',
  model_invalid_output: 'The LSTM service returned an invalid prediction.',
};
type FallbackReason = keyof typeof fallbackReasons;

type Assessment = { indicators: Record<Indicator, number | null>; checked_at: string } & (
  | { source: 'LSTM'; risk: Risk; evidence: { modelVersion: string; explanation?: ModelExplanation | null } }
  | { source: 'RULE_BASED'; risk: Risk; evidence: {
      reason: FallbackReason;
      policy: { revision: string } & Record<Indicator, { atRisk: number; critical: number }>;
      signals: { indicator: Indicator; severity: AlertRisk }[];
      missing: Indicator[];
    } }
  | { source: null; risk: null; fallbackReason: FallbackReason; reason: 'thresholds_not_configured' | 'insufficient_indicators'; missing?: Indicator[] }
);

const assessmentIntervalMs = 60_000;
const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function ModelAlertExplanation({ risk, explanation }: { risk: AlertRisk; explanation?: ModelExplanation | null }) {
  if (!explanation) {
    return <p className="text-sm text-muted-foreground">A model explanation is unavailable for this alert.</p>;
  }

  const features = explanation.contributions.filter(item => item.contribution !== 0).slice(0, 3);
  const largest = Math.abs(features[0]?.contribution ?? 0);
  return (
    <div className="space-y-2 rounded-md border p-3">
      <h3 className="text-sm font-medium">Why the model flagged this batch</h3>
      {features.length === 0 ? (
        <p className="text-sm text-muted-foreground">No feature had a net effect across the input sequence.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            These inputs raised or lowered the model score for {riskLabels[risk]} compared with its reference sequence.
            Longer bars show a larger influence.
          </p>
          <ul aria-label="Features ranked by influence" className="space-y-2">
            {features.map(({ feature, contribution }) => {
              const raised = contribution > 0;
              return (
                <li key={feature} className="space-y-1">
                  <div className="flex flex-wrap justify-between gap-x-3 text-sm">
                    <span>{indicators[feature].label}</span>
                    <span className="text-muted-foreground">{raised ? 'Raised the score' : 'Lowered the score'}</span>
                  </div>
                  <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${raised ? 'bg-amber-600' : 'bg-blue-600'}`}
                      style={{ width: `${100 * (Math.abs(contribution) / largest)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="text-xs text-muted-foreground">Model explanation using Integrated Gradients</p>
    </div>
  );
}

function BatchAssessment({ batchNumber }: { batchNumber: string }) {
  const [assessment, setAssessment] = useState<Assessment>();
  const [unavailable, setUnavailable] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState(true);
  useFarmDataRefresh(() => setRefresh(value => value + 1));

  useEffect(() => {
    let timer: number | undefined;
    const controller = new AbortController();
    const check = async () => {
      setPending(true);
      try {
        const { data } = await api.post<Assessment>('/health/batch-predictions', { batchNumber }, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setAssessment(data);
        setUnavailable(false);
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      } finally {
        if (!controller.signal.aborted) {
          setPending(false);
          timer = window.setTimeout(check, assessmentIntervalMs);
        }
      }
    };
    void check();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [batchNumber, refresh]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {assessment?.risk && <Badge variant={riskVariants[assessment.risk]}>{riskLabels[assessment.risk]}</Badge>}
        {assessment?.source === null && <Badge variant="outline">Assessment unavailable</Badge>}
        {assessment?.source && (
          <Badge variant="outline">{assessment.source === 'LSTM' ? 'LSTM prediction' : 'Rule-based fallback'}</Badge>
        )}
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => setRefresh(value => value + 1)}>
          {pending ? 'Checking…' : 'Check now'}
        </Button>
      </div>
      {unavailable && <p role="status" className="text-sm text-muted-foreground">Could not refresh this batch. The next check will retry automatically.</p>}
      {assessment && (
        <>
          <dl className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(indicators) as Indicator[]).map(key => (
              <div key={key} className="rounded-md border p-2">
                <dt className="text-sm text-muted-foreground">{indicators[key].label}</dt>
                <dd className="font-medium">
                  {assessment.indicators[key] === null
                    ? 'Unavailable' : numberFormat.format(assessment.indicators[key]) + indicators[key].unit}
                </dd>
              </div>
            ))}
          </dl>
          {assessment.source === 'LSTM' && (
            <>
              {assessment.risk !== 'NORMAL' && (
                <ModelAlertExplanation risk={assessment.risk} explanation={assessment.evidence.explanation} />
              )}
              <p className="text-sm text-muted-foreground">Model version {assessment.evidence.modelVersion}</p>
            </>
          )}
          {assessment.source === 'RULE_BASED' && (
            <div className="space-y-1 text-sm text-muted-foreground">
              <p>{fallbackReasons[assessment.evidence.reason]} Using policy {assessment.evidence.policy.revision}.</p>
              {assessment.evidence.signals.length > 0 && (
                <>
                  <h3 className="font-medium text-foreground">Thresholds that triggered this alert</h3>
                  <ul className="list-disc pl-5">
                    {assessment.evidence.signals.map(({ indicator, severity }) => {
                      const { label, unit } = indicators[indicator];
                      const rule = assessment.evidence.policy[indicator];
                      const cutoff = severity === 'CRITICAL' ? rule.critical : rule.atRisk;
                      return (
                        <li key={indicator}>
                          {label} reached the {riskLabels[severity]} threshold of {numberFormat.format(cutoff)}{unit}.
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
              {assessment.evidence.missing.length > 0 && <p>Some indicators are missing. Recorded indicators determine this alert.</p>}
            </div>
          )}
          {assessment.source === null && (
            <p className="text-sm text-muted-foreground">
              {assessment.reason === 'thresholds_not_configured' && assessment.fallbackReason === 'model_not_configured'
                ? 'Batch assessment requires a configured LSTM service or approved farm thresholds.'
                : `${fallbackReasons[assessment.fallbackReason]} ${assessment.reason === 'thresholds_not_configured'
                  ? 'Approved fallback thresholds are required while the model is unavailable.'
                  : 'More recorded indicators are needed to assess this batch.'}`}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Last checked <time dateTime={assessment.checked_at}>{new Date(assessment.checked_at).toLocaleString()}</time>
          </p>
        </>
      )}
    </div>
  );
}

export default function BatchHealthPredictions() {
  const [batches, setBatches] = useState<string[]>();
  const [batch, setBatch] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [listVersion, setListVersion] = useState(0);
  useFarmDataRefresh(() => setListVersion(value => value + 1));

  useEffect(() => {
    const controller = new AbortController();
    api.get<string[]>('/health/batch-predictions', { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setBatches(data);
        setBatch(current => data.includes(current) ? current : data[0] ?? '');
        setLoadError(false);
      })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [listVersion]);

  return (
    <Card>
      <CardHeader><CardTitle>Batch health risk</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {loadError && <p role="status" className="text-sm text-muted-foreground">Could not load weaning batches.</p>}
        {!loadError && !batches && <p className="text-sm text-muted-foreground">Loading weaning batches…</p>}
        {batches?.length === 0 && <p className="text-sm text-muted-foreground">No weaning batches are recorded.</p>}
        {batch && (
          <>
            <div className="max-w-xs space-y-1">
              <Label htmlFor="health-batch">Weaning batch</Label>
              <Select value={batch} onValueChange={setBatch}>
                <SelectTrigger id="health-batch"><SelectValue /></SelectTrigger>
                <SelectContent>{batches?.map(number => <SelectItem key={number} value={number}>{number}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <BatchAssessment key={batch} batchNumber={batch} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
