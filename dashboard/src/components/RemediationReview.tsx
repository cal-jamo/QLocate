import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, FileCode2, Layers, Sparkles } from 'lucide-react';
import type {
  FindingDetailDTO,
  FindingDetector,
  FindingSeverity,
  PatchReportDTO,
  ScanResult,
} from '../hooks/useScanStream';

function severityOrder(s: FindingSeverity): number {
  if (s === 'critical') return 0;
  if (s === 'high') return 1;
  return 2;
}

function detectorLabel(d: FindingDetector): string {
  if (d === 'ts-morph') return 'Static rules (ts-morph)';
  if (d === 'both') return 'Static + LLM';
  return 'LLM deep scan';
}

/** Honest, migration-focused copy (not vuln-legal claims). */
function explainFinding(f: FindingDetailDTO): string {
  const algo = f.legacyAlgorithm.toLowerCase();
  const bits: string[] = [];

  if (/rsa|oaep|pkcs/i.test(algo) || f.category === 'encryption' || f.category === 'decryption')
    bits.push(
      'RSA-style public-key encryption does not provide long-term confidentiality against a cryptanalytically relevant quantum computer.',
    );
  if (/sign|verify|rsa-sha|ecdsa|dsa/i.test(algo) || f.category === 'signing' || f.category === 'verification')
    bits.push(
      'Classical digital signature schemes like RSA/ECDSA/DSA are not aligned with NIST’s post-quantum signature standards.',
    );
  if (f.category === 'key-generation' && (/rsa|dsa|ecdsa|ecdh/i.test(algo)))
    bits.push(
      'Key generation for these classical schemes anchors the service to algorithms that are phased out in PQ migration roadmaps.',
    );
  if (/3des|triple|des|rc4|md5|sha-1|ecb/i.test(algo))
    bits.push('This construction uses legacy symmetric or hash choices that are inconsistent with modern PQ-hardening baselines.');
  if (/ecdh|diffie|dh\b/i.test(algo))
    bits.push('Finite-field or classical elliptic-curve key agreement is being replaced by KEM-centric designs (for example ML-KEM) in PQ programs.');

  if (bits.length === 0)
    bits.push(
      `Flagged under ${f.category.replace(/-/g, ' ')} — this pattern commonly requires review for post-quantum migration readiness.`,
    );

  return bits.join(' ');
}

function DiffLines({ diff }: { diff: string }) {
  const lines = diff.split('\n');
  return (
    <pre className="max-h-[420px] overflow-auto whitespace-pre rounded-lg border border-[#1e1e2e] bg-[#08080f] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
      {lines.map((line, i) => {
        let cls = 'text-zinc-400';
        if (line.startsWith('+') && !line.startsWith('+++')) cls = 'text-emerald-400';
        else if (line.startsWith('-') && !line.startsWith('---')) cls = 'text-rose-400';
        else if (line.startsWith('@@')) cls = 'text-cyan-400/90';
        return (
          <div key={`${i}-${line.slice(0, 40)}`} className={`${cls} break-all`}>
            {line || ' '}
          </div>
        );
      })}
    </pre>
  );
}

interface RemediationReviewProps {
  result: ScanResult | null;
  status: string;
}

