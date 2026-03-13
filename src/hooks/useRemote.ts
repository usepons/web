import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { WsInboundMessage, RemoteStatus } from '@/lib/types';

export function useRemote(
  onMessage?: (handler: (msg: WsInboundMessage) => void) => () => void,
) {
  const [status, setStatus] = useState<RemoteStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await apiFetch('/api/remote');
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      }
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 15000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  useEffect(() => {
    if (!onMessage) return;
    return onMessage((msg) => {
      if (msg.type === 'remote:connected' || msg.type === 'remote:disconnected' || msg.type === 'remote:error') {
        fetchStatus();
      }
    });
  }, [onMessage, fetchStatus]);

  return { status, loading, refresh: fetchStatus };
}
