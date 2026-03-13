import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { WsInboundMessage, IdentityLink } from '@/lib/types';

export function useIdentities(
  onMessage?: (handler: (msg: WsInboundMessage) => void) => () => void,
) {
  const [identities, setIdentities] = useState<IdentityLink[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchIdentities = useCallback(async () => {
    try {
      const res = await apiFetch('/api/identities');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setIdentities(data);
        else if (data.identities && Array.isArray(data.identities)) setIdentities(data.identities);
      }
    } catch {
      // Silent — sidebar is non-critical
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchIdentities();
    const interval = setInterval(fetchIdentities, 30000);
    return () => clearInterval(interval);
  }, [fetchIdentities]);

  // Re-fetch on identity WS events
  useEffect(() => {
    if (!onMessage) return;
    return onMessage((msg) => {
      if (msg.type === 'identity:linked' || msg.type === 'identity:unlinked') {
        fetchIdentities();
      }
    });
  }, [onMessage, fetchIdentities]);

  const linkIdentity = useCallback(async (opts: { senderId: string; channelType: string; canonicalId?: string; displayName?: string }) => {
    try {
      const res = await apiFetch('/api/identities/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opts),
      });
      if (res.ok) await fetchIdentities();
      return res.ok;
    } catch {
      return false;
    }
  }, [fetchIdentities]);

  const unlinkSender = useCallback(async (canonicalId: string, senderId: string) => {
    try {
      const res = await apiFetch(`/api/identities/${encodeURIComponent(canonicalId)}/senders/${encodeURIComponent(senderId)}`, {
        method: 'DELETE',
      });
      if (res.ok) await fetchIdentities();
      return res.ok;
    } catch {
      return false;
    }
  }, [fetchIdentities]);

  return { identities, loading, linkIdentity, unlinkSender, refresh: fetchIdentities };
}
