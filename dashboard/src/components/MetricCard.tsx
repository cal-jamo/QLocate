import type { LucideIcon } from 'lucide-react';

export type CardVariant = 'default' | 'danger' | 'success' | 'warning';

interface MetricCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  variant?: CardVariant;
}

const VARIANT_STYLES: Record<CardVariant, { icon: string; value: string; glow: string }> = {
  default: {
    icon: 'text-blue-400',
    value: 'text-zinc-100',
    glow: 'hover:shadow-[0_0_15px_rgba(59,130,246,0.08)]',
  },
  danger: {
    icon: 'text-red-400',
    value: 'text-red-400',
    glow: 'hover:shadow-[0_0_15px_rgba(239,68,68,0.12)]',
  },
  success: {
    icon: 'text-emerald-400',
    value: 'text-emerald-400',
    glow: 'hover:shadow-[0_0_15px_rgba(52,211,153,0.1)]',
  },
  warning: {
    icon: 'text-amber-400',
    value: 'text-amber-400',
    glow: 'hover:shadow-[0_0_15px_rgba(251,191,36,0.1)]',
  },
};

export default function MetricCard({ title, value, icon: Icon, variant = 'default' }: MetricCardProps) {
  const styles = VARIANT_STYLES[variant];

  return (
    <div
      className={`
        rounded-xl border border-[#1e1e2e] bg-[#111118] p-6
        ring-1 ring-white/5 transition-all duration-300
        ${styles.glow}
      `}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-zinc-400">{title}</p>
        <Icon className={`h-5 w-5 ${styles.icon}`} />
      </div>
      <p className={`mt-3 text-3xl font-semibold tracking-tight ${styles.value}`}>
        {typeof value === 'number' ? value.toLocaleString() : value}
      </p>
    </div>
  );
}
