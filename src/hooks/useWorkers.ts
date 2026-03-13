import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

export interface ProcessInfo {
  id: string;
  type: 'agent' | 'connector' | 'voice-engine';
  pid: number | undefined;
  status: string;
  restarts: number;
  currentRunId?: string;
}

export interface ProcessTreeSnapshot {
  masterPid: number;
  masterUptime: number;
  masterMemory: { rss: number; heapUsed: number; heapTotal: number };
  processes: ProcessInfo[];
  summary: {
    total: number;
    running: number;
    crashed: number;
    agentWorkers: { total: number; busy: number; idle: number; queued: number };
    connectors: number;
    voiceEngine: boolean;
  };
}

export function useWorkers() {
  const [data, setData] = useState<ProcessTreeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchWorkers = useCallback(async () => {
    try {
      const res = await apiFetch('/api/workers');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      // Silent — sidebar is non-critical
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWorkers();
    // Refresh every 30s
    const interval = setInterval(fetchWorkers, 30000);
    return () => clearInterval(interval);
  }, [fetchWorkers]);

  return { data, loading, refetch: fetchWorkers };
}
