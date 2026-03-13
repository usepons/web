import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { HierarchicalPlanData, WsInboundMessage } from '@/lib/types';

interface UsePlansReturn {
  plans: HierarchicalPlanData[];
  cancelPlan: (planId: string) => Promise<void>;
  refresh: () => void;
}

export function usePlans(
  onMessage: (handler: (msg: WsInboundMessage) => void) => () => void,
): UsePlansReturn {
  const [plans, setPlans] = useState<HierarchicalPlanData[]>([]);
  const mountedRef = useRef(true);

  const fetchPlans = useCallback(async () => {
    try {
      const res = await apiFetch('/api/plans');
      if (res.ok && mountedRef.current) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : data?.plans;
        if (Array.isArray(list)) setPlans(list);
      }
    } catch {
      // Silent
    }
  }, []);

  const refresh = useCallback(() => {
    fetchPlans();
  }, [fetchPlans]);

  // Initial fetch
  useEffect(() => {
    mountedRef.current = true;
    refresh();
    return () => { mountedRef.current = false; };
  }, [refresh]);

  // Real-time plan updates via WebSocket
  useEffect(() => {
    return onMessage((msg: WsInboundMessage) => {
      if (msg.type === 'plan:update:v2') {
        const updatedPlan = msg.plan;
        setPlans((prev) => {
          const idx = prev.findIndex((p) => p.id === updatedPlan.id);
          if (idx >= 0) {
            return prev.map((p) => (p.id === updatedPlan.id ? updatedPlan : p));
          }
          return [updatedPlan, ...prev];
        });
      }
    });
  }, [onMessage]);

  const cancelPlan = useCallback(async (planId: string) => {
    try {
      await apiFetch(`/api/plans/${planId}/cancel`, { method: 'POST' });
    } catch {
      // Silent
    }
  }, []);

  return { plans, cancelPlan, refresh };
}
