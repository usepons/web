import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { WsInboundMessage, ProviderHealthProfile } from '@/lib/types';

export function useProviderHealth(
  onMessage?: (handler: (msg: WsInboundMessage) => void) => () => void,
) {
  const [profiles, setProfiles] = useState<ProviderHealthProfile[]>([]);
  const [providers, setProviders] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchHealth = useCallback(async () => {
    try {
      const res = await apiFetch('/api/providers/health');
      if (res.ok) {
        const data = await res.json();
        if (data.profiles && Array.isArray(data.profiles)) setProfiles(data.profiles);
        if (data.providers && Array.isArray(data.providers)) setProviders(data.providers);
      }
    } catch {
      // Silent — sidebar is non-critical
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30000);
    return () => clearInterval(interval);
  }, [fetchHealth]);

  // Re-fetch on failover WS events
  useEffect(() => {
    if (!onMessage) return;
    return onMessage((msg) => {
      if (
        msg.type === 'failover:attempt' ||
        msg.type === 'failover:exhausted' ||
        msg.type === 'failover:profile_health'
      ) {
        fetchHealth();
      }
    });
  }, [onMessage, fetchHealth]);

  return { profiles, providers, loading, refresh: fetchHealth };
}
