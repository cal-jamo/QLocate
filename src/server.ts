import path from 'node:path';
import express from 'express';
import { Octokit } from '@octokit/rest';
import { Logger, type LogEntry } from './core/logger.js';
import { NodeFileSystem } from './core/filesystem.js';
import { CryptoAuditor } from './auditor/scanner.js';
import { AIScanner } from './auditor/ai-scanner.js';
import { HybridAuditor } from './auditor/hybrid-auditor.js';
import { Upgrader } from './upgrader/upgrader.js';
import { PRGenerator } from './pr-generator/pr-generator.js';
import { createLLMProvider, type ProviderName } from './upgrader/provider-factory.js';
import { Pipeline } from './pipeline.js';
import { downloadRepo, cleanupTmpDir } from './core/repo-downloader.js';
import { buildPatchReports, serializeFindingsForClient } from './core/patch-report.js';
import type { IPRGenerator as IPRGen } from './core/interfaces.js';
import type { RepoTarget } from './core/types.js';

const PORT = parseInt(process.env.PORT ?? '3100', 10);
const LOCAL_TARGET = path.resolve(process.env.SCAN_TARGET ?? './vulnerable-enterprise-api-main');
const providerName = (process.env.LLM_PROVIDER ?? 'mock') as ProviderName;
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

const app = express();

/** GitHub search / recent repos — token required (keeps token off the frontend). */
app.get('/api/github/repo-search', async (req, res) => {
  if (!GITHUB_TOKEN) {
    res.status(401).json({
      error: 'Set GITHUB_TOKEN in .env so the dashboard can search GitHub repositories.',
      items: [] as Array<{ fullName: string; description: string; stars: number; language: string }>,
    });
    return;
  }

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const octokit = new Octokit({ auth: GITHUB_TOKEN });

  try {
    if (q.length < 2) {
      const { data } = await octokit.rest.repos.listForAuthenticatedUser({
        per_page: 15,
        sort: 'updated',
        affiliation: 'owner,collaborator,organization_member',
      });

      const items = data.map((r) => ({
        fullName: r.full_name,
        description: r.description ?? '',
        stars: r.stargazers_count,
        language: r.language ?? '',
      }));

      res.json({ items });
      return;
    }

    const slashRepo = /^([^\s/]+)\/([^\s/]*)$/u;
    const match = slashRepo.exec(q);
    const searchQ = match ? `${match[2]} in:name user:${match[1]}` : q;

    const { data } = await octokit.rest.search.repos({
      q: searchQ,
      per_page: 15,
      sort: 'stars',
      order: 'desc',
    });

    const items = data.items.map((r) => ({
      fullName: r.full_name,
      description: r.description ?? '',
      stars: r.stargazers_count,
      language: r.language ?? '',
    }));

    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: String(err), items: [] });
  }
});

app.get('/api/scan', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const repoParam = req.query.repo as string | undefined;
  const logger = new Logger();

  logger.on('log', (entry: LogEntry) => {
    send('log', entry);
  });

  runScan(repoParam, logger, send)
    .then(() => res.end())
    .catch((err) => {
      send('error', { message: String(err) });
      res.end();
    });

  req.on('close', () => {
    logger.removeAllListeners();
  });
});

async function runScan(
  repoParam: string | undefined,
  logger: Logger,
  send: (event: string, data: unknown) => void,
): Promise<void> {
  const fs = new NodeFileSystem();
  const llm = createLLMProvider(providerName, logger);

  let scanTarget: string;
  let repoTarget: RepoTarget | undefined;
  let prGenerator: IPRGen | null = null;
  let tmpDir: string | null = null;

  if (repoParam && GITHUB_TOKEN) {
    const [owner, repo] = repoParam.split('/');
    if (!owner || !repo) throw new Error(`Invalid repo format: "${repoParam}". Use owner/repo.`);

    const octokit = new Octokit({ auth: GITHUB_TOKEN });

    logger.info('SYSTEM', `Target repo: ${owner}/${repo} (from UI)`);
    tmpDir = await downloadRepo(octokit, owner, repo, logger);
    scanTarget = tmpDir;
    repoTarget = { owner, repo };
    prGenerator = new PRGenerator(octokit, logger);
  } else if (repoParam && !GITHUB_TOKEN) {
    throw new Error('GITHUB_TOKEN is required to scan remote repos');
  } else {
    scanTarget = LOCAL_TARGET;
    const envOwner = process.env.GITHUB_OWNER;
    const envRepo = process.env.GITHUB_REPO;
    if (GITHUB_TOKEN && envOwner && envRepo) {
      const octokit = new Octokit({ auth: GITHUB_TOKEN });
      prGenerator = new PRGenerator(octokit, logger);
      repoTarget = { owner: envOwner, repo: envRepo };
      logger.info('SYSTEM', `PR target: ${envOwner}/${envRepo} (from env)`);
    }
  }

  const tsMorphScanner = new CryptoAuditor(logger);
  const aiScanner = new AIScanner(llm, fs, logger);
  const auditor = new HybridAuditor([tsMorphScanner, aiScanner], logger);
  const upgrader = new Upgrader(llm, fs, scanTarget, logger);
  const pipeline = new Pipeline(auditor, upgrader, prGenerator, logger);

  try {
    const result = await pipeline.run(scanTarget, repoTarget);

    send('result', {
      findingCount: result.scan.findings.length,
      scannedFiles: result.scan.scannedFiles,
      totalLines: result.scan.totalLines,
      durationMs: result.scan.durationMs,
      patchedFiles: result.patches?.length ?? 0,
      prUrl: result.prUrl ?? null,
      findings: serializeFindingsForClient(result.scan.findings),
      patchReports: buildPatchReports(result.patches),
    });
    send('done', {});
  } finally {
    if (tmpDir) await cleanupTmpDir(tmpDir);
  }
}

app.listen(PORT, () => {
  console.log(`Q-Day API listening on http://localhost:${PORT}`);
  console.log(`  Default scan target: ${LOCAL_TARGET}`);
  console.log(`  LLM provider: ${providerName}`);
});
