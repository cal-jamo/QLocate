import { classifyDiffLine, diffLineColor } from '../lib/diff';

interface DiffViewerProps {
  diff: string;
}

export function DiffViewer({ diff }: DiffViewerProps) {
  const lines = diff.split('\n');

  return (
    <pre className="max-h-[420px] overflow-auto whitespace-pre rounded-lg border border-[--panel-border] bg-[--surface-deep] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
      {lines.map((line, i) => {
        const kind = classifyDiffLine(line);
        return (
          <div key={`${i}-${line.slice(0, 40)}`} className={`${diffLineColor(kind)} break-all`}>
            {line || ' '}
          </div>
        );
      })}
    </pre>
  );
}
