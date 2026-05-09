import { Clock, DollarSign } from 'lucide-react';
import { MetricCard } from '../../ui/card';
import type { ScanResult } from '../../types/scan';

const HOURS_PER_FINDING = 4;
const COST_PER_HOUR = 75;

interface ROICalculatorProps {
  result: ScanResult | null;
}

export function ROICalculator({ result }: ROICalculatorProps) {
  const fc = result?.findingCount ?? null;
  const hoursSaved = fc != null ? fc * HOURS_PER_FINDING : null;
  const costSavings = hoursSaved != null ? hoursSaved * COST_PER_HOUR : null;

  return (
    <div>
      <h2 className="mb-4 text-lg font-semibold text-zinc-300">ROI Impact</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetricCard
          title="Manual Engineering Hours Saved"
          value={hoursSaved != null ? `${hoursSaved} hrs` : '\u2014'}
          icon={Clock}
          variant="success"
        />
        <MetricCard
          title="Estimated Cost Savings"
          value={costSavings != null ? `$${costSavings.toLocaleString()}` : '\u2014'}
          icon={DollarSign}
          variant="success"
        />
      </div>
    </div>
  );
}
