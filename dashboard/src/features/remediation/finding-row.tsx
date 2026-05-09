import { ChevronDown, Sparkles } from 'lucide-react';
import { SeverityBadge, DetectorBadge } from '../../ui/badge';
import { Accordion } from '../../ui/accordion';
import { explainFinding } from '../../lib/finding-explanation';
import type { FindingDetailDTO } from '../../types/scan';

interface FindingRowProps {
  finding: FindingDetailDTO;
  open: boolean;
  onToggle: () => void;
}

export function FindingRow({ finding: f, open, onToggle }: FindingRowProps) {
  return (
    <li className="mb-2 last:mb-0">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-white/5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
      >
        <span className="font-mono text-xs text-zinc-300">
          L{f.line}: <span className="text-zinc-100">{f.legacyAlgorithm}</span>
          <span className="text-zinc-500"> &middot; {f.category.replace(/-/g, ' ')}</span>
        </span>
        <span className="mt-1 flex flex-wrap gap-2 sm:mt-0">
          <SeverityBadge severity={f.severity} />
          <DetectorBadge detector={f.detectedBy} />
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      <Accordion open={open}>
        <div className="space-y-3 px-4 pb-3 pt-1 text-sm leading-relaxed text-zinc-400">
          {f.aiReason && (
            <div className="flex gap-2.5 rounded-lg border border-violet-500/15 bg-violet-500/5 p-3">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
              <div className="space-y-1 text-xs text-violet-100/95">
                <p className="font-medium text-violet-300">Why this was flagged</p>
                <p>{f.aiReason}</p>
              </div>
            </div>
          )}
          <div className="rounded-lg border border-cyan-500/10 bg-cyan-500/5 p-3">
            <p className="mb-1 text-xs font-medium text-cyan-300">Migration rationale</p>
            <p className="text-xs text-cyan-100/80">{explainFinding(f)}</p>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-600">
              Vulnerable code
            </p>
            <pre className="overflow-x-auto rounded-lg border border-[--panel-border] bg-black/30 p-2 font-mono text-xs text-zinc-300 whitespace-pre-wrap">
              {f.codeSnippet}
            </pre>
          </div>
          {f.contextBlock && f.contextBlock !== f.codeSnippet && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-600">
                Surrounding context
              </p>
              <pre className="max-h-48 overflow-auto rounded-lg border border-[--panel-border] bg-black/30 p-2 font-mono text-[11px] text-zinc-400 whitespace-pre-wrap">
                {f.contextBlock}
              </pre>
            </div>
          )}
        </div>
      </Accordion>
    </li>
  );
}
