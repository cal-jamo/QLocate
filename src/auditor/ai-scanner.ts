import path from 'node:path';
import type { IAuditor, ILLMProvider, IFileSystem } from '../core/interfaces.js';
import type { Finding, FindingCategory, ScanResult, Severity } from '../core/types.js';
import { Logger } from '../core/logger.js';

const SYSTEM_PROMPT = `You are a cryptographic security auditor. Analyze the source file for LEGACY cryptography that is NOT quantum-safe.

CRITICAL: Many repos have ALREADY been migrated. If the file uses NIST post-quantum modules (ML-KEM / ML-DSA) or the @noble/post-quantum library, you MUST return [] for those APIs. Do NOT label ML-KEM encapsulation or AES-GCM used *after* a KEM shared secret as "RSA".

For EACH real legacy finding only, return a JSON object with these exact fields:
- "line": the 1-based line number in the source file
- "category": one of "key-generation", "encryption", "decryption", "signing", "verification"
- "legacyAlgorithm": the algorithm name (e.g. "RSA-2048", "ECDSA-P256", "3DES", "MD5")
- "severity": "critical" for RSA/DSA key generation and encryption, "high" for signing/hashing with weak algos, "medium" for deprecated but less exploitable patterns
- "codeSnippet": the exact line of code containing the vulnerability (short, single line)
- "reason": one short sentence (why this matters for post-quantum migration risk)

FLAG these as quantum-unsafe (only if actually present in the source):
- Node crypto.generateKeyPair / generateKeyPairSync with 'rsa'
- crypto.publicEncrypt, crypto.privateDecrypt, createSign/createVerify with RSA keys
- RSA, DSA, ECDSA, ECDH, classical DH
- 3DES, RC4, DES, Blowfish
- MD5, SHA-1 for signatures or MACs

NEVER FLAG (return no entry for these lines):
- Import or use of @noble/post-quantum (e.g. ml_kem768, ml_dsa65, ml_kem1024, paths like .../ml-kem.js, .../ml-dsa.js)
- Calls: ml_kem768.keygen, ml_kem768.encapsulate, ml_kem768.decapsulate, ml_dsa65.sign, ml_dsa65.verify, ml_dsa65.keygen
- @noble/ciphers (e.g. gcm from AES) when used with KEM-derived keys or standard modern AES-GCM
- ML-KEM, ML-DSA, SLH-DSA, XMSS, LMS, Kyber, Dilithium (when clearly PQC library usage)
- AES-128/192/256-GCM, ChaCha20-Poly1305, SHA-256/384/512 for hashing
- HKDF, PBKDF2, scrypt, bcrypt, argon2

If the file is already fully migrated to ML-KEM + symmetric encryption, respond with [].

Return ONLY a JSON array (no markdown, no explanation). If no findings, return [].

Example response:
[{"line":12,"category":"key-generation","legacyAlgorithm":"RSA-2048","severity":"critical","codeSnippet":"crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })","reason":"RSA key generation binds this module to a classically-hard problem that lacks a PQ upgrade path"}]`;

const FILE_EXTENSIONS = [
  '**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx',
  '**/*.py',
  '**/*.java',
  '**/*.go',
  '**/*.rs',
  '**/*.rb',
  '**/*.cs',
  '**/*.cpp', '**/*.c', '**/*.h',
  '**/*.php',
];

const IGNORE_DIRS = ['node_modules', '.git', 'dist', 'build', '__pycache__', '.venv', 'vendor'];
const MAX_FILE_SIZE = 64 * 1024; // 64 KB — skip very large files

