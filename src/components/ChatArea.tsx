import { useEffect, useRef, memo } from 'react';
import {
  Bot,
  User,
  Info as InfoIcon,
  Wrench,
  Shield,
  Cpu,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { InteractionRequest } from './InteractionRequest';
import { AssistantMessage } from './AssistantMessage';
import { MarkdownContent } from './MarkdownContent';
import { resolveAgentStyle, hexToRgba } from '@/lib/agent-style';
import { AgentIconRenderer } from './AgentIconRenderer';
import type { ChatMessage, AgentFullInfo, AgentInfo } from '@/lib/types';

const DEFAULT_QUICK_MESSAGES = [
  'Build a landing page',
  'Write a blog post about AI',
  'Audit my SEO',
  'Create a project plan',
];

interface ChatAreaProps {
  messages: ChatMessage[];
  agentName?: string;
  operatorName?: string;
  selectedAgent?: AgentFullInfo | null;
  agents?: AgentInfo[];
  isGroupSession?: boolean;
  agentNames?: Record<string, string>;
  onQuickMessage?: (msg: string) => void;
  onSelectAgent?: (agentId: string) => void;
  onOpenAgentInfo?: (agentId: string) => void;
  onInteractionResolve?: (id: string, decision: 'approved' | 'denied' | 'answered' | 'skipped', selectedOptions?: string[], freeText?: string) => void;
}

export function ChatArea({ messages, agentName, operatorName, selectedAgent, agents, isGroupSession, agentNames, onQuickMessage, onSelectAgent, onOpenAgentInfo, onInteractionResolve }: ChatAreaProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const userIsNearBottom = useRef(true);

  // Track whether the user has scrolled away from the bottom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleScroll = () => {
      const threshold = 150; // px from bottom
      userIsNearBottom.current =
        el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
    };
    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, []);

  // Auto-scroll to bottom only when user is already near bottom
  useEffect(() => {
    if (userIsNearBottom.current && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  if (messages.length === 0) {
    // Agent-specific splash when an agent is selected
    if (selectedAgent) {
      const quickMessages = selectedAgent.quickMessages?.length ? selectedAgent.quickMessages : DEFAULT_QUICK_MESSAGES;
      const enabledPerms = (selectedAgent.permissionConfig?.grants || []).filter((g) => g.granted);

      return (
        <div className="relative flex flex-1 items-center justify-center overflow-hidden">
          {/* Grid background */}
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,90,31,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,90,31,0.03)_1px,transparent_1px)] bg-[size:60px_60px]" />
            <div className="absolute left-1/2 top-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/5 blur-[120px]" />
          </div>

          <div className="relative z-10 w-full max-w-lg px-6">
            {/* Agent icon + name */}
            <div className="text-center mb-5">
              <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center border border-border bg-card">
                <AgentIconRenderer agent={selectedAgent} className="h-8 w-8" />
              </div>
              <div className="flex items-center justify-center gap-2">
                <h2 className="font-sans text-xl font-bold text-foreground">
                  {selectedAgent.name}
                </h2>
                {onOpenAgentInfo && (
                  <button
                    onClick={() => onOpenAgentInfo(selectedAgent.id)}
                    className="text-muted-foreground hover:text-accent transition-colors"
                    title="Agent details"
                  >
                    <InfoIcon className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{selectedAgent.id}</div>
            </div>

            {/* Persona description */}
            {selectedAgent.agent && (
              <div className="mb-5 max-h-28 overflow-y-auto text-center">
                <p className="font-mono text-xs leading-relaxed text-muted-foreground">
                  {selectedAgent.agent.split('\n').filter(l => l.trim() && !l.startsWith('#')).slice(0, 3).join(' ')}
                </p>
              </div>
            )}

            {/* Mini info row */}
            <div className="mb-5 flex items-center justify-center gap-4">
              <div className="flex items-center gap-1.5">
                <Cpu className="h-3 w-3 text-muted-foreground" />
                <span className="font-mono text-[10px] text-muted-foreground">{selectedAgent.model?.model ?? (typeof selectedAgent.model === 'string' ? selectedAgent.model : '—')}</span>
              </div>
              {(selectedAgent.skills?.length ?? 0) > 0 && (
                <div className="flex items-center gap-1.5">
                  <Wrench className="h-3 w-3 text-muted-foreground" />
                  <span className="font-mono text-[10px] text-muted-foreground">{selectedAgent.skills.length} skills</span>
                </div>
              )}
              {enabledPerms.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <Shield className="h-3 w-3 text-muted-foreground" />
                  <span className="font-mono text-[10px] text-muted-foreground">{enabledPerms.length} perms</span>
                </div>
              )}
            </div>

            {/* Quick start buttons */}
            <div className="space-y-1.5">
              {quickMessages.map((msg) => (
                <button
                  key={msg}
                  onClick={() => onQuickMessage?.(msg)}
                  className="w-full border border-border bg-card/50 px-4 py-2.5 text-left font-mono text-xs text-foreground/80 transition-colors hover:bg-accent/10 hover:border-accent/30 hover:text-foreground"
                >
                  {msg}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // Default splash — agent selection grid
    const agentList = agents || [];
    return (
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        {/* Grid background */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[linear-gradient(rgba(255,90,31,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,90,31,0.03)_1px,transparent_1px)] bg-[size:60px_60px]" />
          <div className="absolute left-1/2 top-1/2 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/5 blur-[120px]" />
        </div>

        <div className="relative z-10 w-full max-w-2xl px-6">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center border border-border bg-card">
              <Bot className="h-7 w-7 text-accent" />
            </div>
            <h2 className="mb-1 font-sans text-xl font-bold text-foreground">
              <span className="text-accent">PONS</span>
            </h2>
            <p className="font-mono text-xs text-muted-foreground">
              Select an agent to start a new session
            </p>
          </div>

          {/* Agent grid */}
          {agentList.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {agentList.map((agent) => {
                const { color: agentColor } = resolveAgentStyle(agent);
                return (
                  <button
                    key={agent.id}
                    onClick={() => onSelectAgent?.(agent.id)}
                    className="group relative flex flex-col items-center gap-2.5 border px-4 py-5 text-center transition-all duration-200 hover:scale-[1.02] hover:shadow-lg hover:shadow-black/20 hover:border-accent/40 hover:bg-accent/10"
                    style={{ backgroundColor: hexToRgba(agentColor, 0.1), borderColor: hexToRgba(agentColor, 0.2) }}
                  >
                    <div className="flex h-10 w-10 items-center justify-center border border-border/50 bg-background/50 transition-colors group-hover:border-accent/30">
                      <AgentIconRenderer agent={agent} className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-sans text-xs font-semibold text-foreground/90 group-hover:text-foreground transition-colors">
                        {agent.name}
                      </div>
                      <div className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                        {agent.skills?.length ?? 0} skill{(agent.skills?.length ?? 0) !== 1 ? 's' : ''}
                      </div>
                    </div>
                    {/* Hover glow */}
                    <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none bg-gradient-to-t from-accent/5 to-transparent" />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-center font-mono text-xs text-muted-foreground">
              No agents available
            </div>
          )}

          {/* Quick start hint */}
          <div className="mt-6 text-center">
            <p className="font-mono text-[10px] text-muted-foreground/60">
              or type a message below to start with the default agent
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex-1 overflow-y-auto px-4 py-4">
      <div className="mx-auto max-w-3xl space-y-3">
        {messages.map((msg) => (
          <MessageRow
            key={msg.id}
            message={msg}
            agentName={isGroupSession && msg.agentId && agentNames ? agentNames[msg.agentId] || msg.agentId : agentName}
            operatorName={operatorName}
            isGroupSession={isGroupSession}
            agents={agents}
            onInteractionResolve={onInteractionResolve}
          />
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

// ─── Memoized message row ──────────────────────────────────────
// Each row only re-renders when its own message object changes.
// This prevents the entire list from re-rendering on every streaming delta.
const MessageRow = memo(function MessageRow({
  message: msg,
  agentName,
  operatorName,
  isGroupSession,
  agents,
  onInteractionResolve,
}: {
  message: ChatMessage;
  agentName?: string;
  operatorName?: string;
  isGroupSession?: boolean;
  agents?: AgentInfo[];
  onInteractionResolve?: (id: string, decision: 'approved' | 'denied' | 'answered' | 'skipped', selectedOptions?: string[], freeText?: string) => void;
}) {
  // Interaction requests (approvals) — rendered inline as standalone
  if (msg.interaction) {
    return (
      <InteractionRequest
        interaction={msg.interaction}
        onResolve={onInteractionResolve || noopResolve}
      />
    );
  }

  // System messages
  if (msg.role === 'system') {
    return (
      <div className="flex gap-2 py-1 text-muted-foreground">
        <InfoIcon className="mt-0.5 h-3 w-3 shrink-0" />
        <div className="min-w-0 font-mono text-[11px]">
          <MarkdownContent content={msg.content} />
        </div>
      </div>
    );
  }

  // User messages
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] border-l-2 border-accent bg-accent/5 px-4 py-3">
          <div className="mb-1 flex items-center justify-end gap-2">
            <span className="font-mono text-[9px] uppercase tracking-wider text-accent">
              {operatorName || 'Operator'}
            </span>
            <User className="h-3 w-3 text-accent" />
          </div>
          {msg.content && (
            <div className="font-mono text-sm leading-relaxed text-foreground whitespace-pre-wrap">
              <MarkdownContent content={msg.content} agents={agents} />
            </div>
          )}
          {msg.attachments && msg.attachments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {msg.attachments.map((att) => (
                <div key={att.id} className="flex items-center gap-1.5 border border-accent/20 bg-accent/5 px-2 py-1.5">
                  {att.previewUrl ? (
                    <img src={att.previewUrl} alt={att.filename} className="h-10 w-10 object-cover" />
                  ) : att.type === 'image' ? (
                    <ImageIcon className="h-4 w-4 text-accent/60" />
                  ) : (
                    <FileText className="h-4 w-4 text-accent/60" />
                  )}
                  <div className="flex flex-col">
                    <span className="max-w-[140px] truncate font-mono text-[10px] text-foreground/80">
                      {att.filename}
                    </span>
                    {att.size != null && (
                      <span className="font-mono text-[9px] text-muted-foreground">
                        {att.size < 1024
                          ? `${att.size}B`
                          : att.size < 1024 * 1024
                            ? `${Math.round(att.size / 1024)}KB`
                            : `${(att.size / (1024 * 1024)).toFixed(1)}MB`}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-1 text-right font-mono text-[9px] text-muted-foreground">
            {msg.timestamp.toLocaleTimeString()}
          </div>
        </div>
      </div>
    );
  }

  // Assistant messages (with segment-based rendering)
  return (
    <AssistantMessage
      message={msg}
      agentName={agentName}
      agentId={msg.agentId}
      isGroupSession={isGroupSession}
      agents={agents}
      onInteractionResolve={onInteractionResolve}
    />
  );
});

// Stable reference for fallback onResolve to avoid breaking memo
const noopResolve = () => {};
