import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { SkillInfo, SkillFullInfo, CreateSkillInput, UpdateSkillInput } from '@/lib/types';

export interface UseSkillsReturn {
  skills: SkillInfo[];
  loading: boolean;
  getSkill: (id: string) => Promise<SkillFullInfo | null>;
  createSkill: (input: CreateSkillInput) => Promise<SkillInfo | null>;
  updateSkill: (id: string, input: UpdateSkillInput) => Promise<SkillInfo | null>;
  refresh: () => Promise<void>;
}

export function useSkills(): UseSkillsReturn {
  const [skills, setSkills] = useState<SkillInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const retryTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const fetchSkills = useCallback(async () => {
    try {
      const res = await apiFetch('/api/skills');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setSkills(data);
      }
    } catch {
      // Silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSkills();
  }, [fetchSkills]);

  // Retry when skills are empty (skills-layer may not be ready yet)
  useEffect(() => {
    if (loading || skills.length > 0) return;
    let aborted = false;
    let attempt = 0;
    const maxAttempts = 5;
    const retry = () => {
      if (aborted || attempt >= maxAttempts) return;
      attempt++;
      retryTimer.current = setTimeout(() => {
        fetchSkills().then(() => retry());
      }, attempt * 2000);
    };
    retry();
    return () => { aborted = true; clearTimeout(retryTimer.current); };
  }, [loading, skills.length, fetchSkills]);

  const getSkill = useCallback(async (id: string): Promise<SkillFullInfo | null> => {
    try {
      const res = await apiFetch(`/api/skills/${id}`);
      if (res.ok) return await res.json();
    } catch {
      // Silent
    }
    return null;
  }, []);

  const createSkill = useCallback(async (input: CreateSkillInput): Promise<SkillInfo | null> => {
    try {
      const res = await apiFetch('/api/skills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const data = await res.json();
        await fetchSkills();
        return data;
      }
    } catch {
      // Silent
    }
    return null;
  }, [fetchSkills]);

  const updateSkill = useCallback(async (id: string, input: UpdateSkillInput): Promise<SkillInfo | null> => {
    try {
      const res = await apiFetch(`/api/skills/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const data = await res.json();
        await fetchSkills();
        return data;
      }
    } catch {
      // Silent
    }
    return null;
  }, [fetchSkills]);

  return { skills, loading, getSkill, createSkill, updateSkill, refresh: fetchSkills };
}
