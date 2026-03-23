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
  Box,
  FileEdit,
  Play,
  Eye,
  FolderOpen,
  FileText,
  Square,
  Trash2,
  PackagePlus,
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

// Sandbox tool display configuration
const SANDBOX_TOOL_META: Record<string, { icon: typeof Box; label: (args?: Record<string, unknown>) => string }> = {
  sandbox_create: { icon: Box, label: (a) => `Created sandbox${a?.label ? ` "${a.label}"` : ''}${a?.template ? ` (${a.template})` : ''}` },
  sandbox_write: { icon: FileEdit, label: (a) => `Wrote ${a?.path ?? 'file'}` },
  sandbox_edit: { icon: FileEdit, label: (a) => `Edited ${a?.path ?? 'file'}` },
  sandbox_run: { icon: Play, label: (a) => `${a?.command ?? 'command'}` },
  sandbox_preview: { icon: Eye, label: () => 'Started preview' },
  sandbox_files: { icon: FolderOpen, label: () => 'Listed files' },
  sandbox_read: { icon: FileText, label: (a) => `Read ${a?.path ?? 'file'}` },
  sandbox_stop: { icon: Square, label: () => 'Stopped preview' },
  sandbox_destroy: { icon: Trash2, label: () => 'Destroyed sandbox' },
  sandbox_promote: { icon: PackagePlus, label: (a) => `Promoted to skill "${a?.skillName ?? ''}"` },
};

export const ToolEvent = memo(function ToolEvent({ toolName, status, duration, error, args, result }: ToolEventProps) {
  const [isExpanded, setIsExpanded] = useState(status === 'error' || status === 'running');

  const isSandboxTool = toolName.startsWith('sandbox_');
  const sandboxMeta = SANDBOX_TOOL_META[toolName];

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
        {isSandboxTool && sandboxMeta ? (
          <sandboxMeta.icon className="h-3 w-3 text-accent/70" />
        ) : (
          <Wrench className="h-3 w-3 text-muted-foreground" />
        )}
        <span className="font-mono text-[11px] text-foreground/80">
          {isSandboxTool && sandboxMeta ? sandboxMeta.label(args) : toolName}
        </span>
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
              {/* Special rendering for sandbox_run: mini console */}
              {toolName === 'sandbox_run' && typeof result === 'object' && result !== null ? (
                <div className="bg-black/50 border border-border/30 px-2 py-1.5 max-h-40 overflow-y-auto">
                  {(result as Record<string, unknown>).stdout && (
                    <pre className="whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-green-400">
                      {truncate((result as Record<string, unknown>).stdout, 500)}
                    </pre>
                  )}
                  {(result as Record<string, unknown>).stderr && (
                    <pre className="whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-red-400">
                      {truncate((result as Record<string, unknown>).stderr, 500)}
                    </pre>
                  )}
                  <div className="font-mono text-[9px] text-muted-foreground mt-1">
                    exit {(result as Record<string, unknown>).exitCode} · {(result as Record<string, unknown>).durationMs}ms
                  </div>
                </div>
              ) : toolName === 'sandbox_preview' && typeof result === 'object' && result !== null && (result as Record<string, unknown>).url ? (
                <div className="bg-background/50 border border-border/30 px-2 py-1.5">
                  <a
                    href={String((result as Record<string, unknown>).url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[11px] text-accent hover:underline flex items-center gap-1"
                  >
                    <Eye className="h-3 w-3" />
                    Open Preview
                  </a>
                </div>
              ) : (
                <pre className="bg-background/50 border border-border/30 px-2 py-1.5 whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-foreground/70 max-h-40 overflow-y-auto">
                  {truncate(result, 500)}
                </pre>
              )}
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
