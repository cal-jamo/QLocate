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

    // Build a single atomic commit with ALL patched files + dependency update
    this.logger.info('PR-GEN', `Building atomic commit for ${patches.length} patched file(s)...`);

    const treeItems: { path: string; mode: '100644'; type: 'blob'; content: string }[] = [];

    for (const patch of patches) {
      this.logger.info('PR-GEN', `  + ${patch.filePath}`);
      treeItems.push({
        path: patch.filePath,
        mode: '100644',
        type: 'blob',
        content: patch.patchedSource,
      });
    }

    // Also add @noble/post-quantum to package.json
    const updatedPkg = await this.getUpdatedPackageJson(owner, repoName, baseSha);
    if (updatedPkg) {
      this.logger.info('PR-GEN', '  + package.json (add @noble/post-quantum, @noble/ciphers)');
      treeItems.push({
        path: 'package.json',
        mode: '100644',
        type: 'blob',
        content: updatedPkg,
      });
    }

    // Create tree
    const { data: newTree } = await this.octokit.git.createTree({
      owner,
      repo: repoName,
      base_tree: baseSha,
      tree: treeItems,
    });

    // Create commit
    const totalFindings = patches.reduce((s, p) => s + p.findings.length, 0);
    const { data: newCommit } = await this.octokit.git.createCommit({
      owner,
      repo: repoName,
      message: `refactor: migrate ${patches.length} file(s) from RSA to ML-KEM-768 (FIPS 203)\n\nReplaces ${totalFindings} legacy crypto usage(s) with NIST FIPS 203/204 compliant alternatives.\n\nFiles changed:\n${patches.map((p) => `  - ${p.filePath}`).join('\n')}`,
      tree: newTree.sha,
      parents: [baseSha],
    });

    // Create the branch pointing at the new commit
    this.logger.info('PR-GEN', `Creating branch: ${branchName}`);
    await this.octokit.git.createRef({
      owner,
      repo: repoName,
      ref: `refs/heads/${branchName}`,
      sha: newCommit.sha,
    });

    this.logger.success('PR-GEN', `Atomic commit ${newCommit.sha.slice(0, 7)} with ${treeItems.length} file(s)`);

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

  private async getUpdatedPackageJson(
    owner: string,
    repo: string,
    ref: string,
  ): Promise<string | null> {
    try {
      const { data } = await this.octokit.repos.getContent({
        owner,
        repo,
        path: 'package.json',
        ref,
      });

      if (Array.isArray(data) || data.type !== 'file') return null;

      const pkgContent = Buffer.from(data.content, 'base64').toString('utf-8');
      const pkg = JSON.parse(pkgContent);

      pkg.dependencies = pkg.dependencies ?? {};
      pkg.dependencies['@noble/post-quantum'] = '^0.6.1';
      pkg.dependencies['@noble/ciphers'] = '^1.2.1';

      return JSON.stringify(pkg, null, 2) + '\n';
    } catch (err) {
      this.logger.warn('PR-GEN', `Could not read package.json: ${err}`);
      return null;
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
