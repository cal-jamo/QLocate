import { Project, Node, SyntaxKind, type SourceFile, type CallExpression } from 'ts-morph';
import path from 'node:path';
import type { IAuditor } from '../core/interfaces.js';
import type { Finding, ScanResult } from '../core/types.js';
import { Logger } from '../core/logger.js';
import { type DetectionPattern, RSA_PATTERNS } from './patterns.js';
import { extractContextBlock } from './context-extractor.js';

export class CryptoAuditor implements IAuditor {
  private readonly patterns: DetectionPattern[];

  constructor(
    private readonly logger: Logger,
    patterns?: DetectionPattern[],
  ) {
    this.patterns = patterns ?? RSA_PATTERNS;
  }

  async scan(repoPath: string): Promise<ScanResult> {
    const start = performance.now();
    const absolutePath = path.resolve(repoPath);

    this.logger.info('AUDITOR', `Initializing ts-morph project for ${absolutePath}`);

    const project = new Project({ skipAddingFilesFromTsConfig: true });
    project.addSourceFilesAtPaths(path.join(absolutePath, 'src/**/*.ts'));

    const sourceFiles = project.getSourceFiles();
    this.logger.info('AUDITOR', `Loaded ${sourceFiles.length} TypeScript source file(s)`);

    const findings: Finding[] = [];
    let totalLines = 0;

    for (let i = 0; i < sourceFiles.length; i++) {
      const sf = sourceFiles[i];
      const relativePath = path.relative(absolutePath, sf.getFilePath());
      totalLines += sf.getEndLineNumber();

      this.logger.info('AUDITOR', `Scanning ${relativePath} (${i + 1} of ${sourceFiles.length})...`);

      const fileFindings = this.scanFile(sf, relativePath);
      findings.push(...fileFindings);
    }

    const durationMs = Math.round(performance.now() - start);

    this.logger.info('AUDITOR', '─'.repeat(50));
    this.logger.success(
      'AUDITOR',
      `Scan complete: ${findings.length} finding(s) across ${sourceFiles.length} file(s) in ${durationMs}ms`,
    );

    return {
      findings,
      scannedFiles: sourceFiles.length,
      totalLines,
      durationMs,
    };
  }

  private scanFile(sourceFile: SourceFile, relativePath: string): Finding[] {
    const findings: Finding[] = [];

    sourceFile.forEachDescendant((node) => {
      if (!Node.isCallExpression(node)) return;

      for (const pattern of this.patterns) {
        if (!pattern.match(node)) continue;

        const line = node.getStartLineNumber();
        const column = node.getStart() - node.getSourceFile().getFullText().lastIndexOf('\n', node.getStart());

        const finding: Finding = {
          filePath: relativePath,
          line,
          column,
          category: pattern.category,
          legacyAlgorithm: pattern.legacyAlgorithm,
          severity: pattern.severity,
          codeSnippet: node.getText(),
          contextBlock: extractContextBlock(node),
          detectedBy: 'ts-morph',
          aiReason: pattern.reason,
        };

        findings.push(finding);

        const severityTag = finding.severity === 'critical' ? 'CRITICAL' : 'HIGH';
        this.logger.flag(
          'FLAG',
          `${severityTag} — ${pattern.legacyAlgorithm} ${pattern.category} detected at ${relativePath}:${line}`,
        );
        this.logger.info(
          'AUDITOR',
          `  Pattern: ${pattern.name}`,
        );
        this.logger.info(
          'AUDITOR',
          `  Snippet: ${finding.codeSnippet.slice(0, 80)}${finding.codeSnippet.length > 80 ? '...' : ''}`,
        );

        break;
      }
    });

    return findings;
  }
}
