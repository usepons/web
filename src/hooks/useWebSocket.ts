import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectionStatus, WsInboundMessage, WsOutboundMessage, WsAttachment } from '@/lib/types';
import { getSenderId, getSenderName } from '@/lib/identity';
import { apiFetch } from '@/lib/api';
import { getGatewayConfig } from '@/lib/gateway';

// ─── Message Validation ─────────────────────────────────────

const VALID_INBOUND_TYPES = new Set([
  'stream:delta', 'stream:final', 'message', 'tool:start', 'tool:end',
  'status', 'error', 'notification', 'session:updated', 'plan:update',
  'run:stats', 'interaction:request', 'interaction:resolved',
  'workflow:update', 'plan:update:v2', 'turn:end', 'usage:updated',
  'run:cancelled', 'presence:snapshot', 'presence:delta',
  'sandbox:created', 'sandbox:destroyed',
  'remote:connected', 'remote:disconnected', 'remote:error',
  'config:updated', 'failover:attempt', 'failover:exhausted',
  'failover:profile_health', 'identity:linked', 'identity:unlinked',
]);

function validateInboundMessage(data: unknown): WsInboundMessage | null {
  if (data == null || typeof data !== 'object') return null;
  const msg = data as Record<string, unknown>;
  if (typeof msg.type !== 'string' || !VALID_INBOUND_TYPES.has(msg.type)) return null;
  return data as WsInboundMessage;
}

function buildWsUrl(): string {
  const { wsUrl } = getGatewayConfig();

  let base: string;
  if (wsUrl) {
    // Use configured gateway WS URL (absolute)
    base = wsUrl.replace(/\/+$/, '');
  } else {
    // Default: derive from current page location (works with proxy/nginx)
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    base = `${proto}//${window.location.host}/ws`;
  }

  // Attach channelType for gateway routing (token sent as first message after connect)
  const params = new URLSearchParams();
  params.set('channelType', 'web');
  return `${base}?${params.toString()}`;
}

const MAX_RECONNECT_DELAY = 16000;
const HEALTH_POLL_INTERVAL = 10_000;

async function checkHealth(): Promise<boolean> {
  try {
    const res = await apiFetch('/api/health');
    if (!res.ok) return false;
    const data = await res.json() as { status?: string };
    return data.status === 'ok';
  } catch {
    return false;
  }
}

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

export function useWebSocket(): UseWebSocketReturn {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const wsRef = useRef<WebSocket | null>(null);
  const handlersRef = useRef<Set<(msg: WsInboundMessage) => void>>(new Set());
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const healthTimerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const channelIdRef = useRef('web-default');
  // Track all channels we should be subscribed to (for re-subscribe on reconnect)
  const subscribedChannelsRef = useRef<Set<string>>(new Set());

  const rawSend = useCallback((data: WsOutboundMessage) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify(data));
  }, []);

  const connect = useCallback(() => {
    // Clean up existing connection
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onclose = null;
      wsRef.current.onmessage = null;
      wsRef.current.onerror = null;
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.close();
      }
    }

    try {
      const ws = new WebSocket(buildWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        reconnectAttemptRef.current = 0;

        // Security: send auth token as first message (not in URL query string)
        const token = (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_TOKEN__ as string
          ?? import.meta.env.VITE_GATEWAY_AUTH_TOKEN;
        if (token) {
          ws.send(JSON.stringify({ type: 'auth', token }));
        }

        // Re-subscribe to all tracked channels on reconnect
        for (const ch of subscribedChannelsRef.current) {
          ws.send(JSON.stringify({ type: 'subscribe', channelId: ch }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const raw = JSON.parse(event.data);
          const msg = validateInboundMessage(raw);
          if (!msg) {
            console.warn('[WS] unknown or malformed message type:', raw?.type);
            return;
          }
          for (const handler of handlersRef.current) {
            handler(msg);
          }
        } catch (e) {
          console.error('[WS] parse error', e);
        }
      };

      ws.onclose = () => {
        // Auto-reconnect with exponential backoff
        const delay = Math.min(
          1000 * Math.pow(2, reconnectAttemptRef.current),
          MAX_RECONNECT_DELAY,
        );
        reconnectAttemptRef.current++;
        reconnectTimerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // onclose will fire after onerror
      };
    } catch {
      // WS construction failed — reconnect timer from onclose won't fire, so schedule manually
      const delay = Math.min(
        1000 * Math.pow(2, reconnectAttemptRef.current),
        MAX_RECONNECT_DELAY,
      );
      reconnectAttemptRef.current++;
      reconnectTimerRef.current = setTimeout(connect, delay);
    }
  }, []);

  // Health polling drives the connection status independently of WebSocket state
  useEffect(() => {
    let cancelled = false;

    async function poll() {
      const healthy = await checkHealth();
      if (cancelled) return;
      setStatus(healthy ? 'connected' : 'disconnected');
    }

    // Initial check immediately
    poll();

    // Periodic polling
    healthTimerRef.current = setInterval(poll, HEALTH_POLL_INTERVAL);

    return () => {
      cancelled = true;
      clearInterval(healthTimerRef.current);
      healthTimerRef.current = undefined;
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null; // Prevent reconnect on intentional close
        wsRef.current.close();
      }
    };
  }, [connect]);

  const send = useCallback((content: string, agentId?: string, sessionId?: string, attachments?: WsAttachment[]) => {
    rawSend({
      type: 'message',
      channelId: channelIdRef.current,
      senderId: getSenderId(),
      senderName: getSenderName(),
      content,
      ...(attachments?.length ? { attachments } : {}),
      ...(agentId ? { agentId } : {}),
      ...(sessionId ? { sessionId } : {}),
    });
  }, [rawSend]);

  const subscribe = useCallback((channelId: string) => {
    if (subscribedChannelsRef.current.has(channelId)) return;
    subscribedChannelsRef.current.add(channelId);
    rawSend({ type: 'subscribe', channelId });
  }, [rawSend]);

  const unsubscribe = useCallback((channelId: string) => {
    subscribedChannelsRef.current.delete(channelId);
    rawSend({ type: 'unsubscribe', channelId });
  }, [rawSend]);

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
    // Also subscribe (additive — won't remove old subscriptions)
    subscribe(id);
  }, [subscribe]);

  const resolveInteraction = useCallback((
    id: string,
    decision: 'approved' | 'denied' | 'answered' | 'skipped',
    selectedOptions?: string[],
    freeText?: string,
  ) => {
    rawSend({
      type: 'interaction:resolve',
      id,
      decision,
      ...(selectedOptions ? { selectedOptions } : {}),
      ...(freeText ? { freeText } : {}),
    });
  }, [rawSend]);

  const cancelRun = useCallback((sessionId?: string) => {
    rawSend({
      type: 'run:cancel',
      channelId: channelIdRef.current,
      ...(sessionId ? { sessionId } : {}),
    });
  }, [rawSend]);

  return { status, send, onMessage, reconnect, setChannelId, subscribe, unsubscribe, resolveInteraction, cancelRun };
}
