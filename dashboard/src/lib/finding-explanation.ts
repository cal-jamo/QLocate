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

const MIGRATION_TARGETS: Record<string, string> = {
  'key-generation': 'ML-KEM-768 keygen (FIPS 203) — lattice-based key encapsulation',
  encryption: 'ML-KEM-768 encapsulate + AES-256-GCM for data encryption',
  decryption: 'ML-KEM-768 decapsulate + AES-256-GCM for data decryption',
  signing: 'ML-DSA-65 sign (FIPS 204) — lattice-based digital signatures',
  verification: 'ML-DSA-65 verify (FIPS 204)',
};

export function explainFinding(f: FindingDetailDTO): string {
  const algo = f.legacyAlgorithm.toLowerCase();
  const parts: string[] = [];

  if (/rsa|oaep|pkcs/i.test(algo) && (f.category === 'encryption' || f.category === 'decryption')) {
    parts.push(
      `${f.legacyAlgorithm} relies on the hardness of integer factorization, which is efficiently broken by Shor's algorithm. Data encrypted today can be harvested and decrypted once a cryptanalytically relevant quantum computer (CRQC) exists.`,
    );
  } else if (/rsa|oaep|pkcs/i.test(algo) && f.category === 'key-generation') {
    parts.push(
      `Generating ${f.legacyAlgorithm} keys anchors this system to a factoring-based scheme. NIST's PQ transition timeline (IR 8547) requires agencies and high-value targets to migrate away from RSA by 2035.`,
    );
  } else if (/sign|verify|rsa-sha|ecdsa|dsa/i.test(algo) || f.category === 'signing' || f.category === 'verification') {
    parts.push(
      `${f.legacyAlgorithm} digital signatures can be forged by a quantum adversary running Shor's algorithm against the underlying asymmetric keys. This breaks authentication and non-repudiation guarantees.`,
    );
  } else if (/3des|triple|des|rc4|md5|sha-1|ecb/i.test(algo)) {
    parts.push(
      `${f.legacyAlgorithm} is a deprecated construction with known classical weaknesses. While not directly quantum-vulnerable in the same way as RSA, it falls below the security floor required by modern PQ-hardened baselines.`,
    );
  } else if (/ecdh|diffie|dh\b/i.test(algo)) {
    parts.push(
      `Classical ${f.legacyAlgorithm} key agreement relies on the discrete logarithm problem, broken by quantum algorithms. Replace with KEM-based key establishment (ML-KEM).`,
    );
  } else {
    parts.push(
      `${f.legacyAlgorithm} (${f.category.replace(/-/g, ' ')}) is flagged as quantum-vulnerable and requires review for post-quantum migration readiness.`,
    );
  }

  const target = MIGRATION_TARGETS[f.category];
  if (target) {
    parts.push(`Recommended replacement: ${target}.`);
  }

  return parts.join(' ');
}
