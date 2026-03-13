import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Wrench,
  Shield,
  Zap,
  Users,
  Terminal,
  AlertTriangle,
  Settings,
} from 'lucide-react';
import type { SkillFullInfo } from '@/lib/types';

interface SkillPanelProps {
  skillId: string;
  getSkill: (id: string) => Promise<SkillFullInfo | null>;
  onSelectAgent: (agentId: string) => void;
  onOpenSettings?: (skillId: string) => void;
  onBack: () => void;
}

const PERMISSION_LABELS: Record<string, { label: string; color: string }> = {
  filesystem: { label: 'Filesystem', color: 'text-blue-400 border-blue-500/30 bg-blue-500/10' },
  shell: { label: 'Shell', color: 'text-orange-400 border-orange-500/30 bg-orange-500/10' },
  network: { label: 'Network', color: 'text-green-400 border-green-500/30 bg-green-500/10' },
  browser: { label: 'Browser', color: 'text-purple-400 border-purple-500/30 bg-purple-500/10' },
};

export function SkillPanel({ skillId, getSkill, onSelectAgent, onOpenSettings, onBack }: SkillPanelProps) {
  const [skill, setSkill] = useState<SkillFullInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getSkill(skillId).then((data) => {
      setSkill(data);
      setLoading(false);
    });
  }, [skillId, getSkill]);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <div className="h-4 w-4 animate-spin border-2 border-accent border-t-transparent rounded-full" />
          Loading skill...
        </div>
      </div>
    );
  }

  if (!skill) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="font-mono text-xs text-muted-foreground">Skill not found</div>
      </div>
    );
  }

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
              <Wrench className="h-5 w-5 text-accent" />
            </div>
            <div>
              <h2 className="font-mono text-sm font-bold text-foreground">{skill.name}</h2>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-muted-foreground">{skill.id}</span>
                <span className="font-mono text-[10px] text-muted-foreground">v{skill.version}</span>
              </div>
            </div>
          </div>
          {onOpenSettings && (
            <button
              onClick={() => onOpenSettings(skillId)}
              className="flex items-center gap-1.5 border border-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground"
            >
              <Settings className="h-3 w-3" />
              Edit
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 px-6 py-4 space-y-6">
        {/* Description */}
        <div className="border border-border bg-card p-4">
          <p className="font-mono text-xs leading-relaxed text-foreground/80">
            {skill.description}
          </p>
        </div>

        {/* Required Permissions */}
        {skill.permissions.length > 0 && (
          <div className="border border-border bg-card p-4">
            <div className="mb-2 flex items-center gap-2">
              <Shield className="h-3.5 w-3.5 text-accent" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Required Permissions
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {skill.permissions.map((perm) => {
                const info = PERMISSION_LABELS[perm] || { label: perm, color: 'text-muted-foreground border-border bg-secondary/50' };
                return (
                  <span
                    key={perm}
                    className={`border px-2 py-0.5 font-mono text-[10px] ${info.color}`}
                  >
                    {info.label}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Tools */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5 text-accent" />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Tools ({skill.tools.length})
            </span>
          </div>
          <div className="space-y-2">
            {skill.tools.map((tool) => (
              <div
                key={tool.name}
                className="border border-border bg-background p-3"
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold text-foreground">{tool.name}</span>
                  {tool.confirmBefore && (
                    <span className="flex items-center gap-1 border border-yellow-500/30 bg-yellow-500/10 px-1.5 py-0 font-mono text-[9px] text-yellow-400">
                      <AlertTriangle className="h-2.5 w-2.5" />
                      confirm
                    </span>
                  )}
                </div>
                <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">
                  {tool.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Triggers */}
        {skill.triggers.length > 0 && (
          <div className="border border-border bg-card p-4">
            <div className="mb-2 flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 text-accent" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Triggers
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {skill.triggers.map((trigger) => (
                <span
                  key={trigger}
                  className="border border-border bg-secondary/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                >
                  {trigger}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Agents using this skill */}
        {skill.agents.length > 0 && (
          <div className="border border-border bg-card p-4">
            <div className="mb-2 flex items-center gap-2">
              <Users className="h-3.5 w-3.5 text-accent" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Used by ({skill.agents.length} agents)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {skill.agents.map((agent) => (
                <button
                  key={agent.id}
                  onClick={() => onSelectAgent(agent.id)}
                  className="border border-border bg-secondary/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground hover:bg-accent/10 hover:border-accent/30 hover:text-foreground transition-colors"
                >
                  {agent.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* System Prompt */}
        {skill.systemPrompt && (
          <div className="border border-border bg-card p-4">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              System Prompt
            </div>
            <div className="max-h-48 overflow-y-auto font-mono text-xs leading-relaxed text-foreground/80 whitespace-pre-wrap">
              {skill.systemPrompt}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
