import { useEffect, useRef } from 'react';
import { Terminal, Plug, ArrowRight } from 'lucide-react';
import type { SlashCommandDefinition, AgentInfo, WorkflowDefinition } from '@/lib/types';

interface CommandPaletteProps {
  commands: SlashCommandDefinition[];
  filter: string;
  agents: AgentInfo[];
  workflows: WorkflowDefinition[];
  selectedIndex: number;
  /** If set, we're in argument-completion mode for this command */
  activeCommand: SlashCommandDefinition | null;
  argFilter: string;
  onSelect: (command: SlashCommandDefinition) => void;
  onSelectArg: (value: string) => void;
  onDismiss: () => void;
}

function getAutocompleteItems(
  command: SlashCommandDefinition,
  agents: AgentInfo[],
  workflows: WorkflowDefinition[],
): { id: string; label: string; description?: string }[] {
  const arg = command.args?.[0];
  if (!arg) return [];

  if (arg.autocompleteSource === 'agents') {
    return agents.map((a) => ({ id: a.id, label: a.id, description: a.name }));
  }
  if (arg.autocompleteSource === 'workflows') {
    return workflows.map((w) => ({ id: w.id, label: w.id, description: w.name }));
  }
  if (arg.choices) {
    return arg.choices.map((c) => ({ id: c, label: c }));
  }

  return [];
}

export function CommandPalette({
  commands,
  filter,
  agents,
  workflows,
  selectedIndex,
  activeCommand,
  argFilter,
  onSelect,
  onSelectArg,
  onDismiss,
}: CommandPaletteProps) {
  const listRef = useRef<HTMLDivElement>(null);

  // Scroll active item into view
  useEffect(() => {
    if (!listRef.current) return;
    const active = listRef.current.querySelector('[data-active="true"]');
    if (active) {
      active.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  // ─── Argument completion mode ──────────────────────────────
  if (activeCommand) {
    const items = getAutocompleteItems(activeCommand, agents, workflows);
    const filtered = argFilter
      ? items.filter(
          (item) =>
            item.id.toLowerCase().includes(argFilter.toLowerCase()) ||
            item.description?.toLowerCase().includes(argFilter.toLowerCase()),
        )
      : items;

    if (filtered.length === 0) return null;

    return (
      <div className="absolute bottom-full left-0 right-0 z-30 mb-1 max-h-60 overflow-y-auto border border-border bg-card shadow-lg">
        <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
          <ArrowRight className="h-3 w-3 text-accent" />
          <span className="font-mono text-[10px] text-muted-foreground">
            /{activeCommand.name} — {activeCommand.args?.[0]?.description || 'select value'}
          </span>
        </div>
        <div ref={listRef}>
          {filtered.map((item, i) => (
            <button
              key={item.id}
              data-active={i === selectedIndex}
              onClick={() => onSelectArg(item.id)}
              className={`flex w-full items-center gap-3 px-3 py-2 text-left font-mono text-xs transition-colors ${
                i === selectedIndex
                  ? 'bg-accent/10 text-accent'
                  : 'text-foreground hover:bg-muted/50'
              }`}
            >
              <span className="font-medium">{item.label}</span>
              {item.description && (
                <span className="text-muted-foreground">{item.description}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ─── Command selection mode ────────────────────────────────
  const filtered = filter
    ? commands.filter((c) => c.name.startsWith(filter.toLowerCase()))
    : commands;

  if (filtered.length === 0) return null;

  return (
    <div className="absolute bottom-full left-0 right-0 z-30 mb-1 max-h-60 overflow-y-auto border border-border bg-card shadow-lg">
      <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
        <Terminal className="h-3 w-3 text-accent" />
        <span className="font-mono text-[10px] text-muted-foreground">COMMANDS</span>
      </div>
      <div ref={listRef}>
        {filtered.map((cmd, i) => (
          <button
            key={cmd.name}
            data-active={i === selectedIndex}
            onClick={() => onSelect(cmd)}
            className={`flex w-full items-center gap-3 px-3 py-2 text-left font-mono text-xs transition-colors ${
              i === selectedIndex
                ? 'bg-accent/10 text-accent'
                : 'text-foreground hover:bg-muted/50'
            }`}
          >
            <span className="w-24 font-medium">/{cmd.name}</span>
            <span className="flex-1 text-muted-foreground">{cmd.description}</span>
            {cmd.source === 'module' && (
              <Plug className="h-3 w-3 text-muted-foreground/50" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
