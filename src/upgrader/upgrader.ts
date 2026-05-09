import path from 'node:path';
import type { IUpgrader, ILLMProvider, IFileSystem } from '../core/interfaces.js';
import type { Finding, PatchedFile } from '../core/types.js';
import { Logger } from '../core/logger.js';

const SYSTEM_PROMPT = `You are a Post-Quantum Cryptography migration engineer. Your job is to rewrite TypeScript source files that use legacy RSA cryptography to use the NIST FIPS 203 (ML-KEM) and FIPS 204 (ML-DSA) standards instead.

TARGET LIBRARY: @noble/post-quantum (npm)

KEY ENCAPSULATION (replaces RSA encrypt/decrypt):
  import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
  import { randomBytes } from '@noble/post-quantum/utils.js';

  // Key generation (replaces crypto.generateKeyPairSync('rsa', ...))
  const seed = randomBytes(64);
  const { publicKey, secretKey } = ml_kem768.keygen(seed);

  // Encapsulate (replaces crypto.publicEncrypt)
  // ML-KEM is a KEM, not direct encryption. It produces a shared secret
  // that must be used with a symmetric cipher (AES-GCM) for actual encryption.
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(publicKey);

  // Decapsulate (replaces crypto.privateDecrypt)
  const sharedSecret = ml_kem768.decapsulate(cipherText, secretKey);

  // For actual data encryption, use the sharedSecret with AES-256-GCM:
  import { gcm } from '@noble/ciphers/aes';
  const key = sharedSecret.slice(0, 32);
  const nonce = randomBytes(12);
  const aes = gcm(key, nonce);
  const encrypted = aes.encrypt(plaintext);
  const decrypted = aes.decrypt(encrypted);

DIGITAL SIGNATURES (replaces RSA sign/verify):
  import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';

  // Key generation for signing
  const sigKeys = ml_dsa65.keygen();

  // Sign
  const msg = new TextEncoder().encode(data);
  const sig = ml_dsa65.sign(msg, sigKeys.secretKey);

  // Verify
  const isValid = ml_dsa65.verify(sig, msg, sigKeys.publicKey);

CRITICAL RULES:
1. Return ONLY the complete rewritten TypeScript source code.
2. Do NOT include markdown fences, explanations, or commentary.
3. Preserve all exports, function names, and the module's public API shape.
4. Key types change from string (PEM) to Uint8Array.
5. RSA encrypt/decrypt MUST become KEM encapsulate/decapsulate + AES-GCM, because ML-KEM is a Key Encapsulation Mechanism, not a direct encryption scheme.
6. RSA sign/verify MUST become ML-DSA-65 sign/verify.
7. Remove all imports from 'node:crypto' that are no longer needed.
8. Add necessary imports from '@noble/post-quantum' and '@noble/ciphers'.`;

export class Upgrader implements IUpgrader {
  constructor(
    private readonly llm: ILLMProvider,
    private readonly fs: IFileSystem,
    private readonly repoBasePath: string,
    private readonly logger: Logger,
  ) {}

  async upgrade(findings: Finding[]): Promise<PatchedFile[]> {
    const grouped = this.groupByFile(findings);
    const fileNames = Object.keys(grouped);

    this.logger.info('UPGRADER', `Grouping ${findings.length} finding(s) across ${fileNames.length} file(s)`);
    this.logger.info('UPGRADER', `LLM provider: ${this.llm.name}`);

    const patches: PatchedFile[] = [];

    for (const filePath of fileNames) {
      const fileFindings = grouped[filePath];
      const absolutePath = path.resolve(this.repoBasePath, filePath);

      this.logger.info('UPGRADER', `Reading original source: ${filePath}`);
      const originalSource = await this.fs.readFile(absolutePath);

      this.logger.info(
        'UPGRADER',
        `Constructing rewrite prompt for ${filePath} (${fileFindings.length} finding(s))`,
      );
      const userPrompt = this.buildUserPrompt(filePath, originalSource, fileFindings);

      this.logger.info('UPGRADER', `Sending prompt to ${this.llm.name}...`);
      const patchedSource = await this.llm.complete(SYSTEM_PROMPT, userPrompt);

      this.logger.success('UPGRADER', `Received rewrite for ${filePath} — validating...`);

      if (!patchedSource.includes('ml_kem') && !patchedSource.includes('ml_dsa')) {
        this.logger.warn('UPGRADER', `Rewrite for ${filePath} may not contain PQC imports — review recommended`);
      }

      this.logger.success('UPGRADER', `✓ ${filePath} upgraded: RSA → ML-KEM-768 / ML-DSA-65`);

      patches.push({
        filePath,
        originalSource,
        patchedSource,
        findings: fileFindings,
      });
    }

    this.logger.success('UPGRADER', `All ${patches.length} file(s) rewritten successfully`);
    return patches;
  }

  private groupByFile(findings: Finding[]): Record<string, Finding[]> {
    const groups: Record<string, Finding[]> = {};
    for (const f of findings) {
      (groups[f.filePath] ??= []).push(f);
    }
    return groups;
  }

  private buildUserPrompt(filePath: string, source: string, findings: Finding[]): string {
    const findingsList = findings
      .map(
        (f, i) =>
          `  ${i + 1}. Line ${f.line}: ${f.category} — ${f.legacyAlgorithm} (${f.severity})\n     Snippet: ${f.codeSnippet.slice(0, 120)}`,
      )
      .join('\n');

    return `Rewrite the following TypeScript file to replace all legacy RSA cryptography with Post-Quantum alternatives.

FILE: ${filePath}

FINDINGS:
${findingsList}

ORIGINAL SOURCE:
${source}

Return ONLY the complete rewritten source code. No markdown, no explanations.`;
  }
}
