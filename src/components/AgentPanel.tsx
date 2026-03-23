import { useEffect, useState } from 'react';
import {
  Settings,
  MessageSquare,
  Shield,
  Cpu,
  Wrench,
  ChevronLeft,
} from 'lucide-react';
import { AgentIconRenderer } from './AgentIconRenderer';
import type { AgentFullInfo } from '@/lib/types';

interface AgentPanelProps {
  agentId: string;
  getAgent: (id: string) => Promise<AgentFullInfo | null>;
  onStartSession: (agentId: string) => void;
  onOpenSettings: (agentId: string) => void;
  onBack: () => void;
}

const DEFAULT_QUICK_MESSAGES = [
  'Tell me about yourself',
  'What can you help me with?',
  'Start a new task',
];

export function AgentPanel({
  agentId,
  getAgent,
  onStartSession,
  onOpenSettings,
  onBack,
}: AgentPanelProps) {
  const [agent, setAgent] = useState<AgentFullInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getAgent(agentId).then((data) => {
      setAgent(data);
      setLoading(false);
    });
  }, [agentId, getAgent]);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <div className="h-4 w-4 animate-spin border-2 border-accent border-t-transparent rounded-full" />
          Loading agent...
        </div>
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="font-mono text-xs text-muted-foreground">Agent not found</div>
      </div>
    );
  }

  const quickMessages = agent.quickMessages?.length ? agent.quickMessages : DEFAULT_QUICK_MESSAGES;
  const enabledPermissions = (agent.permissionConfig?.grants || []).filter((g) => g.granted);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="border-b border-border px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex h-10 w-10 items-center justify-center border border-border bg-card">
              <AgentIconRenderer agent={agent} className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-mono text-sm font-bold text-foreground">{agent.name}</h2>
              <div className="font-mono text-[10px] text-muted-foreground">{agent.id}</div>
            </div>
          </div>
          <button
            onClick={() => onOpenSettings(agentId)}
            className="flex items-center gap-1.5 border border-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground"
          >
            <Settings className="h-3 w-3" />
            Settings
          </button>
        </div>
      </div>

      <div className="flex-1 px-6 py-4 space-y-6">
        {/* Model Info */}
        <div className="border border-border bg-card p-4">
          <div className="mb-2 flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 text-accent" />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Model
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="font-mono text-[9px] text-muted-foreground">PROVIDER</div>
              <div className="font-mono text-xs text-foreground">{agent.model?.provider ?? agent.provider ?? '—'}</div>
            </div>
            <div>
              <div className="font-mono text-[9px] text-muted-foreground">MODEL</div>
              <div className="font-mono text-xs text-foreground">{agent.model?.model ?? (typeof agent.model === 'string' ? agent.model : '—')}</div>
            </div>
            <div>
              <div className="font-mono text-[9px] text-muted-foreground">MAX TOKENS</div>
              <div className="font-mono text-xs text-foreground">{agent.model?.maxTokens?.toLocaleString() ?? '—'}</div>
            </div>
            <div>
              <div className="font-mono text-[9px] text-muted-foreground">TEMPERATURE</div>
              <div className="font-mono text-xs text-foreground">{agent.model?.temperature ?? '—'}</div>
            </div>
          </div>
        </div>

        {/* Soul (Persona) */}
        {agent.soul && (
          <div className="border border-border bg-card p-4">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Soul
            </div>
            <div className="max-h-40 overflow-y-auto font-mono text-xs leading-relaxed text-foreground/80 whitespace-pre-wrap">
              {agent.soul}
            </div>
          </div>
        )}

        {/* Agent Instructions */}
        {agent.agent && (
          <div className="border border-border bg-card p-4">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Instructions
            </div>
            <div className="max-h-40 overflow-y-auto font-mono text-xs leading-relaxed text-foreground/80 whitespace-pre-wrap">
              {agent.agent}
            </div>
          </div>
        )}

        {/* Skills */}
        {(agent.skills?.length ?? 0) > 0 && (
          <div className="border border-border bg-card p-4">
            <div className="mb-2 flex items-center gap-2">
              <Wrench className="h-3.5 w-3.5 text-accent" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Skills
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(agent.skills ?? []).map((skill) => (
                <span
                  key={skill}
                  className="border border-border bg-secondary/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Permissions */}
        <div className="border border-border bg-card p-4">
          <div className="mb-2 flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 text-accent" />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Permissions
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {enabledPermissions.length > 0 ? (
              enabledPermissions.map((g) => (
                <span
                  key={g.scope}
                  className="border border-green-500/30 bg-green-500/10 px-2 py-0.5 font-mono text-[10px] text-green-400"
                >
                  {g.scope.replace('core:', '')}
                </span>
              ))
            ) : (
              <span className="font-mono text-[10px] text-muted-foreground">No permissions enabled</span>
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <MessageSquare className="h-3.5 w-3.5 text-accent" />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Quick Start
            </span>
          </div>
          <div className="space-y-1.5">
            {quickMessages.map((msg) => (
              <button
                key={msg}
                onClick={() => onStartSession(agentId)}
                className="w-full border border-border px-3 py-2 text-left font-mono text-xs text-foreground/80 transition-colors hover:bg-accent/10 hover:border-accent/30 hover:text-foreground"
              >
                {msg}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
