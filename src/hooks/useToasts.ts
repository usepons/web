import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastData } from '@/lib/types';

const MAX_TOASTS = 5;
const TOAST_DURATION = 5000;

export interface UseToastsReturn {
  toasts: ToastData[];
  addToast: (toast: Omit<ToastData, 'id' | 'createdAt'>) => void;
  dismissToast: (id: string) => void;
}

export function useToasts(): UseToastsReturn {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastData, 'id' | 'createdAt'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const newToast: ToastData = {
        ...toast,
        id,
        createdAt: Date.now(),
      };

      setToasts((prev) => {
        const updated = [newToast, ...prev];
        // Remove oldest if exceeding max
        if (updated.length > MAX_TOASTS) {
          const removed = updated.splice(MAX_TOASTS);
          for (const r of removed) {
            const timer = timersRef.current.get(r.id);
            if (timer) {
              clearTimeout(timer);
              timersRef.current.delete(r.id);
            }
          }
        }
        return updated;
      });

      // Auto-dismiss
      const timer = setTimeout(() => {
        dismissToast(id);
      }, TOAST_DURATION);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
    };
  }, []);

  return { toasts, addToast, dismissToast };
}