/** Lines that already implement PQC / approved modern crypto — drop LLM false positives. */
function isAlreadyPostQuantumOrSafeLine(lineText: string, snippet: string): boolean {
  const blob = `${lineText}\n${snippet}`.toLowerCase();

  if (
    /ml_kem\d*|ml-kem|mlkem|@noble\/post-quantum|noble\/post-quantum|post-quantum\/ml-kem|post-quantum\/ml-dsa/.test(
      blob,
    )
  ) {
    return true;
  }
  if (/ml_dsa\d*|ml-dsa|mldsa/.test(blob)) return true;
  if (/\b(kyber|dilithium|sphincs\+|falcon)\b/.test(blob) && !/\brsa\b|\.generatekeypairsync\s*\(\s*['"]rsa/.test(blob)) {
    return true;
  }
  // KEM API shape from typical @noble ML-KEM rewrites
  if (
    /\.(keygen|encapsulate|decapsulate)\s*\(/.test(blob) &&
    (/ml_kem|cipherText|sharedSecret|secretKey|publicKey/.test(blob) || /uint8array/i.test(blob))
  ) {
    return true;
  }
  if (/@noble\/ciphers|from ['"]@noble\/ciphers/.test(blob) && /\bgcm\s*\(/.test(blob)) return true;

  return false;
}

function lineAt(content: string, oneBasedLine: number): string {
  const lines = content.split('\n');
  return lines[oneBasedLine - 1] ?? '';
}

export class AIScanner implements IAuditor {
  constructor(
    private readonly llm: ILLMProvider,
    private readonly fs: IFileSystem,
    private readonly logger: Logger,
  ) {}

  async scan(repoPath: string): Promise<ScanResult> {
    const start = performance.now();
    const absPath = path.resolve(repoPath);

    this.logger.info('AI-SCAN', `Starting AI-powered deep scan of ${absPath}`);
    this.logger.info('AI-SCAN', `LLM provider: ${this.llm.name}`);

    const files = await this.collectFiles(absPath);
    this.logger.info('AI-SCAN', `Found ${files.length} source file(s) to analyze`);

    const allFindings: Finding[] = [];
    let totalLines = 0;

    for (let i = 0; i < files.length; i++) {
      const relPath = files[i];
      const fullPath = path.join(absPath, relPath);

      let content: string;
      try {
        content = await this.fs.readFile(fullPath);
      } catch {
        this.logger.warn('AI-SCAN', `Skipped ${relPath} (unreadable)`);
        continue;
      }

      if (content.length > MAX_FILE_SIZE) {
        this.logger.warn('AI-SCAN', `Skipped ${relPath} (too large: ${(content.length / 1024).toFixed(0)} KB)`);
        continue;
      }

      const lineCount = content.split('\n').length;
      totalLines += lineCount;

      this.logger.info('AI-SCAN', `Analyzing ${relPath} (${i + 1}/${files.length})...`);

      try {
        const findings = await this.analyzeFile(relPath, content);
        if (findings.length > 0) {
          this.logger.flag('AI-SCAN', `${findings.length} finding(s) in ${relPath}`);
          allFindings.push(...findings);
        }
      } catch (err) {
        this.logger.warn('AI-SCAN', `LLM analysis failed for ${relPath}: ${err}`);
      }
    }

    const durationMs = Math.round(performance.now() - start);
    this.logger.info('AI-SCAN', '─'.repeat(50));
    this.logger.success(
      'AI-SCAN',
      `AI deep scan complete: ${allFindings.length} finding(s) across ${files.length} file(s) in ${durationMs}ms`,
    );

    return { findings: allFindings, scannedFiles: files.length, totalLines, durationMs };
  }

  private async collectFiles(absPath: string): Promise<string[]> {
    const results: string[] = [];
    for (const pattern of FILE_EXTENSIONS) {
      try {
        const matches = await this.fs.glob(pattern, absPath);
        results.push(...matches);
      } catch {
        // pattern had no matches — that's fine
      }
    }

    return results.filter((f) => !IGNORE_DIRS.some((d) => f.includes(`${d}/`) || f.startsWith(`${d}/`)));
  }

  private async analyzeFile(relPath: string, content: string): Promise<Finding[]> {
    const userPrompt = `File: ${relPath}\n\n\`\`\`\n${content}\n\`\`\``;
    const llmRaw = await this.llm.complete(SYSTEM_PROMPT, userPrompt);

    const jsonStr = llmRaw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      const match = jsonStr.match(/\[[\s\S]*\]/);
      if (!match) return [];
      parsed = JSON.parse(match[0]);
    }

    if (!Array.isArray(parsed)) return [];

    const mapped = parsed
      .filter((f: any) => f && typeof f.line === 'number' && f.legacyAlgorithm)
      .map((f: any): Finding => ({
        filePath: relPath,
        line: f.line,
        column: 0,
        category: this.normalizeCategory(f.category),
        legacyAlgorithm: String(f.legacyAlgorithm),
        severity: this.normalizeSeverity(f.severity),
        codeSnippet: String(f.codeSnippet ?? ''),
        contextBlock: String(f.codeSnippet ?? ''),
        detectedBy: 'llm',
        aiReason: typeof f.reason === 'string' ? f.reason : undefined,
      }));

    const kept: Finding[] = [];
    let dropped = 0;
    for (const finding of mapped) {
      const srcLine = lineAt(content, finding.line);
      if (isAlreadyPostQuantumOrSafeLine(srcLine, finding.codeSnippet)) {
        dropped++;
        continue;
      }
      const algo = finding.legacyAlgorithm.toLowerCase();
      const blob = `${srcLine}\n${finding.codeSnippet}`.toLowerCase();
      if (
        /rsa|oaep|pkcs#?1/.test(algo) &&
        !/\brsa\b|publicencrypt|privatedecrypt|generatekeypair|createSign|createVerify|'rsa'|"rsa"/.test(blob)
      ) {
        dropped++;
        continue;
      }
      kept.push(finding);
    }

    if (dropped > 0) {
      this.logger.info('AI-SCAN', `  Filtered ${dropped} false positive(s) (already PQC / mislabeled) in ${relPath}`);
    }

    return kept;
  }

  private normalizeCategory(raw: string): FindingCategory {
    const valid: FindingCategory[] = ['key-generation', 'encryption', 'decryption', 'signing', 'verification'];
    return valid.includes(raw as FindingCategory) ? (raw as FindingCategory) : 'encryption';
  }

  private normalizeSeverity(raw: string): Severity {
    const valid: Severity[] = ['critical', 'high', 'medium'];
    return valid.includes(raw as Severity) ? (raw as Severity) : 'high';
  }
}
