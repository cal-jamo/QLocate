import { useState, type FormEvent, useEffect, useRef, useCallback } from 'react';
import { FolderGit2, Play, Loader2, Search } from 'lucide-react';
import type { ScanStatus } from '../hooks/useScanStream';

interface RepoResult {
  fullName: string;
  description: string;
  stars: number;
  language: string;
}

interface RepoSelectorProps {
  status: ScanStatus;
  onScan: (repo?: string) => void;
}

async function fetchRepoResults(query: string): Promise<RepoResult[]> {
  const qs = query ? `q=${encodeURIComponent(query)}` : '';
  const res = await fetch(`/api/github/repo-search${qs ? `?${qs}` : ''}`);
  const data = (await res.json()) as { items?: RepoResult[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? res.statusText);
  }
  return data.items ?? [];
}

export default function RepoSelector({ status, onScan }: RepoSelectorProps) {
  const [repo, setRepo] = useState('cal-jamo/vulnerable-enterprise-api');
  const [results, setResults] = useState<RepoResult[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRunning = status === 'running';

  const closeDropdownSoon = () => {
    blurTimer.current = setTimeout(() => setDropdownOpen(false), 150);
  };

  const cancelBlurTimer = () => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
  };

  const runSearch = useCallback(async (query: string) => {
    setSearchLoading(true);
    setSearchError(null);
    try {
      const items = await fetchRepoResults(query.length >= 2 ? query : '');
      setResults(items);
      setHighlightIdx(items.length > 0 ? 0 : -1);
    } catch (e) {
      setResults([]);
      setSearchError(String(e));
      setHighlightIdx(-1);
    } finally {
      setSearchLoading(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      if (blurTimer.current) clearTimeout(blurTimer.current);
    };
  }, []);

  const scheduleSearch = useCallback(
    (query: string) => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      searchTimer.current = setTimeout(() => {
        void runSearch(query);
      }, 280);
    },
    [runSearch],
  );

  const handleFocus = () => {
    cancelBlurTimer();
    setDropdownOpen(true);
    void runSearch(repo.trim().length >= 2 ? repo.trim() : '');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setDropdownOpen(false);
    const trimmed = repo.trim();
    onScan(trimmed || undefined);
  };

  const pickResult = (fullName: string) => {
    setRepo(fullName);
    setDropdownOpen(false);
    cancelBlurTimer();
  };

  const onInputChange = (value: string) => {
    setRepo(value);
    setDropdownOpen(true);
    scheduleSearch(value.trim());
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || results.length === 0) {
      if (e.key === 'Escape') setDropdownOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => (i + 1) % results.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => (i <= 0 ? results.length - 1 : i - 1));
      return;
    }
    if (e.key === 'Enter' && highlightIdx >= 0 && results[highlightIdx]) {
      e.preventDefault();
      pickResult(results[highlightIdx].fullName);
      return;
    }
    if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  return (
    <div className="space-y-2">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <FolderGit2 className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <Search className="pointer-events-none absolute right-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-zinc-600" />
          <input
            type="text"
            value={repo}
            onChange={(e) => onInputChange(e.target.value)}
            onFocus={handleFocus}
            onBlur={closeDropdownSoon}
            onKeyDown={onKeyDown}
            placeholder="Search GitHub repos or paste owner/repo"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            disabled={isRunning}
            aria-autocomplete="list"
            aria-expanded={dropdownOpen}
            className="w-full rounded-lg border border-[#1e1e2e] bg-[#0c0c14] py-2.5 pl-10 pr-11 font-mono text-sm text-zinc-200 placeholder-zinc-600 outline-none ring-1 ring-white/5 transition-all focus:border-cyan-500/40 focus:ring-cyan-500/20 disabled:opacity-50"
          />

          {dropdownOpen && (
            <div
              className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-lg border border-[#1e1e2e] bg-[#0c0c14] py-1 shadow-xl shadow-black/40 ring-1 ring-white/5"
              onMouseDown={(e) => e.preventDefault()}
            >
              {searchLoading && (
                <div className="flex items-center gap-2 px-3 py-3 text-xs text-zinc-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Searching…
                </div>
              )}
              {!searchLoading && searchError && (
                <div className="px-3 py-3 text-xs text-amber-400/90">{searchError}</div>
              )}
              {!searchLoading && !searchError && results.length === 0 && (
                <div className="px-3 py-3 text-xs text-zinc-600">
                  {repo.trim().length >= 2
                    ? 'No matches. Adjust your search or paste owner/repo and run.'
                    : 'Recently updated repos you can access. Type to search all of GitHub.'}
                </div>
              )}
              {!searchLoading &&
                !searchError &&
                results.map((r, i) => (
                  <button
                    key={r.fullName}
                    type="button"
                    onClick={() => pickResult(r.fullName)}
                    className={`flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm transition-colors ${
                      i === highlightIdx ? 'bg-cyan-500/10' : 'hover:bg-white/5'
                    }`}
                  >
                    <span className="font-mono text-zinc-200">{r.fullName}</span>
                    <span className="line-clamp-1 text-xs text-zinc-500">
                      {r.description ||
                        `${r.language ? `${r.language} · ` : ''}${r.stars.toLocaleString()} ★`}
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>
        <button
          type="submit"
          disabled={isRunning}
          className="flex shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-500/10 px-5 py-2.5 text-sm font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-[8.5rem]"
        >
          {isRunning ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          {isRunning ? 'Scanning...' : status === 'done' ? 'Re-scan' : 'Run Scan'}
        </button>
      </form>
      <p className="text-xs text-zinc-600">
        Search uses GitHub&apos;s repo search on the server (authenticated). Focus the field for your
        recent repos; type 2+ characters to search. Arrow keys / Enter selects a hit.
      </p>
    </div>
  );
}
