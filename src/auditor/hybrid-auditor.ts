import type { IAuditor } from '../core/interfaces.js';
import type { Finding, FindingDetector, ScanResult } from '../core/types.js';
import { Logger } from '../core/logger.js';

export class HybridAuditor implements IAuditor {
  constructor(
    private readonly scanners: IAuditor[],
    private readonly logger: Logger,
  ) {}

  async scan(repoPath: string): Promise<ScanResult> {
    const start = performance.now();

    this.logger.info('HYBRID', `Running ${this.scanners.length} scanner(s) in parallel...`);

    const results = await Promise.all(
      this.scanners.map((s) => s.scan(repoPath).catch((err) => {
        this.logger.warn('HYBRID', `Scanner failed: ${err}`);
        return null;
      })),
    );

    const validResults = results.filter((r): r is ScanResult => r !== null);

    const mergedFindings: Finding[] = [];
    let totalFiles = 0;
    let totalLines = 0;

    for (const result of validResults) {
      totalFiles = Math.max(totalFiles, result.scannedFiles);
      totalLines = Math.max(totalLines, result.totalLines);
      mergedFindings.push(...result.findings);
    }

    const deduplicated = this.deduplicateMerged(mergedFindings);

    const durationMs = Math.round(performance.now() - start);

    this.logger.info('HYBRID', '─'.repeat(50));
    this.logger.success(
      'HYBRID',
      `Hybrid scan complete: ${deduplicated.length} unique finding(s) (${mergedFindings.length} raw, ${mergedFindings.length - deduplicated.length} duplicates removed) in ${durationMs}ms`,
    );

    return {
      findings: deduplicated,
      scannedFiles: totalFiles,
      totalLines,
      durationMs,
    };
  }

  /** Group by filePath + line + category; merge detectors and carry rationale. */
  private deduplicateMerged(findings: Finding[]): Finding[] {
    const buckets = new Map<string, Finding[]>();

    for (const f of findings) {
      const key = `${f.filePath}:${f.line}:${f.category}`;
      const arr = buckets.get(key) ?? [];
      arr.push(f);
      buckets.set(key, arr);
    }

    return [...buckets.values()].map((g) => this.mergeFindingGroup(g));
  }

  private mergeFindingGroup(group: Finding[]): Finding {
    if (group.length === 1) {
      const f = group[0];
      return { ...f, detectedBy: f.detectedBy ?? 'llm' };
    }

    const hasMorph = group.some((f) => f.detectedBy === 'ts-morph');
    const hasLlm = group.some((f) => f.detectedBy === 'llm');

    let detectedBy: FindingDetector = 'llm';
    if (hasMorph && hasLlm) detectedBy = 'both';
    else if (hasMorph) detectedBy = 'ts-morph';

    const bySeverity = [...group].sort((a, b) => this.severityRank(b.severity) - this.severityRank(a.severity));
    const severity = bySeverity[0].severity;

    const morphFinding = group.find((f) => f.detectedBy === 'ts-morph');
    const llmFinding = group.find((f) => f.detectedBy === 'llm');

    const baseMorph = morphFinding ?? bySeverity[0];
    const base = {
      ...baseMorph,
      severity,
      detectedBy,
      aiReason: llmFinding?.aiReason,
    };

    if (detectedBy === 'both' && morphFinding && llmFinding) {
      return {
        ...base,
        codeSnippet:
          morphFinding.codeSnippet.length >= llmFinding.codeSnippet.length
            ? morphFinding.codeSnippet
            : llmFinding.codeSnippet,
        contextBlock:
          morphFinding.contextBlock.length >= llmFinding.contextBlock.length
            ? morphFinding.contextBlock
            : llmFinding.contextBlock,
      };
    }

    return base;
  }

  private severityRank(s: string): number {
    return s === 'critical' ? 3 : s === 'high' ? 2 : 1;
  }
}
