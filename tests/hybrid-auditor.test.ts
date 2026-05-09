import { describe, it, expect } from 'vitest';
import { HybridAuditor } from '../src/auditor/hybrid-auditor.js';
import { Logger } from '../src/core/logger.js';
import type { IAuditor } from '../src/core/interfaces.js';
import type { Finding, ScanResult } from '../src/core/types.js';

function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    filePath: 'src/crypto.ts',
    line: 10,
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

function mockScanner(findings: Finding[]): IAuditor {
  return {
    scan: async () => ({
      findings,
      scannedFiles: 2,
      totalLines: 100,
      durationMs: 50,
    }),
  };
}

describe('HybridAuditor', () => {
  const logger = new Logger();

  it('merges findings from multiple scanners', async () => {
    const scanner1 = mockScanner([finding({ line: 5, detectedBy: 'ts-morph' })]);
    const scanner2 = mockScanner([finding({ line: 20, detectedBy: 'llm' })]);

    const hybrid = new HybridAuditor([scanner1, scanner2], logger);
    const result = await hybrid.scan('/repo');

    expect(result.findings).toHaveLength(2);
  });

  it('deduplicates identical findings from both scanners as "both"', async () => {
    const f1 = finding({ line: 10, detectedBy: 'ts-morph', codeSnippet: 'short' });
    const f2 = finding({ line: 10, detectedBy: 'llm', aiReason: 'quantum risk', codeSnippet: 'longer snippet here' });

    const scanner1 = mockScanner([f1]);
    const scanner2 = mockScanner([f2]);

    const hybrid = new HybridAuditor([scanner1, scanner2], logger);
    const result = await hybrid.scan('/repo');

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].detectedBy).toBe('both');
    expect(result.findings[0].aiReason).toBe('quantum risk');
    // Keeps the longer snippet
    expect(result.findings[0].codeSnippet).toBe('longer snippet here');
  });

  it('prefers highest severity when merging duplicates', async () => {
    const f1 = finding({ line: 10, severity: 'high', detectedBy: 'ts-morph' });
    const f2 = finding({ line: 10, severity: 'critical', detectedBy: 'llm' });

    const scanner1 = mockScanner([f1]);
    const scanner2 = mockScanner([f2]);

    const hybrid = new HybridAuditor([scanner1, scanner2], logger);
    const result = await hybrid.scan('/repo');

    expect(result.findings[0].severity).toBe('critical');
  });

  it('handles a scanner failing gracefully', async () => {
    const goodScanner = mockScanner([finding({ line: 5 })]);
    const badScanner: IAuditor = {
      scan: async () => { throw new Error('LLM quota exceeded'); },
    };

    const hybrid = new HybridAuditor([goodScanner, badScanner], logger);
    const result = await hybrid.scan('/repo');

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].line).toBe(5);
  });

  it('returns empty findings when all scanners return clean', async () => {
    const clean1 = mockScanner([]);
    const clean2 = mockScanner([]);

    const hybrid = new HybridAuditor([clean1, clean2], logger);
    const result = await hybrid.scan('/repo');

    expect(result.findings).toHaveLength(0);
  });
});
