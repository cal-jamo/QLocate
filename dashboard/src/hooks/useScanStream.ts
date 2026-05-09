import { useState, useCallback, useRef } from 'react';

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

export function useScanStream() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [status, setStatus] = useState<ScanStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const sourceRef = useRef<EventSource | null>(null);

  const startScan = useCallback((repo?: string) => {
    setLogs([]);
    setResult(null);
    setError(null);
    setStatus('running');

    sourceRef.current?.close();

    const params = new URLSearchParams();
    if (repo) params.set('repo', repo);
    const qs = params.toString();
    const url = `/api/scan${qs ? `?${qs}` : ''}`;

    const es = new EventSource(url);
    sourceRef.current = es;

    es.addEventListener('log', (e) => {
      const entry: LogEntry = JSON.parse(e.data);
      setLogs((prev) => [...prev, entry]);
    });

    es.addEventListener('result', (e) => {
      const data = JSON.parse(e.data) as ScanResult;
      const findingCount =
        typeof data.findingCount === 'number'
          ? data.findingCount
          : Array.isArray(data.findings)
            ? data.findings.length
            : 0;

      const normalized: ScanResult = {
        findingCount,
        scannedFiles: data.scannedFiles ?? 0,
        totalLines: data.totalLines ?? 0,
        durationMs: data.durationMs ?? 0,
        patchedFiles: data.patchedFiles ?? 0,
        prUrl: data.prUrl ?? null,
        findings: Array.isArray(data.findings)
          ? (data.findings as FindingDetailDTO[])
          : [],
        patchReports: Array.isArray(data.patchReports)
          ? (data.patchReports as PatchReportDTO[])
          : [],
      };
      setResult(normalized);
    });

    es.addEventListener('done', () => {
      setStatus('done');
      es.close();
    });

    es.addEventListener('error', (e) => {
      if (es.readyState === EventSource.CLOSED) return;
      const data = (e as MessageEvent).data;
      try {
        const parsed = JSON.parse(data);
        setError(parsed.message ?? 'Unknown error');
      } catch {
        setError('Connection lost');
      }
      setStatus('error');
      es.close();
    });

    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) return;
      es.close();
    };
  }, []);

  return { logs, result, status, error, startScan };
}
