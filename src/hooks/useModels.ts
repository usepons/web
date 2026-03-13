import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

export interface UseModelsReturn {
  providers: string[];
  models: Record<string, string[]>;
  loading: boolean;
  /** Fetch models for a specific provider (refreshes from API) */
  fetchModelsForProvider: (provider: string) => Promise<string[]>;
  /** Refresh all providers + models */
  refresh: () => Promise<void>;
}

export function useModels(): UseModelsReturn {
  const [providers, setProviders] = useState<string[]>([]);
  const [models, setModels] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    try {
      const res = await apiFetch('/api/models');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.providers)) setProviders(data.providers);
        if (data.models && typeof data.models === 'object') setModels(data.models);
      }
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const fetchModelsForProvider = useCallback(
    async (provider: string): Promise<string[]> => {
      try {
        const res = await apiFetch(`/api/models/${provider}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.models)) {
            setModels((prev) => ({ ...prev, [provider]: data.models }));
            return data.models;
          }
        }
      } catch {
        // Silent
      }
      return models[provider] || [];
    },
    [models],
  );

  return { providers, models, loading, fetchModelsForProvider, refresh: fetchAll };
}
