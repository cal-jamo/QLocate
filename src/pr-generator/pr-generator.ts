import { Octokit } from '@octokit/rest';
import type { IPRGenerator } from '../core/interfaces.js';
import type { PatchedFile, RepoTarget } from '../core/types.js';
import { Logger } from '../core/logger.js';

export class PRGenerator implements IPRGenerator {
  constructor(
    private readonly octokit: Octokit,
    private readonly logger: Logger,
  ) {}

  async createPR(patches: PatchedFile[], repo: RepoTarget): Promise<string> {
    const { owner, repo: repoName, baseBranch = 'main' } = repo;
    const branchName = `pqc-migration-${Date.now()}`;

    this.logger.info('PR-GEN', `Target: ${owner}/${repoName} (base: ${baseBranch})`);

    // Get the SHA of the base branch
    this.logger.info('PR-GEN', `Resolving HEAD of ${baseBranch}...`);
    const { data: refData } = await this.octokit.git.getRef({
      owner,
      repo: repoName,
      ref: `heads/${baseBranch}`,
    });
    const baseSha = refData.object.sha;

    // Create the new branch
    this.logger.info('PR-GEN', `Creating branch: ${branchName}`);
    await this.octokit.git.createRef({
      owner,
      repo: repoName,
      ref: `refs/heads/${branchName}`,
      sha: baseSha,
    });

    // Commit each patched file
    for (const patch of patches) {
      this.logger.info('PR-GEN', `Committing patched ${patch.filePath}...`);
      await this.commitFile(
        owner,
        repoName,
        branchName,
        patch.filePath,
        patch.patchedSource,
        `refactor: migrate ${patch.filePath} from RSA to ML-KEM-768\n\nReplaces ${patch.findings.length} legacy crypto usage(s) with NIST FIPS 203/204 compliant alternatives.`,
      );
    }

    // Add @noble/post-quantum to package.json
    this.logger.info('PR-GEN', 'Adding @noble/post-quantum to package.json dependencies...');
    await this.addDependency(owner, repoName, branchName);

    // Open the PR
    this.logger.info('PR-GEN', 'Opening Security Remediation PR...');
    const prBody = this.buildPRBody(patches);

    const { data: pr } = await this.octokit.pulls.create({
      owner,
      repo: repoName,
      title: 'Security Remediation: Migrate RSA → ML-KEM-768 (FIPS 203)',
      head: branchName,
      base: baseBranch,
      body: prBody,
    });

    this.logger.success('PR-GEN', `✓ PR #${pr.number} opened: ${pr.html_url}`);
    return pr.html_url;
  }

  private async commitFile(
    owner: string,
    repo: string,
    branch: string,
    filePath: string,
    content: string,
    message: string,
  ): Promise<void> {
    let existingSha: string | undefined;
    try {
      const { data } = await this.octokit.repos.getContent({
        owner,
        repo,
        path: filePath,
        ref: branch,
      });
      if (!Array.isArray(data) && data.type === 'file') {
        existingSha = data.sha;
      }
    } catch {
      // File doesn't exist yet — will be created
    }

    await this.octokit.repos.createOrUpdateFileContents({
      owner,
      repo,
      path: filePath,
      message,
      content: Buffer.from(content, 'utf-8').toString('base64'),
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    });
  }

  private async addDependency(owner: string, repo: string, branch: string): Promise<void> {
    try {
      const { data } = await this.octokit.repos.getContent({
        owner,
        repo,
        path: 'package.json',
        ref: branch,
      });

      if (Array.isArray(data) || data.type !== 'file') return;

      const pkgContent = Buffer.from(data.content, 'base64').toString('utf-8');
      const pkg = JSON.parse(pkgContent);

      pkg.dependencies = pkg.dependencies ?? {};
      pkg.dependencies['@noble/post-quantum'] = '^0.6.1';
      pkg.dependencies['@noble/ciphers'] = '^1.2.1';

      const updatedContent = JSON.stringify(pkg, null, 2) + '\n';

      await this.octokit.repos.createOrUpdateFileContents({
        owner,
        repo,
        path: 'package.json',
        message: 'chore: add @noble/post-quantum and @noble/ciphers dependencies',
        content: Buffer.from(updatedContent, 'utf-8').toString('base64'),
        branch,
        sha: data.sha,
      });
    } catch (err) {
      this.logger.warn('PR-GEN', `Could not update package.json: ${err}`);
    }
  }

  private buildPRBody(patches: PatchedFile[]): string {
    const totalFindings = patches.reduce((sum, p) => sum + p.findings.length, 0);
    const criticalCount = patches.reduce(
      (sum, p) => sum + p.findings.filter((f) => f.severity === 'critical').length,
      0,
    );
    const highCount = totalFindings - criticalCount;

    const fileList = patches
      .map((p) => `- \`${p.filePath}\` — ${p.findings.length} finding(s) migrated`)
      .join('\n');

    return `## 🛡️ Post-Quantum Cryptography Migration

**Automated by Q-Day Auditor**

This PR migrates legacy RSA cryptography to NIST-approved Post-Quantum standards.

### Summary

| Metric | Value |
|--------|-------|
| Total findings remediated | **${totalFindings}** |
| Critical severity | **${criticalCount}** |
| High severity | **${highCount}** |
| Files patched | **${patches.length}** |

### Migration Details

**From:** RSA-2048 (PKCS#1, OAEP, SHA-256 signatures)
**To:** ML-KEM-768 (FIPS 203) + ML-DSA-65 (FIPS 204) + AES-256-GCM

### Files Changed

${fileList}

### Dependencies Added

- \`@noble/post-quantum\` — NIST FIPS 203/204/205 implementations
- \`@noble/ciphers\` — AES-GCM for symmetric encryption with KEM shared secrets

### References

- [NIST FIPS 203 — ML-KEM](https://csrc.nist.gov/pubs/fips/203/final)
- [NIST FIPS 204 — ML-DSA](https://csrc.nist.gov/pubs/fips/204/final)
- [NIST IR 8547 — Transition to Post-Quantum Cryptography](https://nvlpubs.nist.gov/nistpubs/ir/2024/NIST.IR.8547.ipd.pdf)

---
*Generated by [Q-Day Auditor](https://github.com/q-day-auditor) — Automated PQC Migration Agent*`;
  }
}
