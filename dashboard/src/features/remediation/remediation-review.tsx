import { useMemo, useState } from 'react';
import { FileCode2, Layers } from 'lucide-react';
import type { FindingDetailDTO, ScanResult, ScanStatus } from '../../types/scan';
import { severityOrder } from '../../lib/finding-explanation';
import { FindingRow } from './finding-row';
import { PatchPanel } from './patch-panel';

interface RemediationReviewProps {
  result: ScanResult | null;
  status: ScanStatus;
}

export function RemediationReview({ result, status }: RemediationReviewProps) {
  const [openFinding, setOpenFinding] = useState<string | null>(null);
  const [openPatch, setOpenPatch] = useState<string | null>(null);

  const sortedByFile = useMemo(() => {
    if (!result?.findings?.length) return [];
    const list = [...result.findings].sort((a, b) => {
      const s = severityOrder(a.severity) - severityOrder(b.severity);
      if (s !== 0) return s;
      return a.line - b.line;
    });
    const map = new Map<string, FindingDetailDTO[]>();
    for (const f of list) {
      const arr = map.get(f.filePath) ?? [];
      arr.push(f);
      map.set(f.filePath, arr);
    }
    return [...map.entries()];
  }, [result?.findings]);

  if (!result && status !== 'done') return null;

  const noFindings = status === 'done' && result && result.findingCount === 0;

  return (
    <section>
      <h2 className="mb-4 text-lg font-semibold text-zinc-300">Remediation Review</h2>

      {!result ? (
        <p className="text-sm text-zinc-600">Run a scan to see flagged locations and suggested rewrites.</p>
      ) : noFindings ? (
        <p className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-200/90">
          No legacy crypto patterns surfaced in this run. Nothing to remediate here.
        </p>
      ) : (
        <div className="space-y-6">
          {/* Findings accordion */}
          <div className="rounded-xl border border-[--panel-border] bg-[--panel-surface] ring-1 ring-white/5">
            <div className="flex items-center gap-2 border-b border-[--panel-border] px-4 py-3">
              <Layers className="h-4 w-4 text-blue-400" />
              <span className="text-sm font-medium text-zinc-300">
                Flagged usages ({result.findingCount})
              </span>
            </div>
            <div className="divide-y divide-[--panel-border]/80">
              {sortedByFile.map(([filePath, findings]) => (
                <div key={filePath}>
                  <div className="flex items-center gap-2 bg-black/20 px-4 py-2 text-xs font-mono text-cyan-400/90">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                    {filePath}
                  </div>
                  <ul className="px-2 py-2">
                    {findings.map((f) => {
                      const key = `${f.filePath}:${f.line}:${f.category}`;
                      return (
                        <FindingRow
                          key={key}
                          finding={f}
                          open={openFinding === key}
                          onToggle={() => setOpenFinding(openFinding === key ? null : key)}
                        />
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Patch diffs */}
          {result.patchReports.length > 0 && (
            <div className="rounded-xl border border-[--panel-border] bg-[--panel-surface] ring-1 ring-white/5">
              <div className="flex flex-wrap items-center gap-2 border-b border-[--panel-border] px-4 py-3">
                <Layers className="h-4 w-4 text-violet-400" />
                <span className="text-sm font-medium text-zinc-300">
                  Proposed code changes ({result.patchReports.length} file(s))
                </span>
              </div>
              <div className="divide-y divide-[--panel-border]/80">
                {result.patchReports.map((p) => (
                  <PatchPanel
                    key={p.filePath}
                    patch={p}
                    open={openPatch === p.filePath}
                    onToggle={() => setOpenPatch(openPatch === p.filePath ? null : p.filePath)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
