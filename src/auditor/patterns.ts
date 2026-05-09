import { Node, SyntaxKind, type CallExpression } from 'ts-morph';
import type { FindingCategory, Severity } from '../core/types.js';

export interface DetectionPattern {
  name: string;
  category: FindingCategory;
  severity: Severity;
  legacyAlgorithm: string;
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
    match(node) {
      return isPropertyCall(node, 'crypto', 'generateKeyPairSync') && firstArgEquals(node, 'rsa');
    },
  },
  {
    name: 'crypto.generateKeyPair("rsa")',
    category: 'key-generation',
    severity: 'critical',
    legacyAlgorithm: 'RSA-2048',
    match(node) {
      return isPropertyCall(node, 'crypto', 'generateKeyPair') && firstArgEquals(node, 'rsa');
    },
  },
  {
    name: 'crypto.publicEncrypt()',
    category: 'encryption',
    severity: 'critical',
    legacyAlgorithm: 'RSA-OAEP',
    match(node) {
      return isPropertyCall(node, 'crypto', 'publicEncrypt');
    },
  },
  {
    name: 'crypto.privateDecrypt()',
    category: 'decryption',
    severity: 'critical',
    legacyAlgorithm: 'RSA-OAEP',
    match(node) {
      return isPropertyCall(node, 'crypto', 'privateDecrypt');
    },
  },
  {
    name: 'crypto.createSign()',
    category: 'signing',
    severity: 'high',
    legacyAlgorithm: 'RSA-SHA256',
    match(node) {
      return isPropertyCall(node, 'crypto', 'createSign');
    },
  },
  {
    name: 'crypto.createVerify()',
    category: 'verification',
    severity: 'high',
    legacyAlgorithm: 'RSA-SHA256',
    match(node) {
      return isPropertyCall(node, 'crypto', 'createVerify');
    },
  },
];
