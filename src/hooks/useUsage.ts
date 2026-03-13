import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { UsageData, WsInboundMessage } from '@/lib/types';

export function useUsage(
  onMessage?: (handler: (msg: WsInboundMessage) => void) => () => void,
) {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUsage = useCallback(async () => {
    try {
      const res = await apiFetch('/api/usage');
      if (res.ok) {
        const data = await res.json();
        setUsage({
          dailySpend: data.daily.spend,
          monthlySpend: data.monthly.spend,
          dailyLimit: data.daily.limit,
          monthlyLimit: data.monthly.limit,
          totalTokens: data.summary.totalTokens,
          entries: data.summary.entries,
        });
      }
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsage();
    const interval = setInterval(fetchUsage, 30000);
    return () => clearInterval(interval);
  }, [fetchUsage]);

  // Real-time updates via WebSocket
  useEffect(() => {
    if (!onMessage) return;
    return onMessage((msg) => {
      if (msg.type === 'usage:updated') {
        setUsage({
          dailySpend: msg.dailySpend,
          monthlySpend: msg.monthlySpend,
          dailyLimit: msg.dailyLimit,
          monthlyLimit: msg.monthlyLimit,
          totalTokens: msg.totalTokens,
          entries: msg.entries,
        });
      }
    });
  }, [onMessage]);

  return { usage, loading, refresh: fetchUsage };
}
