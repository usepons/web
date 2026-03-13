import { useState, useCallback } from 'react';
import { Cpu, ArrowRight, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import { GatewaySettings } from '@/components/GatewaySettings';
import { resolveApiUrl } from '@/lib/gateway';

interface AuthGateProps {
  onAuthenticated: () => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showGateway, setShowGateway] = useState(false);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = token.trim();
    if (!trimmed) return;

    setLoading(true);
    setError('');

    try {
      const res = await fetch(resolveApiUrl('/api/auth/verify') as string, {
        method: 'POST',
        headers: { Authorization: `Bearer ${trimmed}` },
      });
      if (!res.ok) {
        setError('Cannot reach server');
        setShowGateway(true);
        setLoading(false);
        return;
      }
      const data = await res.json() as { valid?: boolean };
      if (!data.valid) {
        setError('Invalid token');
        setLoading(false);
        return;
      }
      // Persist and store token globally for apiFetch and WS
      localStorage.setItem('pons_auth_token', trimmed);
      (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_TOKEN__ = trimmed;
      onAuthenticated();
    } catch {
      setError('Cannot reach server');
      setShowGateway(true);
      setLoading(false);
    }
  }, [token, onAuthenticated]);

  const handleGatewaySaved = useCallback(() => {
    setError('');
  }, []);

  return (
    <div className="flex h-full items-center justify-center bg-background">
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-sm flex-col gap-6 border border-border bg-card p-8"
      >
        <div className="flex items-center gap-3">
          <Cpu className="h-5 w-5 text-accent" />
          <span className="font-sans text-sm font-bold tracking-wider text-foreground">
            PO<span className="text-accent">NS</span>
          </span>
        </div>

        <div className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
          Authentication Required
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="auth-token"
            className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground"
          >
            Access Token
          </label>
          <input
            id="auth-token"
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Enter token..."
            autoFocus
            className="border border-border bg-input px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-accent focus:outline-none"
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 font-mono text-xs text-destructive-foreground">
            <AlertTriangle className="h-3 w-3" />
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !token.trim()}
          className="flex items-center justify-center gap-2 border border-accent bg-accent/10 px-4 py-2 font-mono text-xs uppercase tracking-wider text-accent transition-colors hover:bg-accent/20 disabled:opacity-40 disabled:pointer-events-none"
        >
          {loading ? 'Verifying...' : 'Connect'}
          {!loading && <ArrowRight className="h-3 w-3" />}
        </button>

        {/* Gateway settings — expandable, auto-opens on connection error */}
        <div className="border-t border-border pt-4">
          <button
            type="button"
            onClick={() => setShowGateway((v) => !v)}
            className="flex w-full items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
          >
            {showGateway ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
            Gateway Settings
          </button>

          {showGateway && (
            <div className="mt-3">
              <GatewaySettings onSaved={handleGatewaySaved} />
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
