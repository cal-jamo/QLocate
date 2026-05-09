import type { IAuditor, IUpgrader, IPRGenerator } from './core/interfaces.js';
import type { RepoTarget, ScanResult, PatchedFile } from './core/types.js';
import { Logger } from './core/logger.js';

export interface PipelineResult {
  scan: ScanResult;
  patches?: PatchedFile[];
  prUrl?: string;
}

export class Pipeline {
  constructor(
    private readonly auditor: IAuditor,
    private readonly upgrader: IUpgrader | null,
    private readonly prGenerator: IPRGenerator | null,
    private readonly logger: Logger,
  ) {}

  async run(repoPath: string, target?: RepoTarget): Promise<PipelineResult> {
    this.logger.info('PIPELINE', '═'.repeat(50));
    this.logger.info('PIPELINE', 'Q-Day Auditor — Post-Quantum Migration Agent');
    this.logger.info('PIPELINE', '═'.repeat(50));
    this.logger.info('PIPELINE', `Target repository: ${repoPath}`);

    // Phase 1: Audit
    this.logger.info('PIPELINE', 'Phase 1/3 — Static Analysis (Auditor)');
    const scan = await this.auditor.scan(repoPath);

    if (scan.findings.length === 0) {
      this.logger.success('PIPELINE', 'No legacy cryptography detected. Repository is clean.');
      return { scan };
    }

    this.logger.warn(
      'PIPELINE',
      `Found ${scan.findings.length} legacy crypto usage(s) requiring PQC migration`,
    );

    // Phase 2: Upgrade (if upgrader is available)
    let patches: PatchedFile[] | undefined;
    if (this.upgrader) {
      this.logger.info('PIPELINE', 'Phase 2/3 — AI-Powered Code Rewrite (Upgrader)');
      patches = await this.upgrader.upgrade(scan.findings);
      this.logger.success('PIPELINE', `Upgraded ${patches.length} file(s) to ML-KEM-768`);
    } else {
      this.logger.warn('PIPELINE', 'Phase 2/3 — Skipped (no upgrader configured)');
    }

    // Phase 3: PR Generation (if generator + patches available)
    let prUrl: string | undefined;
    if (this.prGenerator && patches && target) {
      this.logger.info('PIPELINE', 'Phase 3/3 — GitHub PR Generation');
      prUrl = await this.prGenerator.createPR(patches, target);
      this.logger.success('PIPELINE', `Pull Request opened: ${prUrl}`);
    } else {
      this.logger.warn('PIPELINE', 'Phase 3/3 — Skipped (no PR generator configured)');
    }

    this.logger.info('PIPELINE', '═'.repeat(50));
    this.logger.success('PIPELINE', 'Pipeline complete.');
    return { scan, patches, prUrl };
  }
}
