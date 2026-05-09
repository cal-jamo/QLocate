import { useState, useEffect, useCallback } from 'react';

export function useStreamingLogs(logs: string[], intervalMs = 600) {
  const [visibleCount, setVisibleCount] = useState(0);

  useEffect(() => {
    setVisibleCount(0);
  }, [logs]);

  useEffect(() => {
    if (visibleCount >= logs.length) return;

    const timer = setTimeout(() => {
      setVisibleCount((prev) => prev + 1);
    }, intervalMs);

    return () => clearTimeout(timer);
  }, [visibleCount, logs.length, intervalMs]);

  const reset = useCallback(() => setVisibleCount(0), []);

  return {
    visibleLogs: logs.slice(0, visibleCount),
    isComplete: visibleCount >= logs.length,
    progress: logs.length > 0 ? visibleCount / logs.length : 0,
    reset,
  };
}
