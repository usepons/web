import { useState } from 'react';
import { X, Users, Check } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { AgentInfo } from '@/lib/types';

interface CreateGroupModalProps {
  agents: AgentInfo[];
  onCreated: (sessionId: string, channelId: string) => void;
  onClose: () => void;
}

export function CreateGroupModal({ agents, onCreated, onClose }: CreateGroupModalProps) {
  const [selectedAgents, setSelectedAgents] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const toggleAgent = (agentId: string) => {
    setSelectedAgents((prev) => {
      const next = new Set(prev);
      if (next.has(agentId)) next.delete(agentId);
      else next.add(agentId);
      return next;
    });
  };

  const handleCreate = async () => {
    if (selectedAgents.size < 2) {
      setError('Select at least 2 agents');
      return;
    }

    setCreating(true);
    setError('');

    try {
      const res = await apiFetch('/api/sessions/group', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentIds: [...selectedAgents] }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to create group');
        setCreating(false);
        return;
      }

      const data = await res.json();
      onCreated(data.id, data.channelId);
    } catch {
      setError('Failed to create group');
      setCreating(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="border-b border-border px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-accent" />
            <h2 className="font-mono text-sm font-bold text-foreground">New Group Chat</h2>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 font-mono text-[10px] text-muted-foreground">
          Select agents to participate in the group conversation
        </p>
      </div>

      {/* Agent list */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        <div className="space-y-2">
          {agents.map((agent) => {
            const isSelected = selectedAgents.has(agent.id);
            return (
              <button
                key={agent.id}
                onClick={() => toggleAgent(agent.id)}
                className={`flex w-full items-center gap-3 rounded border px-3 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'border-accent bg-accent/10'
                    : 'border-border hover:border-muted-foreground/50 hover:bg-secondary/30'
                }`}
              >
                <div
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                    isSelected
                      ? 'border-accent bg-accent text-background'
                      : 'border-muted-foreground/40'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3" />}
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-mono text-[11px] font-medium text-foreground truncate">
                    {agent.name}
                  </span>
                  <span className="font-mono text-[9px] text-muted-foreground truncate">
                    {agent.id} · {agent.skills?.length ?? 0} skills
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-border px-6 py-4">
        {error && (
          <p className="mb-2 font-mono text-[10px] text-red-400">{error}</p>
        )}
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] text-muted-foreground">
            {selectedAgents.size} selected
          </span>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="rounded border border-border px-3 py-1.5 font-mono text-[10px] text-muted-foreground transition-colors hover:text-foreground"
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={selectedAgents.size < 2 || creating}
              className="rounded bg-accent px-3 py-1.5 font-mono text-[10px] font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create Group'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
