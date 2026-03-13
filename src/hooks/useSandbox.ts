import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { WsInboundMessage, SandboxInfo } from '@/lib/types';

export function useSandbox(
  onMessage?: (handler: (msg: WsInboundMessage) => void) => () => void,
) {
  const [sandboxes, setSandboxes] = useState<SandboxInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSandboxes = useCallback(async () => {
    try {
      const res = await apiFetch('/api/sandboxes');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setSandboxes(data);
      }
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSandboxes();
    const interval = setInterval(fetchSandboxes, 15000);
    return () => clearInterval(interval);
  }, [fetchSandboxes]);

  useEffect(() => {
    if (!onMessage) return;
    return onMessage((msg) => {
      if (msg.type === 'sandbox:created' || msg.type === 'sandbox:destroyed') {
        fetchSandboxes();
      }
    });
  }, [onMessage, fetchSandboxes]);

  const prune = useCallback(async () => {
    try {
      await apiFetch('/api/sandboxes/prune', { method: 'POST' });
      await fetchSandboxes();
    } catch {
      // Silent
    }
  }, [fetchSandboxes]);

  return { sandboxes, loading, refresh: fetchSandboxes, prune };
}
