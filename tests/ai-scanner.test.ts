import { describe, it, expect, beforeEach } from 'vitest';
import { AIScanner } from '../src/auditor/ai-scanner.js';
import { Logger } from '../src/core/logger.js';
import { MockLLMProvider } from './mocks/mock-llm.js';
import { MockFileSystem } from './mocks/mock-filesystem.js';

describe('AIScanner', () => {
  let llm: MockLLMProvider;
  let fs: MockFileSystem;
  let scanner: AIScanner;
  const logger = new Logger();

  beforeEach(() => {
    llm = new MockLLMProvider();
    fs = new MockFileSystem();
    scanner = new AIScanner(llm, fs, logger);
  });

  it('parses valid LLM JSON responses into findings', async () => {
    fs.addFile('/repo/src/auth.ts', `import crypto from 'node:crypto';
const key = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });`);

    llm.setDefault(JSON.stringify([
      {
        line: 2,
        category: 'key-generation',
        legacyAlgorithm: 'RSA-2048',
        severity: 'critical',
        codeSnippet: "crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })",
        reason: 'RSA key generation is quantum-vulnerable',
      },
    ]));

    const result = await scanner.scan('/repo');
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].category).toBe('key-generation');
    expect(result.findings[0].detectedBy).toBe('llm');
    expect(result.findings[0].aiReason).toBe('RSA key generation is quantum-vulnerable');
  });

  it('handles LLM responses wrapped in markdown fences', async () => {
    fs.addFile('/repo/src/enc.ts', `import crypto from 'node:crypto';
crypto.publicEncrypt(pubKey, data);`);

    llm.setDefault('```json\n[{"line":2,"category":"encryption","legacyAlgorithm":"RSA-OAEP","severity":"critical","codeSnippet":"crypto.publicEncrypt(pubKey, data)","reason":"RSA encryption broken by Shor"}]\n```');

    const result = await scanner.scan('/repo');
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].legacyAlgorithm).toBe('RSA-OAEP');
  });

  it('returns empty findings when LLM responds with []', async () => {
    fs.addFile('/repo/src/safe.ts', 'console.log("hello");');
    llm.setDefault('[]');

    const result = await scanner.scan('/repo');
    expect(result.findings).toHaveLength(0);
  });

  it('filters out false positives on already-migrated ML-KEM code', async () => {
    const pqcCode = `import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
const { publicKey, secretKey } = ml_kem768.keygen(seed);
const { cipherText, sharedSecret } = ml_kem768.encapsulate(publicKey);`;

    fs.addFile('/repo/src/pqc.ts', pqcCode);

    llm.setDefault(JSON.stringify([
      {
        line: 2,
        category: 'key-generation',
        legacyAlgorithm: 'RSA-2048',
        severity: 'critical',
        codeSnippet: "ml_kem768.keygen(seed)",
        reason: 'False positive from confused LLM',
      },
    ]));

    const result = await scanner.scan('/repo');
    expect(result.findings).toHaveLength(0);
  });

  it('filters out findings labeled RSA but code contains no RSA APIs', async () => {
    fs.addFile('/repo/src/utils.ts', `export function hash(data: string) {
  return Buffer.from(data).toString('base64');
}`);

    llm.setDefault(JSON.stringify([
      {
        line: 2,
        category: 'encryption',
        legacyAlgorithm: 'RSA-OAEP',
        severity: 'critical',
        codeSnippet: "Buffer.from(data).toString('base64')",
        reason: 'Hallucinated RSA finding',
      },
    ]));

    const result = await scanner.scan('/repo');
    expect(result.findings).toHaveLength(0);
  });

  it('keeps legitimate RSA findings that match actual code', async () => {
    const code = `import crypto from 'node:crypto';
const encrypted = crypto.publicEncrypt(pubKey, plaintext);`;

    fs.addFile('/repo/src/legacy.ts', code);

    llm.setDefault(JSON.stringify([
      {
        line: 2,
        category: 'encryption',
        legacyAlgorithm: 'RSA-OAEP',
        severity: 'critical',
        codeSnippet: 'crypto.publicEncrypt(pubKey, plaintext)',
        reason: 'RSA public-key encryption is quantum-vulnerable',
      },
    ]));

    const result = await scanner.scan('/repo');
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].legacyAlgorithm).toBe('RSA-OAEP');
  });

  it('handles malformed LLM responses gracefully', async () => {
    fs.addFile('/repo/src/bad.ts', 'some code');
    llm.setDefault('This is not JSON at all, sorry!');

    const result = await scanner.scan('/repo');
    expect(result.findings).toHaveLength(0);
  });

  it('skips files larger than 64 KB', async () => {
    const bigFile = 'x'.repeat(65 * 1024);
    fs.addFile('/repo/src/huge.ts', bigFile);
    fs.addFile('/repo/src/small.ts', 'const x = 1;');
    llm.setDefault('[]');

    const result = await scanner.scan('/repo');
    expect(llm.callCount).toBe(1); // only small.ts analyzed
  });

  it('scans multiple files and aggregates findings', async () => {
    fs.addFile('/repo/src/a.ts', "crypto.publicEncrypt(k, d);");
    fs.addFile('/repo/src/b.ts', "crypto.privateDecrypt(k, d);");

    llm.whenPromptContains('a.ts', JSON.stringify([
      { line: 1, category: 'encryption', legacyAlgorithm: 'RSA-OAEP', severity: 'critical', codeSnippet: 'crypto.publicEncrypt(k, d)', reason: 'RSA enc' },
    ]));
    llm.whenPromptContains('b.ts', JSON.stringify([
      { line: 1, category: 'decryption', legacyAlgorithm: 'RSA-OAEP', severity: 'critical', codeSnippet: 'crypto.privateDecrypt(k, d)', reason: 'RSA dec' },
    ]));

    const result = await scanner.scan('/repo');
    expect(result.findings).toHaveLength(2);
    expect(result.findings.map((f) => f.filePath).sort()).toEqual(['src/a.ts', 'src/b.ts']);
  });
});
