import type { FindingDetector, FindingSeverity } from '../types/scan';
import { detectorLabel } from '../lib/finding-explanation';

interface BadgeProps {
  label: string;
  className?: string;
}

export function Badge({ label, className = '' }: BadgeProps) {
  return (
    <span
      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${className}`}
    >
      {label}
    </span>
  );
}

const SEVERITY_STYLES: Record<FindingSeverity, string> = {
  critical: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  high: 'border-orange-500/30 bg-orange-500/10 text-orange-200',
  medium: 'border-yellow-500/25 bg-yellow-500/10 text-yellow-200',
};

export function SeverityBadge({ severity }: { severity: FindingSeverity }) {
  return <Badge label={severity} className={SEVERITY_STYLES[severity]} />;
}

const DETECTOR_STYLES: Record<FindingDetector, string> = {
  'ts-morph': 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  both: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200',
  llm: 'border-violet-500/30 bg-violet-500/10 text-violet-200',
};

export function DetectorBadge({ detector }: { detector: FindingDetector }) {
  return <Badge label={detectorLabel(detector)} className={DETECTOR_STYLES[detector]} />;
}
