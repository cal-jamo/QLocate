export type DiffLineKind = 'added' | 'removed' | 'hunk' | 'context';

export function classifyDiffLine(line: string): DiffLineKind {
  if (line.startsWith('+') && !line.startsWith('+++')) return 'added';
  if (line.startsWith('-') && !line.startsWith('---')) return 'removed';
  if (line.startsWith('@@')) return 'hunk';
  return 'context';
}

export function diffLineColor(kind: DiffLineKind): string {
  switch (kind) {
    case 'added':
      return 'text-emerald-400';
    case 'removed':
      return 'text-rose-400';
    case 'hunk':
      return 'text-cyan-400/90';
    default:
      return 'text-zinc-400';
  }
}
