import { useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { LogEntry, ScanStatus } from '../../types/scan';

const MODULE_COLORS: Record<string, string> = {
  FLAG: 'text-red-400',
  AUDITOR: 'text-blue-400',
  'AI-SCAN': 'text-blue-400',
  HYBRID: 'text-blue-400',
  UPGRADER: 'text-violet-400',
  'PR-GEN': 'text-emerald-400',
  PIPELINE: 'text-cyan-400',
  SYSTEM: 'text-zinc-400',
};

function getLogColor(entry: LogEntry): string {
  return MODULE_COLORS[entry.module.trim()] ?? 'text-zinc-400';
}

interface TraceLogProps {
  logs: LogEntry[];
  status: ScanStatus;
}

export function TraceLog({ logs, status }: TraceLogProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs.length]);

  return (
    <div className="overflow-hidden rounded-xl border border-[--panel-border] bg-[--panel-surface] ring-1 ring-white/5">
      {/* Title bar */}
      <div className="flex items-center justify-between border-b border-[--panel-border] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            <span className="h-3 w-3 rounded-full bg-red-500/80" />
            <span className="h-3 w-3 rounded-full bg-yellow-500/80" />
            <span className="h-3 w-3 rounded-full bg-green-500/80" />
          </div>
          <span className="text-sm font-medium text-zinc-400">
            QLocate — Live Trace
          </span>
        </div>
        <div className="flex items-center gap-3">
          {status === 'running' && (
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800">
              <motion.div
                className="h-full rounded-full bg-cyan-500"
                animate={{ width: ['0%', '100%'] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
              />
            </div>
          )}
          {status === 'done' && (
            <span className="text-xs font-medium text-emerald-400">Complete</span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="h-[420px] overflow-y-auto p-4 font-mono text-sm leading-relaxed">
        {status === 'idle' && logs.length === 0 && (
          <div className="flex h-full items-center justify-center text-zinc-600">
            Enter a repository above and click "Run Scan" to start
          </div>
        )}

        <AnimatePresence initial={false}>
          {logs.map((entry, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.15 }}
              className={`whitespace-pre-wrap ${getLogColor(entry)} ${
                entry.level === 'flag' ? 'font-semibold' : ''
              }`}
            >
              {entry.raw}
            </motion.div>
          ))}
        </AnimatePresence>

        {status === 'running' && (
          <motion.span
            className="inline-block h-4 w-2 bg-cyan-400"
            animate={{ opacity: [1, 0] }}
            transition={{ duration: 0.8, repeat: Infinity, repeatType: 'reverse' }}
          />
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
