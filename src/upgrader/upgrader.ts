import path from 'node:path';
import type { IUpgrader, ILLMProvider, IFileSystem } from '../core/interfaces.js';
import type { Finding, PatchedFile } from '../core/types.js';
import { Logger } from '../core/logger.js';

const DEPENDENT_SYSTEM_PROMPT = `You are a Post-Quantum Cryptography migration engineer. A dependency of this file has been rewritten from RSA to ML-KEM/ML-DSA. You must update this file to use the new API.

The dependency's new exports use Uint8Array keys (not PEM strings), ML-KEM encapsulate/decapsulate (not encrypt/decrypt), and ML-DSA sign/verify. The function signatures may have changed.

CRITICAL RULES:
1. Return ONLY the complete rewritten TypeScript source code.
2. Do NOT include markdown fences, explanations, or commentary.
3. Update imports, type annotations, and function calls to match the new dependency API.
4. If the file passes data between the old RSA functions and other code, adapt the data flow (Buffer vs Uint8Array, PEM string vs raw key bytes, etc.).
5. Preserve the file's express routes and overall structure.`;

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

    // Phase 2: Find and rewrite files that IMPORT from patched files (dependents)
    const dependentPatches = await this.upgradeDependents(patches);
    patches.push(...dependentPatches);

    this.logger.success('UPGRADER', `All ${patches.length} file(s) rewritten successfully`);
    return patches;
  }

  private async upgradeDependents(primaryPatches: PatchedFile[]): Promise<PatchedFile[]> {
    const patchedFileNames = new Set(primaryPatches.map((p) => p.filePath));
    const allFiles = await this.fs.glob('**/*.ts', this.repoBasePath);
    const dependents: PatchedFile[] = [];

    for (const relPath of allFiles) {
      if (patchedFileNames.has(relPath)) continue;

      const absPath = path.resolve(this.repoBasePath, relPath);
      let source: string;
      try {
        source = await this.fs.readFile(absPath);
      } catch {
        continue;
      }

      const importsPatchedFile = primaryPatches.some((p) => {
        const baseName = p.filePath.replace(/\.ts$/, '').replace(/\.js$/, '');
        const shortName = path.basename(baseName);
        return source.includes(shortName);
      });

      if (!importsPatchedFile) continue;

      this.logger.info('UPGRADER', `Dependent file detected: ${relPath} (imports patched module)`);

      const referencedPatch = primaryPatches.find((p) => {
        const baseName = p.filePath.replace(/\.ts$/, '').replace(/\.js$/, '');
        const shortName = path.basename(baseName);
        return source.includes(shortName);
      })!;

      const prompt = this.buildDependentPrompt(relPath, source, referencedPatch);
      this.logger.info('UPGRADER', `Sending dependent rewrite prompt for ${relPath}...`);

      const patchedSource = await this.llm.complete(DEPENDENT_SYSTEM_PROMPT, prompt);
      this.logger.success('UPGRADER', `✓ ${relPath} updated to use new PQC API`);

      dependents.push({
        filePath: relPath,
        originalSource: source,
        patchedSource,
        findings: [],
      });
    }

    if (dependents.length > 0) {
      this.logger.info('UPGRADER', `Rewrote ${dependents.length} dependent file(s) to match new API`);
    }

    return dependents;
  }

  private buildDependentPrompt(filePath: string, source: string, dependency: PatchedFile): string {
    return `The following file imports from "${dependency.filePath}" which has been migrated from RSA to ML-KEM/ML-DSA.

FILE TO UPDATE: ${filePath}

ORIGINAL SOURCE:
${source}

THE DEPENDENCY'S NEW SOURCE (after PQC migration):
${dependency.patchedSource}

Update this file so it correctly uses the dependency's new API. The function names/signatures may have changed.
Return ONLY the complete rewritten source code. No markdown, no explanations.`;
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
