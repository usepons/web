import { useState, useEffect, useCallback, useMemo } from 'react';
import { apiFetch } from '@/lib/api';
import type { SlashCommandDefinition } from '@/lib/types';

const BUILTIN_COMMANDS: SlashCommandDefinition[] = [
  {
    name: 'new',
    description: 'Start a new session',
    args: [{ name: 'agentId', description: 'Target agent (optional)', required: false, autocompleteSource: 'agents' }],
    source: 'builtin',
    category: 'session',
  },
  {
    name: 'agent',
    description: 'Switch to another agent',
    args: [{ name: 'agentId', description: 'Agent to switch to', required: true, autocompleteSource: 'agents' }],
    source: 'builtin',
    category: 'session',
  },
  {
    name: 'clear',
    description: 'Clear chat display',
    source: 'builtin',
    category: 'session',
  },
  {
    name: 'help',
    description: 'Show available commands',
    source: 'builtin',
    category: 'system',
  },
  {
    name: 'status',
    description: 'Show gateway status',
    source: 'builtin',
    category: 'system',
  },
  {
    name: 'workflow',
    description: 'Start a workflow',
    args: [{ name: 'id', description: 'Workflow ID', required: true, autocompleteSource: 'workflows' }],
    source: 'builtin',
    category: 'navigation',
  },
  {
    name: 'debug',
    description: 'Toggle debug panel',
    source: 'builtin',
    category: 'system',
  },
];

export interface UseCommandsReturn {
  commands: SlashCommandDefinition[];
  loading: boolean;
  refresh: () => void;
}

export function useCommands(): UseCommandsReturn {
  const [moduleCommands, setModuleCommands] = useState<SlashCommandDefinition[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchModuleCommands = useCallback(async () => {
    try {
      const res = await apiFetch('/api/commands');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.commands)) {
          setModuleCommands(
            data.commands.map((c: SlashCommandDefinition) => ({
              ...c,
              source: 'module' as const,
            })),
          );
        }
      }
    } catch {
      // Silent — module commands not available
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchModuleCommands();
  }, [fetchModuleCommands]);

  const commands = useMemo(
    () => [...BUILTIN_COMMANDS, ...moduleCommands],
    [moduleCommands],
  );

  return { commands, loading, refresh: fetchModuleCommands };
}
