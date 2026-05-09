import { describe, it, expect, beforeEach } from 'vitest';
import { Pipeline } from '../src/pipeline.js';
import { Logger } from '../src/core/logger.js';
import type { IAuditor, IUpgrader, IPRGenerator } from '../src/core/interfaces.js';
import type { Finding, PatchedFile, RepoTarget, ScanResult } from '../src/core/types.js';

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    filePath: 'src/crypto.ts',
    line: 5,
    column: 0,
    category: 'encryption',
    legacyAlgorithm: 'RSA-OAEP',
    severity: 'critical',
    codeSnippet: 'crypto.publicEncrypt(key, data)',
    contextBlock: '',
    detectedBy: 'ts-morph',
    ...overrides,
  };
}

describe('Pipeline', () => {
  let auditor: IAuditor;
  let upgrader: IUpgrader;
  let prGenerator: IPRGenerator;
  let logger: Logger;

  const twoFileFindings: Finding[] = [
    makeFinding({ filePath: 'src/a.ts', line: 3 }),
    makeFinding({ filePath: 'src/b.ts', line: 7, category: 'decryption' }),
  ];

  const scanResult: ScanResult = {
    findings: twoFileFindings,
    scannedFiles: 2,
    totalLines: 50,
    durationMs: 100,
  };

  const patches: PatchedFile[] = [
    { filePath: 'src/a.ts', originalSource: 'old', patchedSource: 'new with ml_kem768', findings: [twoFileFindings[0]] },
    { filePath: 'src/b.ts', originalSource: 'old', patchedSource: 'new with ml_kem768', findings: [twoFileFindings[1]] },
  ];

  beforeEach(() => {
    logger = new Logger();
    auditor = { scan: async () => scanResult };
    upgrader = { upgrade: async () => patches };
    prGenerator = { createPR: async () => 'https://github.com/test/repo/pull/1' };
  });

  it('runs all three phases and returns complete result', async () => {
    const pipeline = new Pipeline(auditor, upgrader, prGenerator, logger);
    const result = await pipeline.run('/repo', { owner: 'test', repo: 'repo' });

    expect(result.scan).toBe(scanResult);
    expect(result.patches).toBe(patches);
    expect(result.prUrl).toBe('https://github.com/test/repo/pull/1');
  });

  it('skips upgrader when null', async () => {
    const pipeline = new Pipeline(auditor, null, null, logger);
    const result = await pipeline.run('/repo');

    expect(result.scan.findings).toHaveLength(2);
    expect(result.patches).toBeUndefined();
    expect(result.prUrl).toBeUndefined();
  });

  it('skips PR generation when no target provided', async () => {
    const pipeline = new Pipeline(auditor, upgrader, prGenerator, logger);
    const result = await pipeline.run('/repo');

    expect(result.patches).toHaveLength(2);
    expect(result.prUrl).toBeUndefined();
  });

  it('returns early when no findings detected', async () => {
    const cleanAuditor: IAuditor = {
      scan: async () => ({ findings: [], scannedFiles: 5, totalLines: 200, durationMs: 50 }),
    };
    let upgradeCalled = false;
    const spyUpgrader: IUpgrader = {
      upgrade: async () => { upgradeCalled = true; return []; },
    };

    const pipeline = new Pipeline(cleanAuditor, spyUpgrader, prGenerator, logger);
    const result = await pipeline.run('/repo', { owner: 'test', repo: 'repo' });

    expect(result.scan.findings).toHaveLength(0);
    expect(result.patches).toBeUndefined();
    expect(result.prUrl).toBeUndefined();
    expect(upgradeCalled).toBe(false);
  });

  it('passes ALL findings to upgrader (not just first file)', async () => {
    let receivedFindings: Finding[] = [];
    const capturingUpgrader: IUpgrader = {
      upgrade: async (findings) => {
        receivedFindings = findings;
        return patches;
      },
    };

    const pipeline = new Pipeline(auditor, capturingUpgrader, null, logger);
    await pipeline.run('/repo');

    expect(receivedFindings).toHaveLength(2);
    expect(receivedFindings[0].filePath).toBe('src/a.ts');
    expect(receivedFindings[1].filePath).toBe('src/b.ts');
  });

  it('passes ALL patches to PR generator', async () => {
    let receivedPatches: PatchedFile[] = [];
    const capturingPR: IPRGenerator = {
      createPR: async (p) => {
        receivedPatches = p;
        return 'https://github.com/test/repo/pull/99';
      },
    };

    const pipeline = new Pipeline(auditor, upgrader, capturingPR, logger);
    await pipeline.run('/repo', { owner: 'test', repo: 'repo' });

    expect(receivedPatches).toHaveLength(2);
  });
});
