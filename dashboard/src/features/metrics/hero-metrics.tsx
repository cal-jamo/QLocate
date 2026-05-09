import { Code2, ShieldAlert, GitPullRequest, BadgeCheck } from 'lucide-react';
import { MetricCard } from '../../ui/card';
import type { ScanResult } from '../../types/scan';

interface HeroMetricsProps {
  result: ScanResult | null;
}

export function HeroMetrics({ result }: HeroMetricsProps) {
  const count = result?.findingCount ?? null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        title="Scanned Lines of Code"
        value={result?.totalLines ?? '\u2014'}
        icon={Code2}
      />
      <MetricCard
        title="PQC Vulnerabilities Found"
        value={count ?? '\u2014'}
        icon={ShieldAlert}
        variant={count !== null && count > 0 ? 'danger' : 'default'}
      />
      <MetricCard
        title="Automated PRs Generated"
        value={result?.prUrl ? 1 : '\u2014'}
        icon={GitPullRequest}
        variant={result?.prUrl ? 'success' : 'default'}
      />
      <MetricCard
        title="Compliance Status"
        value={result ? (count === 0 ? 'FIPS 203 Compliant' : 'FIPS 203 Pending') : '\u2014'}
        icon={BadgeCheck}
        variant={result ? (count === 0 ? 'success' : 'warning') : 'default'}
      />
    </div>
  );
}
