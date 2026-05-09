export type FindingCategory =
  | 'key-generation'
  | 'encryption'
  | 'decryption'
  | 'signing'
  | 'verification';

export type Severity = 'critical' | 'high' | 'medium';

/** Which layer of the hybrid auditor reported the finding. */
export type FindingDetector = 'ts-morph' | 'llm' | 'both';

export interface Finding {
  filePath: string;
  line: number;
  column: number;
  category: FindingCategory;
  legacyAlgorithm: string;
  codeSnippet: string;
  contextBlock: string;
  severity: Severity;
  /** Present when produced by scanners; omitted in older code paths defaults to inferred in UI. */
  detectedBy?: FindingDetector;
  /** Short explanation from LLM deep scan when provided. */
  aiReason?: string;
}

export interface PatchedFile {
  filePath: string;
  originalSource: string;
  patchedSource: string;
  findings: Finding[];
}

export interface RepoTarget {
  owner: string;
  repo: string;
  baseBranch?: string;
}

export interface ScanResult {
  findings: Finding[];
  scannedFiles: number;
  totalLines: number;
  durationMs: number;
}
