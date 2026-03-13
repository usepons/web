import { useEffect, useState } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { AgentIconRenderer } from './AgentIconRenderer';
import type { ToastData, AgentInfo } from '@/lib/types';

interface ToastItemProps {
  toast: ToastData;
  agents?: AgentInfo[];
  onDismiss: (id: string) => void;
  onNavigate: (sessionId: string, channelId: string) => void;
}

function ToastItem({ toast, agents, onDismiss, onNavigate }: ToastItemProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Trigger slide-in animation
    requestAnimationFrame(() => setVisible(true));
  }, []);

  const agent = agents?.find((a) => a.id === toast.agentId);

  return (
    <div
      className={`flex items-start gap-3 border border-border bg-card px-4 py-3 shadow-lg shadow-black/20 transition-all duration-300 max-w-sm ${
        visible ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'
      }`}
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-border bg-background">
        <AgentIconRenderer agent={agent || {}} className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-0.5 font-mono text-[10px] uppercase tracking-wider text-accent">
          {toast.agentName} responded
        </div>
        <div className="font-mono text-xs text-muted-foreground line-clamp-2 leading-relaxed">
          {toast.preview}
        </div>
        <button
          onClick={() => onNavigate(toast.sessionId, toast.channelId)}
          className="mt-1.5 flex items-center gap-1 font-mono text-[10px] text-accent hover:text-foreground transition-colors"
        >
          <ExternalLink className="h-2.5 w-2.5" />
          View conversation
        </button>
      </div>

      <button
        onClick={() => onDismiss(toast.id)}
        className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

interface ToastContainerProps {
  toasts: ToastData[];
  agents?: AgentInfo[];
  onDismiss: (id: string) => void;
  onNavigate: (sessionId: string, channelId: string) => void;
}

export function ToastContainer({ toasts, agents, onDismiss, onNavigate }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-14 right-4 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <ToastItem
          key={toast.id}
          toast={toast}
          agents={agents}
          onDismiss={onDismiss}
          onNavigate={onNavigate}
        />
      ))}
    </div>
  );
}
