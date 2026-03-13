import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { SecurityAuditResult } from '@/lib/types';

export function useSecurity() {
  const [results, setResults] = useState<SecurityAuditResult[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAudit = useCallback(async () => {
    try {
      const res = await apiFetch('/api/security/audit');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setResults(data);
        else if (data.results && Array.isArray(data.results)) setResults(data.results);
      }
    } catch {
      // Silent — sidebar is non-critical
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAudit();
  }, [fetchAudit]);

  const summary = {
    pass: results.filter((r) => r.status === 'pass').length,
    warn: results.filter((r) => r.status === 'warn').length,
    fail: results.filter((r) => r.status === 'fail').length,
    info: results.filter((r) => r.status === 'info').length,
  };

  return { results, summary, loading, refetch: fetchAudit };
}
