import { useScanStream } from './hooks/use-scan-stream';
import { Header } from './layout/header';
import { Footer } from './layout/footer';
import { Section } from './layout/section';
import { ErrorBanner } from './layout/error-banner';
import { PRBanner } from './layout/pr-banner';
import { HeroMetrics } from './features/metrics/hero-metrics';
import { ROICalculator } from './features/metrics/roi-calculator';
import { RepoSelector } from './features/scanner/repo-selector';
import { TraceLog } from './features/scanner/trace-log';
import { RemediationReview } from './features/remediation/remediation-review';

export default function App() {
  const { logs, result, status, error, startScan } = useScanStream();

  return (
    <div className="min-h-screen bg-[--page-bg] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <Header />

        <Section>
          <HeroMetrics result={result} />
        </Section>

        <Section title="Target Repository">
          <RepoSelector status={status} onScan={startScan} />
        </Section>

        <Section title="Agent Trace Log">
          <TraceLog logs={logs} status={status} />
        </Section>

        {status === 'error' && <ErrorBanner message={error} />}

        <RemediationReview result={result} status={status} />

        <PRBanner url={result?.prUrl} />

        <Section>
          <ROICalculator result={result} />
        </Section>

        <Footer />
      </div>
    </div>
  );
}
