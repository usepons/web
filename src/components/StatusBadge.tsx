import type { ConnectionStatus } from '@/lib/types';

interface StatusBadgeProps {
  status: ConnectionStatus;
  label?: string;
}

const STATUS_CONFIG: Record<ConnectionStatus, { color: string; text: string }> = {
  connected: { color: 'bg-green-500', text: 'ONLINE' },
  connecting: { color: 'bg-yellow-500', text: 'CONNECTING' },
  disconnected: { color: 'bg-red-500', text: 'OFFLINE' },
};

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];

  return (
    <div className="inline-flex items-center gap-2 border border-border bg-secondary/50 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
      <span className="relative flex h-2 w-2">
        {status === 'connected' && (
          <span
            className={`absolute inline-flex h-full w-full rounded-full ${config.color} opacity-75 animate-ping`}
          />
        )}
        {status === 'connecting' && (
          <span
            className={`absolute inline-flex h-full w-full rounded-full ${config.color} opacity-75 animate-pulse`}
          />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${config.color}`} />
      </span>
      <span>{label || config.text}</span>
    </div>
  );
}
