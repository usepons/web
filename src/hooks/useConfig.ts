import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { WsInboundMessage, ConfigSchema, ConfigUpdateResult } from '@/lib/types';

export function useConfig(
  onMessage?: (handler: (msg: WsInboundMessage) => void) => () => void,
) {
  const [config, setConfig] = useState<Record<string, unknown> | null>(null);
  const [schema, setSchema] = useState<ConfigSchema | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restartRequired, setRestartRequired] = useState<string[]>([]);

  const fetchConfig = useCallback(async () => {
    try {
      const [configRes, schemaRes] = await Promise.all([
        apiFetch('/api/config'),
        apiFetch('/api/config/schema'),
      ]);
      if (configRes.ok) {
        const data = await configRes.json();
        setConfig(data.config);
      }
      if (schemaRes.ok) {
        const data = await schemaRes.json();
        setSchema(data.schema);
      }
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  // Refetch when gateway config changes (new URL) or auth succeeds
  useEffect(() => {
    const refetch = () => { setLoading(true); fetchConfig(); };
    window.addEventListener('pons:gateway-config-changed', refetch);
    return () => window.removeEventListener('pons:gateway-config-changed', refetch);
  }, [fetchConfig]);

  // Listen for config:updated WS events
  useEffect(() => {
    if (!onMessage) return;
    return onMessage((msg) => {
      if (msg.type === 'config:updated') {
        if (msg.requiresRestart.length > 0) {
          setRestartRequired((prev) => [...new Set([...prev, ...msg.requiresRestart])]);
        }
        fetchConfig();
      }
    });
  }, [onMessage, fetchConfig]);

  const updateConfig = useCallback(async (patch: Record<string, unknown>): Promise<ConfigUpdateResult | null> => {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch('/api/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: 'Unknown error' }));
        setError(data.error || 'Failed to save');
        return null;
      }
      const result: ConfigUpdateResult = await res.json();
      if (result.requiresRestart.length > 0) {
        setRestartRequired((prev) => [...new Set([...prev, ...result.requiresRestart])]);
      }
      await fetchConfig();
      return result;
    } catch (err) {
      setError('Network error');
      return null;
    } finally {
      setSaving(false);
    }
  }, [fetchConfig]);

  const dismissRestart = useCallback(() => {
    setRestartRequired([]);
  }, []);

  return { config, schema, loading, saving, error, restartRequired, updateConfig, dismissRestart, refresh: fetchConfig };
}
