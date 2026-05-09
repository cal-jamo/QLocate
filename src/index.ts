import path from 'node:path';
import { Octokit } from '@octokit/rest';
import { Logger } from './core/logger.js';
import { NodeFileSystem } from './core/filesystem.js';
import { CryptoAuditor } from './auditor/scanner.js';
import { AIScanner } from './auditor/ai-scanner.js';
import { HybridAuditor } from './auditor/hybrid-auditor.js';
import { Upgrader } from './upgrader/upgrader.js';
import { createLLMProvider, type ProviderName } from './upgrader/provider-factory.js';
import { PRGenerator } from './pr-generator/pr-generator.js';
import { Pipeline } from './pipeline.js';
import type { IPRGenerator as IPRGen } from './core/interfaces.js';
import type { RepoTarget } from './core/types.js';

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : undefined;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

async function main() {
  const targetPath = getArg('--target') ?? './target-repo';
  const repoSlug = getArg('--repo');
  const providerFlag = getArg('--provider') as ProviderName | undefined;
  const skipPR = hasFlag('--skip-pr');

  // --mock is a shorthand for --provider mock
  const provider = hasFlag('--mock') ? 'mock' as ProviderName : providerFlag;

  const logger = new Logger();
  const fs = new NodeFileSystem();

  // --- LLM Provider (auto-detect or explicit) ---
  const llmProvider = createLLMProvider(provider, logger);

  // --- Modules ---
  const resolvedTarget = path.resolve(targetPath);
  const tsMorphScanner = new CryptoAuditor(logger);
  const aiScanner = new AIScanner(llmProvider, fs, logger);
  const auditor = new HybridAuditor([tsMorphScanner, aiScanner], logger);
  const upgrader = new Upgrader(llmProvider, fs, resolvedTarget, logger);

  // --- PR Generator (optional) ---
  let prGenerator: IPRGen | null = null;
  let repoTarget: RepoTarget | undefined;

  if (!skipPR && process.env.GITHUB_TOKEN && repoSlug) {
    const [owner, repo] = repoSlug.split('/');
    if (owner && repo) {
      logger.info('SYSTEM', `GitHub PR target: ${owner}/${repo}`);
      const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
      prGenerator = new PRGenerator(octokit, logger);
      repoTarget = { owner, repo };
    }
  } else if (!skipPR && repoSlug && !process.env.GITHUB_TOKEN) {
    logger.warn('SYSTEM', 'No GITHUB_TOKEN set — PR generation disabled');
  }

  if (!repoSlug && !skipPR) {
    logger.info('SYSTEM', 'No --repo flag — PR generation disabled (audit + upgrade only)');
  }

  // --- Run Pipeline ---
  const pipeline = new Pipeline(auditor, upgrader, prGenerator, logger);
  const result = await pipeline.run(resolvedTarget, repoTarget);

  // --- Output ---
  console.log('\n');
  logger.info('SYSTEM', `Scan: ${result.scan.findings.length} finding(s) in ${result.scan.scannedFiles} file(s)`);

  if (result.patches) {
    logger.success('SYSTEM', `Upgrade: ${result.patches.length} file(s) patched`);
    for (const patch of result.patches) {
      logger.info('SYSTEM', `  ${patch.filePath} — ${patch.findings.length} finding(s)`);
    }
  }

  if (result.prUrl) {
    logger.success('SYSTEM', `PR: ${result.prUrl}`);
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