export default function RemediationReview({ result, status }: RemediationReviewProps) {
  const [openFinding, setOpenFinding] = useState<string | null>(null);
  const [openPatch, setOpenPatch] = useState<string | null>(null);

  const sortedByFile = useMemo(() => {
    if (!result?.findings?.length) return [];
    const list = [...result.findings].sort((a, b) => {
      const s = severityOrder(a.severity) - severityOrder(b.severity);
      if (s !== 0) return s;
      return a.line - b.line;
    });
    const map = new Map<string, FindingDetailDTO[]>();
    for (const f of list) {
      const arr = map.get(f.filePath) ?? [];
      arr.push(f);
      map.set(f.filePath, arr);
    }
    return [...map.entries()];
  }, [result?.findings]);

  if (!result && status !== 'done') return null;

  const noFindings =
    status === 'done' && result && result.findingCount === 0;

  return (
    <section>
      <h2 className="mb-4 text-lg font-semibold text-zinc-300">
        Remediation review
      </h2>

      {!result ? (
        <p className="text-sm text-zinc-600">Run a scan to see flagged locations and suggested rewrites.</p>
      ) : noFindings ? (
        <p className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-200/90">
          No legacy crypto patterns surfaced in this run. Nothing to remediate here.
        </p>
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#1e1e2e] bg-[#0c0c14] ring-1 ring-white/5">
            <div className="flex items-center gap-2 border-b border-[#1e1e2e] px-4 py-3">
              <Layers className="h-4 w-4 text-blue-400" />
              <span className="text-sm font-medium text-zinc-300">
                Flagged usages ({result.findingCount})
              </span>
            </div>
            <div className="divide-y divide-[#1e1e2e]/80">
              {sortedByFile.map(([path, findings]) => (
                <div key={path}>
                  <div className="flex items-center gap-2 bg-black/20 px-4 py-2 text-xs font-mono text-cyan-400/90">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                    {path}
                  </div>
                  <ul className="px-2 py-2">
                    {findings.map((f) => {
                      const key = `${f.filePath}:${f.line}:${f.category}`;
                      const open = openFinding === key;
                      return (
                        <li key={key} className="mb-2 last:mb-0">
                          <button
                            type="button"
                            onClick={() => setOpenFinding(open ? null : key)}
                            className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-white/5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                          >
                            <span className="font-mono text-xs text-zinc-300">
                              L{f.line}: <span className="text-zinc-100">{f.legacyAlgorithm}</span>
                              <span className="text-zinc-500"> · {f.category.replace(/-/g, ' ')}</span>
                            </span>
                            <span className="mt-1 flex flex-wrap gap-2 sm:mt-0">
                              <SeverityBadge severity={f.severity} />
                              <DetectorBadge d={f.detectedBy} />
                              <ChevronDown
                                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${open ? 'rotate-180' : ''}`}
                              />
                            </span>
                          </button>
                          <AnimatePresence initial={false}>
                            {open && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="space-y-3 px-4 pb-3 pt-1 text-sm leading-relaxed text-zinc-400">
                                  <p>
                                    <span className="text-zinc-500">PQ migration rationale: </span>
                                    {explainFinding(f)}
                                  </p>
                                  {f.aiReason && (
                                    <p className="flex gap-2 rounded-lg border border-violet-500/15 bg-violet-500/5 p-3 text-xs text-violet-100/95">
                                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                                      <span>
                                        <span className="font-medium text-violet-300">LLM note: </span>
                                        {f.aiReason}
                                      </span>
                                    </p>
                                  )}
                                  <div>
                                    <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-600">
                                      Code snippet
                                    </p>
                                    <pre className="overflow-x-auto rounded-lg border border-[#1e1e2e] bg-black/30 p-2 font-mono text-xs text-zinc-300 whitespace-pre-wrap">
                                      {f.codeSnippet}
                                    </pre>
                                  </div>
                                  {f.contextBlock && f.contextBlock !== f.codeSnippet && (
                                    <div>
                                      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-600">
                                        Context block
                                      </p>
                                      <pre className="max-h-48 overflow-auto rounded-lg border border-[#1e1e2e] bg-black/30 p-2 font-mono text-[11px] text-zinc-400 whitespace-pre-wrap">
                                        {f.contextBlock}
                                      </pre>
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {result.patchReports.length > 0 && (
            <div className="rounded-xl border border-[#1e1e2e] bg-[#0c0c14] ring-1 ring-white/5">
              <div className="flex flex-wrap items-center gap-2 border-b border-[#1e1e2e] px-4 py-3">
                <Layers className="h-4 w-4 text-violet-400" />
                <span className="text-sm font-medium text-zinc-300">
                  Proposed code changes ({result.patchReports.length} file(s))
                </span>
              </div>
              <div className="divide-y divide-[#1e1e2e]/80">
                {result.patchReports.map((p: PatchReportDTO) => {
                  const k = p.filePath;
                  const patchOpen = openPatch === k;
                  return (
                    <div key={k}>
                      <button
                        type="button"
                        onClick={() => setOpenPatch(patchOpen ? null : k)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/5"
                      >
                        <div>
                          <p className="font-mono text-sm text-zinc-200">{p.filePath}</p>
                          <p className="text-xs text-zinc-600">
                            {p.findingCountForFile} finding(s) aggregated for this rewrite
                            {p.truncated ? ' · diff summarized or truncated for size' : ''}
                          </p>
                        </div>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-zinc-500 transition-transform ${patchOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {patchOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="border-t border-[#1e1e2e]/80 px-3 pb-3 pt-2">
                              <DiffLines diff={p.unifiedDiff} />
                              <p className="mt-2 text-[11px] text-zinc-600">
                                Review before merge: ensure runtime behavior matches your integrations; KEM encapsulation replaces direct RSA encrypt.
                              </p>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function SeverityBadge({ severity }: { severity: FindingSeverity }) {
  const cls =
    severity === 'critical'
      ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
      : severity === 'high'
        ? 'border-orange-500/30 bg-orange-500/10 text-orange-200'
        : 'border-yellow-500/25 bg-yellow-500/10 text-yellow-200';
  return (
    <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${cls}`}>
      {severity}
    </span>
  );
}

function DetectorBadge({ d }: { d: FindingDetector }) {
  const cls =
    d === 'ts-morph'
      ? 'border-blue-500/30 bg-blue-500/10 text-blue-300'
      : d === 'both'
        ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200'
        : 'border-violet-500/30 bg-violet-500/10 text-violet-200';
  return (
    <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${cls}`}>
      {detectorLabel(d)}
    </span>
  );
}
