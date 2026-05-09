import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { CryptoAuditor } from '../src/auditor/scanner.js';
import { Logger } from '../src/core/logger.js';

const FIXTURES = path.resolve(import.meta.dirname, 'fixtures');
// CryptoAuditor scans `src/**/*.ts` inside the given path, so we point at the fixtures dir itself

describe('CryptoAuditor (ts-morph)', () => {
  const logger = new Logger();
  const auditor = new CryptoAuditor(logger);

  it('detects all RSA usages in vulnerable fixture', async () => {
    const result = await auditor.scan(FIXTURES);
    const vulnFindings = result.findings.filter((f) =>
      f.filePath.includes('vulnerable-crypto'),
    );

    expect(vulnFindings.length).toBeGreaterThanOrEqual(4);

    const categories = vulnFindings.map((f) => f.category);
    expect(categories).toContain('key-generation');
    expect(categories).toContain('encryption');
    expect(categories).toContain('decryption');
    expect(categories).toContain('signing');
  });

  it('flags key-generation as critical severity', async () => {
    const result = await auditor.scan(FIXTURES);
    const keyGen = result.findings.find(
      (f) => f.filePath.includes('vulnerable-crypto') && f.category === 'key-generation',
    );

    expect(keyGen).toBeDefined();
    expect(keyGen!.severity).toBe('critical');
    expect(keyGen!.legacyAlgorithm).toBe('RSA-2048');
  });

  it('sets detectedBy to ts-morph for all findings', async () => {
    const result = await auditor.scan(FIXTURES);
    for (const f of result.findings) {
      expect(f.detectedBy).toBe('ts-morph');
    }
  });

  it('includes a reason on every finding', async () => {
    const result = await auditor.scan(FIXTURES);
    for (const f of result.findings) {
      expect(f.aiReason).toBeDefined();
      expect(f.aiReason!.length).toBeGreaterThan(20);
    }
  });

  it('does NOT flag the already-migrated ML-KEM fixture', async () => {
    const result = await auditor.scan(FIXTURES);
    const migratedFindings = result.findings.filter((f) =>
      f.filePath.includes('already-migrated'),
    );
    expect(migratedFindings).toHaveLength(0);
  });

  it('does NOT flag the clean no-crypto fixture', async () => {
    const result = await auditor.scan(FIXTURES);
    const cleanFindings = result.findings.filter((f) =>
      f.filePath.includes('clean-no-crypto'),
    );
    expect(cleanFindings).toHaveLength(0);
  });

  it('reports correct scannedFiles and totalLines', async () => {
    const result = await auditor.scan(FIXTURES);
    expect(result.scannedFiles).toBeGreaterThanOrEqual(3);
    expect(result.totalLines).toBeGreaterThan(0);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });
});
