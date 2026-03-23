import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { WsInboundMessage, SandboxInfo } from '@/lib/types';

export interface ConsoleEntry {
  stream: 'stdout' | 'stderr';
  data: string;
  timestamp: number;
}

export function useSandbox(
  onMessage?: (handler: (msg: WsInboundMessage) => void) => () => void,
) {
  const [sandboxes, setSandboxes] = useState<SandboxInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSandboxId, setActiveSandboxId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [consoleOutput, setConsoleOutput] = useState<ConsoleEntry[]>([]);
  const [files, setFiles] = useState<string[]>([]);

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
      switch (msg.type) {
        case 'sandbox:created':
        case 'sandbox:destroyed':
          fetchSandboxes();
          break;

        case 'sandbox:updated': {
          fetchSandboxes();
          if (msg.sandboxId === activeSandboxId) {
            if (msg.files) setFiles(msg.files);
            if (msg.previewUrl) setPreviewUrl(msg.previewUrl);
          }
          // Auto-activate first sandbox with a preview
          if (msg.previewUrl && !activeSandboxId) {
            setActiveSandboxId(msg.sandboxId);
            setPreviewUrl(msg.previewUrl);
            if (msg.files) setFiles(msg.files);
          }
          break;
        }

        case 'sandbox:preview': {
          if (!activeSandboxId || msg.sandboxId === activeSandboxId) {
            setActiveSandboxId(msg.sandboxId);
            setPreviewUrl(msg.previewUrl);
          }
          break;
        }

        case 'sandbox:output': {
          if (msg.sandboxId === activeSandboxId || !activeSandboxId) {
            setConsoleOutput((prev) => {
              const next = [...prev, { stream: msg.stream, data: msg.data, timestamp: Date.now() }];
              return next.length > 1000 ? next.slice(next.length - 1000) : next;
            });
          }
          break;
        }
      }
    });
  }, [onMessage, fetchSandboxes, activeSandboxId]);

  const clearConsole = useCallback(() => {
    setConsoleOutput([]);
  }, []);

  const prune = useCallback(async () => {
    try {
      await apiFetch('/api/sandboxes/prune', { method: 'POST' });
      await fetchSandboxes();
    } catch {
      // Silent
    }
  }, [fetchSandboxes]);

  const closeSandbox = useCallback(() => {
    setActiveSandboxId(null);
    setPreviewUrl(null);
    setFiles([]);
    setConsoleOutput([]);
  }, []);

  return {
    sandboxes,
    loading,
    activeSandboxId,
    previewUrl,
    consoleOutput,
    files,
    setActiveSandboxId,
    clearConsole,
    closeSandbox,
    refresh: fetchSandboxes,
    prune,
  };
}
