import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type {
  AgentInfo,
  AgentFullInfo,
  CreateAgentInput,
  UpdateAgentInput,
} from '@/lib/types';

export interface UseAgentsReturn {
  agents: AgentInfo[];
  loading: boolean;
  getAgent: (id: string) => Promise<AgentFullInfo | null>;
  createAgent: (input: CreateAgentInput) => Promise<AgentInfo | null>;
  updateAgent: (id: string, update: UpdateAgentInput) => Promise<AgentInfo | null>;
  updatePersona: (id: string, soul?: string, agent?: string) => Promise<boolean>;
  deleteAgent: (id: string) => Promise<boolean>;
  refresh: () => Promise<void>;
}

export function useAgents(): UseAgentsReturn {
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAgents = useCallback(async () => {
    try {
      const res = await apiFetch('/api/agents');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setAgents(data);
      }
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAgents();
  }, [fetchAgents]);

  const getAgent = useCallback(async (id: string): Promise<AgentFullInfo | null> => {
    try {
      const res = await apiFetch(`/api/agents/${id}`);
      if (res.ok) return await res.json();
    } catch {
      // Silent
    }
    return null;
  }, []);

  const createAgent = useCallback(
    async (input: CreateAgentInput): Promise<AgentInfo | null> => {
      try {
        const res = await apiFetch('/api/agents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (res.ok) {
          const created = await res.json();
          await fetchAgents();
          return created;
        }
      } catch {
        // Silent
      }
      return null;
    },
    [fetchAgents],
  );

  const updateAgent = useCallback(
    async (id: string, update: UpdateAgentInput): Promise<AgentInfo | null> => {
      try {
        const res = await apiFetch(`/api/agents/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(update),
        });
        if (res.ok) {
          const updated = await res.json();
          await fetchAgents();
          return updated;
        }
      } catch {
        // Silent
      }
      return null;
    },
    [fetchAgents],
  );

  const updatePersona = useCallback(
    async (id: string, soul?: string, agent?: string): Promise<boolean> => {
      try {
        const res = await apiFetch(`/api/agents/${id}/persona`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ soul, agent }),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    [],
  );

  const deleteAgent = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const res = await apiFetch(`/api/agents/${id}`, { method: 'DELETE' });
        if (res.ok) {
          await fetchAgents();
          return true;
        }
      } catch {
        // Silent
      }
      return false;
    },
    [fetchAgents],
  );

  return { agents, loading, getAgent, createAgent, updateAgent, updatePersona, deleteAgent, refresh: fetchAgents };
}
