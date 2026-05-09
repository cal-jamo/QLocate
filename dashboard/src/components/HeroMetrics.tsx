import { Code2, ShieldAlert, GitPullRequest, BadgeCheck } from 'lucide-react';
import MetricCard from './MetricCard';
import type { ScanResult } from '../hooks/useScanStream';

interface HeroMetricsProps {
  result: ScanResult | null;
}

export default function HeroMetrics({ result }: HeroMetricsProps) {
  const count = result?.findingCount ?? null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        title="Scanned Lines of Code"
        value={result?.totalLines ?? '—'}
        icon={Code2}
      />
      <MetricCard
        title="PQC Vulnerabilities Found"
        value={count ?? '—'}
        icon={ShieldAlert}
        variant={count !== null && count > 0 ? 'danger' : 'default'}
      />
      <MetricCard
        title="Automated PRs Generated"
        value={result?.prUrl ? 1 : '—'}
        icon={GitPullRequest}
        variant={result?.prUrl ? 'success' : 'default'}
      />
      <MetricCard
        title="Compliance Status"
        value={
          result ? (count === 0 ? 'FIPS 203 Compliant' : 'FIPS 203 Pending') : '—'
        }
        icon={BadgeCheck}
        variant={
          result ? (count === 0 ? 'success' : 'warning') : 'default'
        }
      />
    </div>
  );
}
