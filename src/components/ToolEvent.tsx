import { useState, memo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  CheckCircle2,
  XCircle,
  Wrench,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';

interface ToolEventProps {
  toolName: string;
  status: 'running' | 'success' | 'error';
  duration?: number;
  error?: string;
  args?: Record<string, unknown>;
  result?: unknown;
}

function truncate(value: unknown, maxLen = 300): string {
  const str = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  if (!str) return '';
  return str.length > maxLen ? str.slice(0, maxLen) + '...' : str;
}

export const ToolEvent = memo(function ToolEvent({ toolName, status, duration, error, args, result }: ToolEventProps) {
  const [isExpanded, setIsExpanded] = useState(status === 'error' || status === 'running');

  const statusIcon = {
    running: <Loader2 className="h-3 w-3 animate-spin text-accent" />,
    success: <CheckCircle2 className="h-3 w-3 text-green-400" />,
    error: <XCircle className="h-3 w-3 text-red-400" />,
  }[status];

  const statusColor = {
    running: 'border-accent/30 bg-accent/5',
    success: 'border-green-400/20 bg-green-400/5',
    error: 'border-red-400/20 bg-red-400/5',
  }[status];

  const statusLabel = {
    running: 'RUNNING',
    success: 'OK',
    error: 'FAILED',
  }[status];

  // Parse error category from TOOL FAILURE REPORT
  let errorCategory: string | null = null;
  if (error) {
    const match = error.match(/Error Type: (\w+)/);
    if (match) errorCategory = match[1] ?? null;
  }

  const hasDetails = Boolean(args && Object.keys(args).length > 0) || Boolean(result) || Boolean(error);

  return (
    <div className={`my-1 border ${statusColor}`}>
      <button
        onClick={() => hasDetails && setIsExpanded(!isExpanded)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left"
      >
        {hasDetails ? (
          isExpanded ? (
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3 w-3 text-muted-foreground" />
          )
        ) : (
          <span className="w-3" />
        )}
        <Wrench className="h-3 w-3 text-muted-foreground" />
        <span className="font-mono text-[11px] text-foreground/80">{toolName}</span>
        <ArrowRight className="h-2.5 w-2.5 text-muted-foreground/50" />
        <span className={`font-mono text-[9px] uppercase tracking-wider ${
          status === 'running' ? 'text-accent' : status === 'error' ? 'text-red-400' : 'text-green-400'
        }`}>
          {statusLabel}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {errorCategory && (
            <span className="font-mono text-[9px] uppercase tracking-wider text-red-400 border border-red-400/30 px-1.5 py-0.5">
              {errorCategory}
            </span>
          )}
          {duration !== undefined && (
            <span className="font-mono text-[10px] text-muted-foreground">{duration}ms</span>
          )}
          {statusIcon}
        </div>
      </button>

      {isExpanded && hasDetails && (
        <div className="border-t border-border/50 px-3 py-2 space-y-2">
          {/* Arguments */}
          {args && Object.keys(args).length > 0 && (
            <div>
              <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">
                Arguments
              </div>
              <div className="bg-background/50 border border-border/30 px-2 py-1.5">
                {Object.entries(args).map(([key, val]) => (
                  <div key={key} className="flex gap-2 font-mono text-[10px] leading-relaxed">
                    <span className="text-accent/70 shrink-0">{key}:</span>
                    <span className="text-foreground/70 break-all">{truncate(val, 200)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Result */}
          {result !== undefined && result !== null && !error && (
            <div>
              <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">
                Result
              </div>
              <pre className="bg-background/50 border border-border/30 px-2 py-1.5 whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-foreground/70 max-h-40 overflow-y-auto">
                {truncate(result, 500)}
              </pre>
            </div>
          )}

          {/* Error */}
          {error && (
            <div>
              <div className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-red-400 mb-1">
                <AlertTriangle className="h-2.5 w-2.5" />
                Error
              </div>
              <pre className="bg-red-950/20 border border-red-400/20 px-2 py-1.5 whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-red-300/80 max-h-40 overflow-y-auto">
                {error}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
