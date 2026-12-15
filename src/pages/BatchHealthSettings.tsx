import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { publishFarmDataUpdate } from '@/lib/farmDataUpdates';
import { thresholdFields, type HealthPolicy, type ThresholdKey } from '@/lib/healthAssessment';
import api, { authErrorMessage } from '@/services/api';

type ActivePolicy = {
  source: 'settings' | 'environment';
  policy: HealthPolicy;
  updatedAt: string | null;
};
type PolicyAudit = { id: number; policy: HealthPolicy; created_at: string; created_by_username: string };
type PolicyResponse = { active: ActivePolicy | null; audit: PolicyAudit[] };
type FormPolicy = { revision: string; basis: string } & Record<ThresholdKey, { atRisk: string; critical: string }>;

function formValues(policy?: HealthPolicy): FormPolicy {
  return {
    revision: policy?.revision ?? '', basis: policy?.basis ?? '',
    mortalityPercent: { atRisk: String(policy?.mortalityPercent.atRisk ?? ''), critical: String(policy?.mortalityPercent.critical ?? '') },
    feedKgPerWeanedPiglet: { atRisk: String(policy?.feedKgPerWeanedPiglet.atRisk ?? ''), critical: String(policy?.feedKgPerWeanedPiglet.critical ?? '') },
    averageWeightKg: { atRisk: String(policy?.averageWeightKg.atRisk ?? ''), critical: String(policy?.averageWeightKg.critical ?? '') },
  };
}

export default function BatchHealthSettings() {
  const [configuration, setConfiguration] = useState<PolicyResponse>();
  const [form, setForm] = useState<FormPolicy>(() => formValues());
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    void api.get<PolicyResponse>('/health/batch-health-policy', { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setConfiguration(data);
        setForm(formValues(data.active?.policy));
      })
      .catch(error => {
        if (!controller.signal.aborted) setLoadError(authErrorMessage(error, 'Could not load threshold settings.'));
      });
    return () => controller.abort();
  }, [refresh]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaved(false);
    setSaveError('');
    try {
      const thresholds = Object.fromEntries(thresholdFields.map(({ key }) => [key, {
        atRisk: Number(form[key].atRisk),
        critical: Number(form[key].critical),
      }]));
      await api.put('/health/batch-health-policy', { revision: form.revision, basis: form.basis, ...thresholds });
      setSaved(true);
      setRefresh(value => value + 1);
      publishFarmDataUpdate();
    } catch (failure) {
      setSaveError(authErrorMessage(failure, 'Could not save the thresholds.'));
    } finally {
      setSaving(false);
    }
  }

  return <div className="space-y-4">
    <Link className="text-sm text-primary underline" to="/settings">Back to Settings</Link>
    <h1 className="text-2xl font-bold">Batch health thresholds</h1>
    {loadError && <div className="flex gap-3" role="alert">
      <span>{loadError}</span>
      <Button variant="outline" size="sm" onClick={() => setRefresh(value => value + 1)}>Retry</Button>
    </div>}
    {!configuration && !loadError && <p role="status">Loading threshold settings…</p>}
    {configuration && !loadError && <>
      <Card>
        <CardHeader><CardTitle>Farm-approved policy</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {configuration.active?.updatedAt
              ? 'Last updated ' + new Date(configuration.active.updatedAt).toLocaleString()
              : configuration.active?.source === 'environment'
                ? 'Using an environment policy. Save here to replace it and begin recording changes.'
                : 'No thresholds are configured. Enter values approved for this farm.'}
          </p>
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">Policy revision
                <Input required maxLength={120} value={form.revision} onChange={e => setForm(f => ({ ...f, revision: e.target.value }))} />
              </label>
              <label className="grid gap-1 text-sm">Approval or source reference
                <Input required maxLength={500} value={form.basis} onChange={e => setForm(f => ({ ...f, basis: e.target.value }))} />
              </label>
            </div>
            {thresholdFields.map(({ key, label, help }) => <fieldset className="space-y-2 border-t pt-3" key={key}>
              <legend className="px-1 text-sm font-medium">{label}</legend>
              <p className="text-xs text-muted-foreground">{help}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['atRisk', 'critical'] as const).map(field => <label key={field} className="grid gap-1 text-sm">
                  {field === 'atRisk' ? 'Warning threshold' : 'Critical threshold'}
                  <Input required type="number" step="any" min="0" max={key === 'mortalityPercent' ? 100 : undefined}
                    value={form[key][field]} onChange={e => setForm(f => ({ ...f, [key]: { ...f[key], [field]: e.target.value } }))} />
                </label>)}
              </div>
            </fieldset>)}
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save policy'}</Button>
            {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
            {saved && <p role="status" className="text-sm">Policy saved. New assessments use these thresholds.</p>}
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Recent threshold changes</CardTitle></CardHeader>
        <CardContent>
          {configuration.audit.length === 0 ? <p className="text-sm text-muted-foreground">No policy changes recorded yet.</p> :
            <ol className="space-y-3 text-sm">
              {configuration.audit.map(entry => <li className="border-b pb-2" key={entry.id}>
                <details>
                  <summary className="cursor-pointer">{entry.policy.revision} · {entry.created_by_username} · {new Date(entry.created_at).toLocaleString()}</summary>
                  <p className="my-2">{entry.policy.basis}</p>
                  <ul className="space-y-1">{thresholdFields.map(({ key, label }) => <li key={key}>
                    {label} · Warning {entry.policy[key].atRisk} · Critical {entry.policy[key].critical}
                  </li>)}</ul>
                </details>
              </li>)}
            </ol>}
        </CardContent>
      </Card>
    </>}
  </div>;
}
