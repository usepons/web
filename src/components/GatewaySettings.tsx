import { useState, useCallback, useEffect } from 'react';
import { Server, Wifi, CheckCircle, XCircle, Loader2, Trash2 } from 'lucide-react';
import { getGatewayConfig, setGatewayConfig, clearGatewayConfig, deriveWsUrl } from '@/lib/gateway';

interface GatewaySettingsProps {
  onSaved?: () => void;
}

export function GatewaySettings({ onSaved }: GatewaySettingsProps) {
  const current = getGatewayConfig();
  const [apiUrl, setApiUrl] = useState(current.apiUrl);
  const [wsUrl, setWsUrl] = useState(current.wsUrl);
  const [wsManuallyEdited, setWsManuallyEdited] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'ok' | 'fail'>('idle');

  // Auto-derive WS URL from API URL unless user manually edited it
  useEffect(() => {
    if (!wsManuallyEdited && apiUrl) {
      setWsUrl(deriveWsUrl(apiUrl));
    }
    if (!apiUrl && !wsManuallyEdited) {
      setWsUrl('');
    }
  }, [apiUrl, wsManuallyEdited]);

  const handleTest = useCallback(async () => {
    const trimmed = apiUrl.trim().replace(/\/+$/, '');
    if (!trimmed) return;
    setTestStatus('testing');
    try {
      const res = await fetch(`${trimmed}/api/health`, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const data = await res.json() as { status?: string };
        setTestStatus(data.status === 'ok' ? 'ok' : 'fail');
      } else {
        setTestStatus('fail');
      }
    } catch {
      setTestStatus('fail');
    }
  }, [apiUrl]);

  const handleSave = useCallback(() => {
    setGatewayConfig(apiUrl, wsUrl);
    onSaved?.();
  }, [apiUrl, wsUrl, onSaved]);

  const handleClear = useCallback(() => {
    clearGatewayConfig();
    setApiUrl('');
    setWsUrl('');
    setWsManuallyEdited(false);
    setTestStatus('idle');
    onSaved?.();
  }, [onSaved]);

  const isConfigured = current.apiUrl || current.wsUrl;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Server className="h-3 w-3 text-muted-foreground" />
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          Gateway Connection
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <label
          htmlFor="gw-api-url"
          className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground"
        >
          API URL
        </label>
        <input
          id="gw-api-url"
          type="text"
          value={apiUrl}
          onChange={(e) => setApiUrl(e.target.value)}
          placeholder="http://localhost:18790"
          className="border border-border bg-input px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-accent focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-2">
        <label
          htmlFor="gw-ws-url"
          className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground"
        >
          WebSocket URL
        </label>
        <input
          id="gw-ws-url"
          type="text"
          value={wsUrl}
          onChange={(e) => {
            setWsUrl(e.target.value);
            setWsManuallyEdited(true);
          }}
          placeholder="ws://localhost:18791/ws"
          className="border border-border bg-input px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-accent focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleTest}
          disabled={!apiUrl.trim() || testStatus === 'testing'}
          className="flex items-center gap-1.5 border border-border bg-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:pointer-events-none"
        >
          {testStatus === 'testing' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Wifi className="h-3 w-3" />
          )}
          Test
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={!apiUrl.trim()}
          className="flex items-center gap-1.5 border border-accent bg-accent/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-accent transition-colors hover:bg-accent/20 disabled:opacity-40 disabled:pointer-events-none"
        >
          Save
        </button>

        {isConfigured && (
          <button
            type="button"
            onClick={handleClear}
            className="flex items-center gap-1.5 border border-border bg-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-destructive-foreground hover:text-destructive-foreground"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        )}

        {testStatus === 'ok' && (
          <span className="flex items-center gap-1 font-mono text-[10px] text-green-500">
            <CheckCircle className="h-3 w-3" />
            Connected
          </span>
        )}
        {testStatus === 'fail' && (
          <span className="flex items-center gap-1 font-mono text-[10px] text-destructive-foreground">
            <XCircle className="h-3 w-3" />
            Failed
          </span>
        )}
      </div>
    </div>
  );
}
