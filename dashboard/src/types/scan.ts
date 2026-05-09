export interface LogEntry {
  timestamp: string;
  module: string;
  level: string;
  message: string;
  raw: string;
}

export type FindingSeverity = 'critical' | 'high' | 'medium';

export type FindingDetector = 'ts-morph' | 'llm' | 'both';

export interface FindingDetailDTO {
  filePath: string;
  line: number;
  column: number;
  category: string;
  legacyAlgorithm: string;
  codeSnippet: string;
  contextBlock: string;
  severity: FindingSeverity;
  detectedBy: FindingDetector;
  aiReason?: string;
}

export interface PatchReportDTO {
  filePath: string;
  findingCountForFile: number;
  unifiedDiff: string;
  truncated: boolean;
}

export interface ScanResult {
  findingCount: number;
  scannedFiles: number;
  totalLines: number;
  durationMs: number;
  patchedFiles: number;
  prUrl: string | null;
  findings: FindingDetailDTO[];
  patchReports: PatchReportDTO[];
}

export type ScanStatus = 'idle' | 'running' | 'done' | 'error';
