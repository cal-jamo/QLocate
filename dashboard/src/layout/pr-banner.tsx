import { ExternalLink } from 'lucide-react';

interface PRBannerProps {
  url: string | null | undefined;
}

export function PRBanner({ url }: PRBannerProps) {
  if (!url) return null;
  return (
    <section>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5 transition-all duration-300 hover:border-emerald-500/40 hover:shadow-[0_0_20px_rgba(52,211,153,0.08)]"
      >
        <div>
          <p className="text-sm font-medium text-emerald-400">
            Security Remediation PR Opened
          </p>
          <p className="mt-1 font-mono text-xs text-zinc-400">{url}</p>
        </div>
        <ExternalLink className="h-5 w-5 shrink-0 text-emerald-400" />
      </a>
    </section>
  );
}
