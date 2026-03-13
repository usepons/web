import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { PermissionScopeDefinition } from '@/lib/types';

export interface UsePermissionsReturn {
  scopes: PermissionScopeDefinition[];
  grouped: Record<string, PermissionScopeDefinition[]>;
  loading: boolean;
  refresh: () => Promise<void>;
}

export function usePermissions(): UsePermissionsReturn {
  const [scopes, setScopes] = useState<PermissionScopeDefinition[]>([]);
  const [grouped, setGrouped] = useState<Record<string, PermissionScopeDefinition[]>>({});
  const [loading, setLoading] = useState(true);

  const fetchPermissions = useCallback(async () => {
    try {
      const res = await apiFetch('/api/permissions/registry');
      if (res.ok) {
        const data = await res.json();
        setScopes(data.scopes || []);
        setGrouped(data.grouped || {});
      }
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  return { scopes, grouped, loading, refresh: fetchPermissions };
}
