import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { WsInboundMessage, PresenceEntry } from '@/lib/types';

export function usePresence(
  onMessage?: (handler: (msg: WsInboundMessage) => void) => () => void,
) {
  const [entries, setEntries] = useState<PresenceEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPresence = useCallback(async () => {
    try {
      const res = await apiFetch('/api/presence');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setEntries(data);
      }
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPresence();
    const interval = setInterval(fetchPresence, 10000);
    return () => clearInterval(interval);
  }, [fetchPresence]);

  // Real-time updates via WebSocket
  useEffect(() => {
    if (!onMessage) return;
    return onMessage((msg) => {
      if (msg.type === 'presence:snapshot') {
        setEntries(msg.entries);
      } else if (msg.type === 'presence:delta') {
        setEntries(msg.entries);
      }
    });
  }, [onMessage]);

  const counts = {
    online: entries.filter((e) => e.status === 'online').length,
    idle: entries.filter((e) => e.status === 'idle').length,
    away: entries.filter((e) => e.status === 'away').length,
    total: entries.length,
  };

  return { entries, counts, loading, refresh: fetchPresence };
}
