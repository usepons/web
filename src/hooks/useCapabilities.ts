import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { ModuleInfo, ModuleStatus } from '@/lib/types';

/** Maps known service names to sidebar sections for documentation purposes.
 *  The hook itself is generic — any service name works. */
// agentManager, sessionManager → agent module (Agents, Skills, Workflows, Sessions, Identities)
// model-router → llm module (Models/Providers)
// cost-tracker → llm module (Usage)

export interface Capabilities {
  /** Whether a service is registered by any module */
  hasService: (service: string) => boolean;
  /** Runtime status of a module by ID */
  moduleStatus: (moduleId: string) => ModuleStatus | undefined;
  /** Whether the module providing this service has status 'ready' */
  isReady: (service: string) => boolean;
  /** Whether the initial fetch is still in progress */
  loading: boolean;
  /** Re-fetch module data */
  refetch: () => Promise<void>;
}

export function useCapabilities(): Capabilities {
  const [loading, setLoading] = useState(true);
  const [fetchFailed, setFetchFailed] = useState(false);
  const [, setRevision] = useState(0);

  // Build lookup maps from modules array
  const serviceMapRef = useRef<Map<string, string>>(new Map());
  const moduleMapRef = useRef<Map<string, ModuleInfo>>(new Map());

  const buildMaps = useCallback((mods: ModuleInfo[]) => {
    const svcMap = new Map<string, string>();
    const modMap = new Map<string, ModuleInfo>();
    for (const mod of mods) {
      modMap.set(mod.id, mod);
      for (const svc of mod.provides) {
        svcMap.set(svc, mod.id);
      }
    }
    serviceMapRef.current = svcMap;
    moduleMapRef.current = modMap;
    setRevision((r) => r + 1);
  }, []);

  const fetchModules = useCallback(async () => {
    try {
      const res = await apiFetch('/api/modules');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          buildMaps(data);
          setFetchFailed(false);
        }
      } else {
        // Non-OK response (401, 500, etc.) — show everything as fallback
        setFetchFailed(true);
      }
    } catch {
      // Show everything when API is unreachable
      setFetchFailed(true);
    } finally {
      setLoading(false);
    }
  }, [buildMaps]);

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  const hasService = useCallback((service: string): boolean => {
    if (fetchFailed) return true; // Show everything when API unreachable
    return serviceMapRef.current.has(service);
  }, [fetchFailed]);

  const moduleStatusFn = useCallback((moduleId: string): ModuleStatus | undefined => {
    return moduleMapRef.current.get(moduleId)?.status;
  }, []);

  const isReady = useCallback((service: string): boolean => {
    if (fetchFailed) return true; // Show everything as ready when API unreachable
    const moduleId = serviceMapRef.current.get(service);
    if (!moduleId) return false;
    return moduleMapRef.current.get(moduleId)?.status === 'ready';
  }, [fetchFailed]);

  return { hasService, moduleStatus: moduleStatusFn, isReady, loading, refetch: fetchModules };
}
