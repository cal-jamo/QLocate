import { Node, SyntaxKind, type CallExpression } from 'ts-morph';
import type { FindingCategory, Severity } from '../core/types.js';

export interface DetectionPattern {
  name: string;
  category: FindingCategory;
  severity: Severity;
  legacyAlgorithm: string;
  reason: string;
  match(node: CallExpression): boolean;
}

function isPropertyCall(node: CallExpression, objectName: string, methodName: string): boolean {
  const expr = node.getExpression();
  if (!Node.isPropertyAccessExpression(expr)) return false;
  return expr.getExpression().getText() === objectName && expr.getName() === methodName;
}

function firstArgEquals(node: CallExpression, value: string): boolean {
  const args = node.getArguments();
  if (args.length === 0) return false;
  const first = args[0];
  if (!Node.isStringLiteral(first)) return false;
  return first.getLiteralText() === value;
}

export const RSA_PATTERNS: DetectionPattern[] = [
  {
    name: 'crypto.generateKeyPairSync("rsa")',
    category: 'key-generation',
    severity: 'critical',
    legacyAlgorithm: 'RSA-2048',
    reason: 'RSA key generation creates a 2048-bit keypair whose security relies on integer factorization — a problem efficiently solvable by Shor\'s algorithm on a sufficiently large quantum computer. Replace with ML-KEM-768 key generation (FIPS 203).',
    match(node) {
      return isPropertyCall(node, 'crypto', 'generateKeyPairSync') && firstArgEquals(node, 'rsa');
    },
  },
  {
    name: 'crypto.generateKeyPair("rsa")',
    category: 'key-generation',
    severity: 'critical',
    legacyAlgorithm: 'RSA-2048',
    reason: 'Async RSA key generation anchors this service to classically-hard factoring. A "harvest now, decrypt later" attack means data encrypted today is at risk once CRQCs arrive. Replace with ML-KEM-768 keygen.',
    match(node) {
      return isPropertyCall(node, 'crypto', 'generateKeyPair') && firstArgEquals(node, 'rsa');
    },
  },
  {
    name: 'crypto.publicEncrypt()',
    category: 'encryption',
    severity: 'critical',
    legacyAlgorithm: 'RSA-OAEP',
    reason: 'RSA-OAEP public-key encryption is vulnerable to quantum key recovery. Transition to ML-KEM-768 encapsulation + AES-256-GCM for hybrid confidentiality aligned with NIST SP 800-227.',
    match(node) {
      return isPropertyCall(node, 'crypto', 'publicEncrypt');
    },
  },
  {
    name: 'crypto.privateDecrypt()',
    category: 'decryption',
    severity: 'critical',
    legacyAlgorithm: 'RSA-OAEP',
    reason: 'RSA private-key decryption counterpart to publicEncrypt. Must be replaced with ML-KEM-768 decapsulation to recover the shared secret, then symmetric AES-GCM decryption.',
    match(node) {
      return isPropertyCall(node, 'crypto', 'privateDecrypt');
    },
  },
  {
    name: 'crypto.createSign()',
    category: 'signing',
    severity: 'high',
    legacyAlgorithm: 'RSA-SHA256',
    reason: 'RSA-based digital signatures (PKCS#1 v1.5 or PSS) will be forgeable by a quantum adversary. NIST mandates transition to ML-DSA-65 (FIPS 204) for signing by 2035.',
    match(node) {
      return isPropertyCall(node, 'crypto', 'createSign');
    },
  },
  {
    name: 'crypto.createVerify()',
    category: 'verification',
    severity: 'high',
    legacyAlgorithm: 'RSA-SHA256',
    reason: 'Signature verification using RSA keys. When paired with quantum-vulnerable signing keys, verification provides no assurance of authenticity. Migrate to ML-DSA-65 verify.',
    match(node) {
      return isPropertyCall(node, 'crypto', 'createVerify');
    },
  },
];
