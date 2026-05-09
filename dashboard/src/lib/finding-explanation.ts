import type { FindingDetailDTO, FindingDetector, FindingSeverity } from '../types/scan';

export function severityOrder(s: FindingSeverity): number {
  if (s === 'critical') return 0;
  if (s === 'high') return 1;
  return 2;
}

export function detectorLabel(d: FindingDetector): string {
  if (d === 'ts-morph') return 'Static rules (ts-morph)';
  if (d === 'both') return 'Static + LLM';
  return 'LLM deep scan';
}

export function explainFinding(f: FindingDetailDTO): string {
  const algo = f.legacyAlgorithm.toLowerCase();
  const bits: string[] = [];

  if (/rsa|oaep|pkcs/i.test(algo) || f.category === 'encryption' || f.category === 'decryption') {
    bits.push(
      'RSA-style public-key encryption does not provide long-term confidentiality against a cryptanalytically relevant quantum computer.',
    );
  }
  if (/sign|verify|rsa-sha|ecdsa|dsa/i.test(algo) || f.category === 'signing' || f.category === 'verification') {
    bits.push(
      "Classical digital signature schemes like RSA/ECDSA/DSA are not aligned with NIST\u2019s post-quantum signature standards.",
    );
  }
  if (f.category === 'key-generation' && /rsa|dsa|ecdsa|ecdh/i.test(algo)) {
    bits.push(
      'Key generation for these classical schemes anchors the service to algorithms that are phased out in PQ migration roadmaps.',
    );
  }
  if (/3des|triple|des|rc4|md5|sha-1|ecb/i.test(algo)) {
    bits.push(
      'This construction uses legacy symmetric or hash choices that are inconsistent with modern PQ-hardening baselines.',
    );
  }
  if (/ecdh|diffie|dh\b/i.test(algo)) {
    bits.push(
      'Finite-field or classical elliptic-curve key agreement is being replaced by KEM-centric designs (for example ML-KEM) in PQ programs.',
    );
  }

  if (bits.length === 0) {
    bits.push(
      `Flagged under ${f.category.replace(/-/g, ' ')} \u2014 this pattern commonly requires review for post-quantum migration readiness.`,
    );
  }

  return bits.join(' ');
}
