import { describe, it, expect, beforeEach } from 'vitest';
import { Upgrader } from '../src/upgrader/upgrader.js';
import { Logger } from '../src/core/logger.js';
import { MockLLMProvider } from './mocks/mock-llm.js';
import { MockFileSystem } from './mocks/mock-filesystem.js';
import type { Finding } from '../src/core/types.js';

describe('Upgrader', () => {
  let llm: MockLLMProvider;
  let fs: MockFileSystem;
  let upgrader: Upgrader;
  const logger = new Logger();

  beforeEach(() => {
    llm = new MockLLMProvider();
    fs = new MockFileSystem();
    upgrader = new Upgrader(llm, fs, '/repo', logger);
  });

  it('processes all files with findings in a single upgrade() call', async () => {
    const originalA = `import crypto from 'node:crypto';\ncrypto.publicEncrypt(k, d);`;
    const originalB = `import crypto from 'node:crypto';\ncrypto.privateDecrypt(k, d);`;

    fs.addFile('/repo/src/a.ts', originalA);
    fs.addFile('/repo/src/b.ts', originalB);

    const patchedA = `import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';\nml_kem768.encapsulate(pubKey);`;
    const patchedB = `import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';\nml_kem768.decapsulate(ct, sk);`;

    llm.whenPromptContains('a.ts', patchedA);
    llm.whenPromptContains('b.ts', patchedB);

    const findings: Finding[] = [
      { filePath: 'src/a.ts', line: 2, column: 0, category: 'encryption', legacyAlgorithm: 'RSA-OAEP', severity: 'critical', codeSnippet: 'crypto.publicEncrypt(k, d)', contextBlock: '', detectedBy: 'ts-morph' },
      { filePath: 'src/b.ts', line: 2, column: 0, category: 'decryption', legacyAlgorithm: 'RSA-OAEP', severity: 'critical', codeSnippet: 'crypto.privateDecrypt(k, d)', contextBlock: '', detectedBy: 'ts-morph' },
    ];

    const patches = await upgrader.upgrade(findings);

    expect(patches).toHaveLength(2);
    expect(patches[0].filePath).toBe('src/a.ts');
    expect(patches[0].patchedSource).toBe(patchedA);
    expect(patches[0].originalSource).toBe(originalA);
    expect(patches[1].filePath).toBe('src/b.ts');
    expect(patches[1].patchedSource).toBe(patchedB);
  });

  it('groups multiple findings per file into a single LLM call', async () => {
    const original = `import crypto from 'node:crypto';
const key = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const enc = crypto.publicEncrypt(key.publicKey, data);`;

    fs.addFile('/repo/src/multi.ts', original);
    llm.setDefault(`import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';\nconst { publicKey } = ml_kem768.keygen(seed);`);

    const findings: Finding[] = [
      { filePath: 'src/multi.ts', line: 2, column: 0, category: 'key-generation', legacyAlgorithm: 'RSA-2048', severity: 'critical', codeSnippet: "crypto.generateKeyPairSync('rsa')", contextBlock: '', detectedBy: 'ts-morph' },
      { filePath: 'src/multi.ts', line: 3, column: 0, category: 'encryption', legacyAlgorithm: 'RSA-OAEP', severity: 'critical', codeSnippet: 'crypto.publicEncrypt(key.publicKey, data)', contextBlock: '', detectedBy: 'ts-morph' },
    ];

    const patches = await upgrader.upgrade(findings);

    expect(patches).toHaveLength(1);
    expect(patches[0].findings).toHaveLength(2);
    expect(llm.callCount).toBe(1);
  });

  it('warns if rewrite lacks PQC imports but still returns patch', async () => {
    fs.addFile('/repo/src/weird.ts', 'old code');
    llm.setDefault('console.log("no pqc here")');

    const findings: Finding[] = [
      { filePath: 'src/weird.ts', line: 1, column: 0, category: 'encryption', legacyAlgorithm: 'RSA-OAEP', severity: 'critical', codeSnippet: 'old code', contextBlock: '', detectedBy: 'llm' },
    ];

    const patches = await upgrader.upgrade(findings);
    expect(patches).toHaveLength(1);
    expect(patches[0].patchedSource).toBe('console.log("no pqc here")');
  });

  it('sends the correct system prompt structure to LLM', async () => {
    fs.addFile('/repo/src/test.ts', 'code');
    llm.setDefault('patched code with ml_kem768');

    const findings: Finding[] = [
      { filePath: 'src/test.ts', line: 1, column: 0, category: 'encryption', legacyAlgorithm: 'RSA-OAEP', severity: 'critical', codeSnippet: 'code', contextBlock: '', detectedBy: 'ts-morph' },
    ];

    await upgrader.upgrade(findings);

    expect(llm.calls[0].system).toContain('Post-Quantum Cryptography migration engineer');
    expect(llm.calls[0].system).toContain('@noble/post-quantum');
    expect(llm.calls[0].user).toContain('src/test.ts');
    expect(llm.calls[0].user).toContain('ORIGINAL SOURCE:');
  });

  it('also rewrites dependent files that import from patched modules', async () => {
    const cryptoSource = `import crypto from 'node:crypto';\ncrypto.publicEncrypt(k, d);`;
    const serverSource = `import { encryptWithRSA } from './crypto-service.js';\nconst enc = encryptWithRSA(key, data);`;

    fs.addFile('/repo/src/crypto-service.ts', cryptoSource);
    fs.addFile('/repo/src/server.ts', serverSource);

    llm.whenPromptContains('crypto-service.ts', `import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';\nml_kem768.encapsulate(pubKey);`);
    llm.whenPromptContains('server.ts', `import { encapsulateData } from './crypto-service.js';\nconst enc = encapsulateData(key, data);`);

    const findings: Finding[] = [
      { filePath: 'src/crypto-service.ts', line: 2, column: 0, category: 'encryption', legacyAlgorithm: 'RSA-OAEP', severity: 'critical', codeSnippet: 'crypto.publicEncrypt(k, d)', contextBlock: '', detectedBy: 'ts-morph' },
    ];

    const patches = await upgrader.upgrade(findings);

    expect(patches).toHaveLength(2);
    expect(patches[0].filePath).toBe('src/crypto-service.ts');
    expect(patches[1].filePath).toBe('src/server.ts');
    expect(patches[1].findings).toHaveLength(0); // dependent, no direct findings
  });

  it('does NOT rewrite files that do not import from patched modules', async () => {
    fs.addFile('/repo/src/crypto.ts', 'crypto.publicEncrypt(k, d);');
    fs.addFile('/repo/src/unrelated.ts', `import express from 'express';\nconst app = express();`);

    llm.setDefault(`import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';\nml_kem768.encapsulate(pubKey);`);

    const findings: Finding[] = [
      { filePath: 'src/crypto.ts', line: 1, column: 0, category: 'encryption', legacyAlgorithm: 'RSA-OAEP', severity: 'critical', codeSnippet: 'crypto.publicEncrypt(k, d)', contextBlock: '', detectedBy: 'ts-morph' },
    ];

    const patches = await upgrader.upgrade(findings);
    expect(patches).toHaveLength(1);
    expect(patches[0].filePath).toBe('src/crypto.ts');
  });
});
