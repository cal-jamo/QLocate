import { describe, it, expect, beforeEach } from 'vitest';
import { PRGenerator } from '../src/pr-generator/pr-generator.js';
import { Logger } from '../src/core/logger.js';
import { createMockOctokit, type OctokitCall } from './mocks/mock-octokit.js';
import type { PatchedFile } from '../src/core/types.js';

describe('PRGenerator (atomic commit)', () => {
  let mockOctokit: ReturnType<typeof createMockOctokit>;
  let prGen: PRGenerator;
  const logger = new Logger();

  beforeEach(() => {
    mockOctokit = createMockOctokit();
    prGen = new PRGenerator(mockOctokit as any, logger);
  });

  const makePatches = (count: number): PatchedFile[] =>
    Array.from({ length: count }, (_, i) => ({
      filePath: `src/file-${i + 1}.ts`,
      originalSource: `original-${i + 1}`,
      patchedSource: `import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';\n// patched file ${i + 1}`,
      findings: [
        { filePath: `src/file-${i + 1}.ts`, line: 1, column: 0, category: 'encryption' as const, legacyAlgorithm: 'RSA-OAEP', severity: 'critical' as const, codeSnippet: 'old', contextBlock: '' },
      ],
    }));

  it('creates a single atomic commit with ALL patched files', async () => {
    const patches = makePatches(3);
    await prGen.createPR(patches, { owner: 'test', repo: 'repo' });

    const treeCalls = mockOctokit._calls.filter((c: OctokitCall) => c.method === 'git.createTree');
    expect(treeCalls).toHaveLength(1);

    const treeItems = treeCalls[0].args.tree;
    // 3 patched files + 1 package.json = 4 tree entries
    expect(treeItems.length).toBe(4);
    expect(treeItems.map((t: any) => t.path)).toContain('src/file-1.ts');
    expect(treeItems.map((t: any) => t.path)).toContain('src/file-2.ts');
    expect(treeItems.map((t: any) => t.path)).toContain('src/file-3.ts');
    expect(treeItems.map((t: any) => t.path)).toContain('package.json');
  });

  it('creates exactly ONE commit (not one per file)', async () => {
    const patches = makePatches(2);
    await prGen.createPR(patches, { owner: 'test', repo: 'repo' });

    const commitCalls = mockOctokit._calls.filter((c: OctokitCall) => c.method === 'git.createCommit');
    expect(commitCalls).toHaveLength(1);
    expect(commitCalls[0].args.parents).toEqual(['abc123base']);
  });

  it('creates branch pointing at the new commit SHA', async () => {
    const patches = makePatches(1);
    await prGen.createPR(patches, { owner: 'test', repo: 'repo' });

    const refCalls = mockOctokit._calls.filter((c: OctokitCall) => c.method === 'git.createRef');
    expect(refCalls).toHaveLength(1);
    expect(refCalls[0].args.ref).toMatch(/^refs\/heads\/pqc-migration-/);
    expect(refCalls[0].args.sha).toBe('commit-sha-1');
  });

  it('opens a PR with correct metadata', async () => {
    const patches = makePatches(2);
    const url = await prGen.createPR(patches, { owner: 'acme', repo: 'service' });

    const prCalls = mockOctokit._calls.filter((c: OctokitCall) => c.method === 'pulls.create');
    expect(prCalls).toHaveLength(1);
    expect(prCalls[0].args.owner).toBe('acme');
    expect(prCalls[0].args.repo).toBe('service');
    expect(prCalls[0].args.base).toBe('main');
    expect(prCalls[0].args.title).toContain('ML-KEM-768');
    expect(url).toBe('https://github.com/test/repo/pull/42');
  });

  it('includes @noble/post-quantum in updated package.json', async () => {
    const patches = makePatches(1);
    await prGen.createPR(patches, { owner: 'test', repo: 'repo' });

    const treeCalls = mockOctokit._calls.filter((c: OctokitCall) => c.method === 'git.createTree');
    const pkgEntry = treeCalls[0].args.tree.find((t: any) => t.path === 'package.json');
    expect(pkgEntry).toBeDefined();

    const pkg = JSON.parse(pkgEntry.content);
    expect(pkg.dependencies['@noble/post-quantum']).toBe('^0.6.1');
    expect(pkg.dependencies['@noble/ciphers']).toBe('^1.2.1');
  });

  it('commit message lists all changed files', async () => {
    const patches = makePatches(2);
    await prGen.createPR(patches, { owner: 'test', repo: 'repo' });

    const commitCalls = mockOctokit._calls.filter((c: OctokitCall) => c.method === 'git.createCommit');
    const msg = commitCalls[0].args.message;
    expect(msg).toContain('src/file-1.ts');
    expect(msg).toContain('src/file-2.ts');
    expect(msg).toContain('2 file(s)');
  });
});
