import { ChevronDown } from 'lucide-react';
import { Accordion } from '../../ui/accordion';
import { DiffViewer } from '../../ui/diff-viewer';
import type { PatchReportDTO } from '../../types/scan';

interface PatchPanelProps {
  patch: PatchReportDTO;
  open: boolean;
  onToggle: () => void;
}

export function PatchPanel({ patch, open, onToggle }: PatchPanelProps) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/5"
      >
        <div>
          <p className="font-mono text-sm text-zinc-200">{patch.filePath}</p>
          <p className="text-xs text-zinc-600">
            {patch.findingCountForFile} finding(s) aggregated for this rewrite
            {patch.truncated ? ' \u00b7 diff summarized or truncated for size' : ''}
          </p>
        </div>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-zinc-500 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <Accordion open={open}>
        <div className="border-t border-[--panel-border]/80 px-3 pb-3 pt-2">
          <DiffViewer diff={patch.unifiedDiff} />
          <p className="mt-2 text-[11px] text-zinc-600">
            Review before merge: ensure runtime behavior matches your integrations; KEM encapsulation replaces direct RSA encrypt.
          </p>
        </div>
      </Accordion>
    </div>
  );
}
