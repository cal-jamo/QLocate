import { Shield, ExternalLink } from 'lucide-react';
import HeroMetrics from './components/HeroMetrics';
import AgentTraceLog from './components/AgentTraceLog';
import ROICalculator from './components/ROICalculator';
import RepoSelector from './components/RepoSelector';
import RemediationReview from './components/RemediationReview';
import { useScanStream } from './hooks/useScanStream';

export default function App() {
  const { logs, result, status, error, startScan } = useScanStream();

  return (
    <div className="min-h-screen bg-[#0a0a0f] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* Header */}
        <header className="text-center">
          <div className="mb-2 flex items-center justify-center gap-2">
            <Shield className="h-8 w-8 text-cyan-400" />
            <h1 className="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-4xl font-bold tracking-tight text-transparent">
              Q-Day Auditor
            </h1>
          </div>
          <p className="text-sm text-zinc-500">
            Automated Post-Quantum Cryptography Migration Agent
          </p>
        </header>

        {/* Executive Hero Metrics */}
        <section>
          <HeroMetrics result={result} />
        </section>

        {/* Repo Selector */}
        <section>
          <h2 className="mb-4 text-lg font-semibold text-zinc-300">
            Target Repository
          </h2>
          <RepoSelector status={status} onScan={startScan} />
        </section>

        {/* Agentic Trace Log */}
        <section>
          <h2 className="mb-4 text-lg font-semibold text-zinc-300">
            Agent Trace Log
          </h2>
          <AgentTraceLog logs={logs} status={status} />
        </section>

        {status === 'error' && error && (
          <section>
            <p className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </p>
          </section>
        )}

        <RemediationReview result={result} status={status} />

        {/* PR Link Banner */}
        {result?.prUrl && (
          <section>
            <a
              href={result.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5 transition-all duration-300 hover:border-emerald-500/40 hover:shadow-[0_0_20px_rgba(52,211,153,0.08)]"
            >
              <div>
                <p className="text-sm font-medium text-emerald-400">
                  Security Remediation PR Opened
                </p>
                <p className="mt-1 font-mono text-xs text-zinc-400">
                  {result.prUrl}
                </p>
              </div>
              <ExternalLink className="h-5 w-5 shrink-0 text-emerald-400" />
            </a>
          </section>
        )}

        {/* ROI Calculator */}
        <section>
          <ROICalculator result={result} />
        </section>

        {/* Footer */}
        <footer className="flex items-center justify-center gap-2 pt-4 text-xs text-zinc-600">
          <span className="rounded-full border border-[#1e1e2e] bg-[#111118] px-3 py-1">
            Powered by NIST FIPS 203 / ML-KEM-768
          </span>
        </footer>
      </div>
    </div>
  );
}
