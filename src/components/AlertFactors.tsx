import type { Assessment } from '@/lib/healthAssessment';

const featureLabels: Record<string, string> = {
  mortalityPercent: 'Mortality',
  feedKgPerWeanedPiglet: 'Feed per weaned piglet',
  averageWeightKg: 'Average weaning weight',
};
const score = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 3, signDisplay: 'exceptZero' });

export default function AlertFactors({ risk, source, evidence }: Pick<Assessment, 'risk' | 'source' | 'evidence'>) {
  if (risk !== 'AT_RISK' && risk !== 'CRITICAL') return null;
  if (source === 'LSTM') {
    const contributions = evidence?.explanation?.contributions;
    if (!contributions?.length) return <p className="text-xs text-muted-foreground">Feature contributions are unavailable for this saved alert.</p>;
    return <div className="space-y-1 text-xs">
      <p className="font-medium">Top contributing features</p>
      <ol className="list-decimal space-y-0.5 pl-5">
        {contributions.slice(0, 3).map(({ feature, contribution }) => (
          <li key={feature}>{featureLabels[feature] ?? feature} ({score.format(contribution)})</li>
        ))}
      </ol>
      <p className="text-muted-foreground">Integrated gradients. Positive values raise the score for this risk class.</p>
    </div>;
  }
  const triggers = evidence?.findings?.filter(({ level }) => level === 'critical' || level === 'warning');
  if (!triggers?.length) return <p className="text-xs text-muted-foreground">Trigger details are unavailable for this saved alert.</p>;
  return <div className="space-y-1 text-xs">
    <p className="font-medium">Triggered farm thresholds</p>
    <ul className="list-disc space-y-0.5 pl-5">
      {triggers.map(({ indicator, message }) => <li key={indicator}>{message}</li>)}
    </ul>
  </div>;
}
