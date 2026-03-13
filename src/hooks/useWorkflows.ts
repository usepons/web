import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { WorkflowDefinition, WorkflowRun, WsInboundMessage, CreateWorkflowInput, UpdateWorkflowInput } from '@/lib/types';

interface UseWorkflowsReturn {
  definitions: WorkflowDefinition[];
  runs: WorkflowRun[];
  startWorkflow: (workflowId: string, inputs: Record<string, unknown>) => Promise<WorkflowRun | null>;
  cancelRun: (runId: string) => Promise<void>;
  createWorkflow: (input: CreateWorkflowInput) => Promise<WorkflowDefinition | null>;
  updateWorkflow: (id: string, input: UpdateWorkflowInput) => Promise<WorkflowDefinition | null>;
  deleteWorkflow: (id: string) => Promise<boolean>;
  refresh: () => void;
}

export function useWorkflows(
  onMessage: (handler: (msg: WsInboundMessage) => void) => () => void,
): UseWorkflowsReturn {
  const [definitions, setDefinitions] = useState<WorkflowDefinition[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const mountedRef = useRef(true);

  const fetchDefinitions = useCallback(async () => {
    try {
      const res = await apiFetch('/api/workflows');
      if (res.ok && mountedRef.current) {
        const data = await res.json();
        // API returns { workflows: [...] } or possibly a raw array
        const list = Array.isArray(data) ? data : data?.workflows;
        if (Array.isArray(list)) setDefinitions(list);
      }
    } catch {
      // Silent
    }
  }, []);

  const fetchRuns = useCallback(async () => {
    try {
      const res = await apiFetch('/api/workflow-runs');
      if (res.ok && mountedRef.current) {
        const data = await res.json();
        // API returns { runs: [...] } or possibly a raw array
        const list = Array.isArray(data) ? data : data?.runs;
        if (Array.isArray(list)) setRuns(list);
      }
    } catch {
      // Silent
    }
  }, []);

  const refresh = useCallback(() => {
    fetchDefinitions();
    fetchRuns();
  }, [fetchDefinitions, fetchRuns]);

  // Initial fetch
  useEffect(() => {
    mountedRef.current = true;
    refresh();
    return () => { mountedRef.current = false; };
  }, [refresh]);

  // Real-time workflow updates via WebSocket
  useEffect(() => {
    return onMessage((msg: WsInboundMessage) => {
      if (msg.type === 'workflow:update') {
        const updatedRun = msg.run;
        setRuns((prev) => {
          const idx = prev.findIndex((r) => r.id === updatedRun.id);
          if (idx >= 0) {
            return prev.map((r) => (r.id === updatedRun.id ? updatedRun : r));
          }
          return [updatedRun, ...prev];
        });
      }
    });
  }, [onMessage]);

  const startWorkflow = useCallback(async (workflowId: string, inputs: Record<string, unknown>): Promise<WorkflowRun | null> => {
    try {
      const res = await apiFetch(`/api/workflows/${workflowId}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inputs }),
      });
      if (res.ok) {
        const run = await res.json();
        return run;
      }
    } catch {
      // Silent
    }
    return null;
  }, []);

  const cancelRun = useCallback(async (runId: string) => {
    try {
      await apiFetch(`/api/workflow-runs/${runId}/cancel`, { method: 'POST' });
    } catch {
      // Silent
    }
  }, []);

  const createWorkflow = useCallback(async (input: CreateWorkflowInput): Promise<WorkflowDefinition | null> => {
    try {
      const res = await apiFetch('/api/workflows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const data = await res.json();
        await fetchDefinitions();
        return data;
      }
    } catch {
      // Silent
    }
    return null;
  }, [fetchDefinitions]);

  const updateWorkflow = useCallback(async (id: string, input: UpdateWorkflowInput): Promise<WorkflowDefinition | null> => {
    try {
      const res = await apiFetch(`/api/workflows/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const data = await res.json();
        await fetchDefinitions();
        return data;
      }
    } catch {
      // Silent
    }
    return null;
  }, [fetchDefinitions]);

  const deleteWorkflow = useCallback(async (id: string): Promise<boolean> => {
    try {
      const res = await apiFetch(`/api/workflows/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchDefinitions();
        return true;
      }
    } catch {
      // Silent
    }
    return false;
  }, [fetchDefinitions]);

  return { definitions, runs, startWorkflow, cancelRun, createWorkflow, updateWorkflow, deleteWorkflow, refresh };
}
