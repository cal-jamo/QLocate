import { createTwoFilesPatch } from 'diff';
import type { Finding, PatchedFile } from './types.js';

const MAX_PAIR_BYTES = 256 * 1024;
const MAX_DIFF_CHARS = 200 * 1024;

export interface PatchReportDTO {
  filePath: string;
  findingCountForFile: number;
  unifiedDiff: string;
  truncated: boolean;
}

function truncateDiff(diff: string, maxChars: number): string {
  if (diff.length <= maxChars) return diff;
  return `${diff.slice(0, maxChars)}\n\n… [diff truncated for size — open the PR on GitHub for full view]`;
}

export function buildPatchReports(patches: PatchedFile[] | undefined): PatchReportDTO[] {
  if (!patches?.length) return [];

  return patches.map((p) => {
    const combined = (p.originalSource?.length ?? 0) + (p.patchedSource?.length ?? 0);
    const linesSummary = (p.findings ?? [])
      .slice(0, 30)
      .map((f) => `  L${f.line} ${f.legacyAlgorithm} (${f.category})`);

    let truncated = combined > MAX_PAIR_BYTES;

    let unifiedDiff: string;

    if (truncated) {
      unifiedDiff = [
        `# ${p.filePath}`,
        `# Diff omitted: original+patched exceeds ${MAX_PAIR_BYTES / 1024} KB combined.`,
        '# Flagged locations in this file:',
        ...linesSummary,
        ...(p.findings!.length > 30 ? [`  … +${p.findings!.length - 30} more`] : []),
        '',
      ].join('\n');
    } else {
      unifiedDiff = createTwoFilesPatch(
        `a/${p.filePath}`,
        `b/${p.filePath}`,
        p.originalSource,
        p.patchedSource,
      );
      if (unifiedDiff.length > MAX_DIFF_CHARS) {
        unifiedDiff = truncateDiff(unifiedDiff, MAX_DIFF_CHARS);
        truncated = true;
      }
    }

    return {
      filePath: p.filePath,
      findingCountForFile: p.findings?.length ?? 0,
      unifiedDiff,
      truncated,
    };
  });
}

/** Strip large fields — findings are already bounded by scan. */
export function serializeFindingsForClient(findings: Finding[]) {
  return findings.map((f) => ({
    filePath: f.filePath,
    line: f.line,
    column: f.column,
    category: f.category,
    legacyAlgorithm: f.legacyAlgorithm,
    codeSnippet: f.codeSnippet.slice(0, 2000),
    contextBlock: f.contextBlock.slice(0, 8000),
    severity: f.severity,
    detectedBy: f.detectedBy ?? 'llm',
    aiReason: f.aiReason ? f.aiReason.slice(0, 1500) : undefined,
  }));
}
