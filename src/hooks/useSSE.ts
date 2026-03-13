import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { ConnectionStatus, WsInboundMessage, WsAttachment } from '@/lib/types';

function buildSseUrl(): string {
  return `${window.location.origin}/api/events`;
}

function buildApiUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

const MAX_RECONNECT_DELAY = 16000;

export interface UseWebSocketReturn {
  status: ConnectionStatus;
  send: (content: string, agentId?: string, sessionId?: string, attachments?: WsAttachment[]) => void;
  onMessage: (handler: (msg: WsInboundMessage) => void) => () => void;
  reconnect: () => void;
  setChannelId: (id: string) => void;
  subscribe: (channelId: string) => void;
  unsubscribe: (channelId: string) => void;
  resolveInteraction: (id: string, decision: 'approved' | 'denied' | 'answered' | 'skipped', selectedOptions?: string[], freeText?: string) => void;
  cancelRun: (sessionId?: string) => void;
}

/**
 * SSE-based transport hook.
 * Drop-in replacement for useWebSocket — same interface, SSE + HTTP POST under the hood.
 */
export function useWebSocket(): UseWebSocketReturn {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const eventSourceRef = useRef<EventSource | null>(null);
  const handlersRef = useRef<Set<(msg: WsInboundMessage) => void>>(new Set());
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const channelIdRef = useRef('web-default');

  const dispatch = useCallback((msg: WsInboundMessage) => {
    for (const handler of handlersRef.current) {
      handler(msg);
    }
  }, []);

  const connect = useCallback(() => {
    // Clean up existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    setStatus('connecting');

    try {
      const es = new EventSource(buildSseUrl());
      eventSourceRef.current = es;

      es.onopen = () => {
        setStatus('connected');
        reconnectAttemptRef.current = 0;
      };

      es.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as WsInboundMessage;
          dispatch(msg);
        } catch (e) {
          console.error('[SSE] parse error', e);
        }
      };

      es.onerror = () => {
        es.close();
        setStatus('disconnected');
        // Auto-reconnect with exponential backoff
        const delay = Math.min(
          1000 * Math.pow(2, reconnectAttemptRef.current),
          MAX_RECONNECT_DELAY,
        );
        reconnectAttemptRef.current++;
        reconnectTimerRef.current = setTimeout(connect, delay);
      };
    } catch {
      setStatus('disconnected');
    }
  }, [dispatch]);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimerRef.current);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, [connect]);

  const send = useCallback((content: string, agentId?: string, sessionId?: string, _attachments?: WsAttachment[]) => {
    apiFetch(buildApiUrl('/api/messages'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content,
        channelId: channelIdRef.current,
        ...(agentId ? { agentId } : {}),
        ...(sessionId ? { sessionId } : {}),
      }),
    }).catch((e) => {
      console.error('[SSE] send error', e);
    });
  }, []);

  const onMessage = useCallback((handler: (msg: WsInboundMessage) => void) => {
    handlersRef.current.add(handler);
    return () => {
      handlersRef.current.delete(handler);
    };
  }, []);

  const reconnect = useCallback(() => {
    clearTimeout(reconnectTimerRef.current);
    reconnectAttemptRef.current = 0;
    connect();
  }, [connect]);

  const setChannelId = useCallback((id: string) => {
    channelIdRef.current = id;
  }, []);

  // No-ops for SSE (channels are implicit, not subscription-based)
  const subscribe = useCallback((_channelId: string) => {}, []);
  const unsubscribe = useCallback((_channelId: string) => {}, []);

  const resolveInteraction = useCallback((
    id: string,
    decision: 'approved' | 'denied' | 'answered' | 'skipped',
    selectedOptions?: string[],
    freeText?: string,
  ) => {
    apiFetch(buildApiUrl(`/api/interactions/${id}/resolve`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        ...(selectedOptions ? { selectedOptions } : {}),
        ...(freeText ? { freeText } : {}),
      }),
    }).catch((e) => {
      console.error('[SSE] resolve interaction error', e);
    });
  }, []);

  const cancelRun = useCallback((sessionId?: string) => {
    apiFetch(buildApiUrl('/api/messages/cancel'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channelId: channelIdRef.current,
        ...(sessionId ? { sessionId } : {}),
      }),
    }).catch((e) => {
      console.error('[SSE] cancel error', e);
    });
  }, []);

  return { status, send, onMessage, reconnect, setChannelId, subscribe, unsubscribe, resolveInteraction, cancelRun };
}
