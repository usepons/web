import { useCallback, useEffect, useRef, useState } from 'react';
import { Routes, Route, useNavigate, useParams, useLocation } from 'react-router';
import { apiFetch } from '@/lib/api';
import { AuthGate } from '@/components/AuthGate';
import { Topbar } from '@/components/Topbar';
import { Sidebar } from '@/components/Sidebar';
import { SessionHeader } from '@/components/SessionHeader';
import { ChatArea } from '@/components/ChatArea';
import { MessageInput } from '@/components/MessageInput';
import { BottomPanel } from '@/components/BottomPanel';
import { AgentPanel } from '@/components/AgentPanel';
import { AgentSettings } from '@/components/AgentSettings';
import { CreateAgentModal } from '@/components/CreateAgentModal';
import { SkillPanel } from '@/components/SkillPanel';
import { SkillSettings } from '@/components/SkillSettings';
import { CreateSkillModal } from '@/components/CreateSkillModal';
import { CreateGroupModal } from '@/components/CreateGroupModal';
import { WorkflowPanel } from '@/components/WorkflowPanel';
import { CreateWorkflowModal } from '@/components/CreateWorkflowModal';
import { WorkflowSettings } from '@/components/WorkflowSettings';
import { DebugPanel } from '@/components/DebugPanel';
import { ToastContainer } from '@/components/Toast';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useAgents } from '@/hooks/useAgents';
import { useSkills } from '@/hooks/useSkills';
import { useWorkflows } from '@/hooks/useWorkflows';
import { usePlans } from '@/hooks/usePlans';
import { useToasts } from '@/hooks/useToasts';
import { useUsage } from '@/hooks/useUsage';
import { usePresence } from '@/hooks/usePresence';
import { useSandbox } from '@/hooks/useSandbox';
import { SandboxPreviewPanel } from '@/components/SandboxPreviewPanel';
import { useRemote } from '@/hooks/useRemote';
import { useProviderHealth } from '@/hooks/useProviderHealth';
import { useSecurity } from '@/hooks/useSecurity';
import { useIdentities } from '@/hooks/useIdentities';
import { useCommands } from '@/hooks/useCommands';
import { useConfig } from '@/hooks/useConfig';
import { useCapabilities } from '@/hooks/useCapabilities';
import type { Capabilities } from '@/hooks/useCapabilities';
import { SystemSettings } from '@/components/SystemSettings';
import type { ChatMessage, MessageSegment, WsInboundMessage, SessionInfo, TranscriptLine, AgentStatus, AgentInfo, AgentFullInfo, UpdateAgentInput, SkillInfo, SkillFullInfo, UpdateSkillInput, WorkflowDefinition, UpdateWorkflowInput, PlanStep, RunStats, HierarchicalPlanData, WsAttachment, InteractionRequestData } from '@/lib/types';

// ─── Per-session runtime state ───────────────────────────────────
// Every session independently tracks its own messages, streaming state,
// agent status, plan steps, etc.  The active session's state is projected
// into React state for rendering; background sessions keep accumulating.

interface SessionState {
  messages: ChatMessage[];
  agentStatus: AgentStatus;
  isStreaming: boolean;
  planSteps: PlanStep[];
  hierarchicalPlan: HierarchicalPlanData | null;
  streamingMessageId: string | null;
  pendingStats: RunStats | null;
}

function createSessionState(messages: ChatMessage[] = []): SessionState {
  return { messages, agentStatus: 'idle', isStreaming: false, planSteps: [], hierarchicalPlan: null, streamingMessageId: null, pendingStats: null };
}

// ─── Tool-name pollution filter ─────────────────────────────────
// Smaller LLMs (e.g. Qwen 2.5:7b) emit tool names as literal text
// before the structured tool call. We strip those from stream deltas.

const KNOWN_TOOL_NAMES = new Set([
  'ask_user', 'spawn_subagent', 'list_subagents', 'stop_subagent',
  'send_message_to_agent', 'handoff_to_agent', 'check_agent_inbox',
  'complete_bootstrap', 'schedule_task', 'list_scheduled_tasks',
  'remove_scheduled_task',
  'sandbox_create', 'sandbox_write', 'sandbox_edit', 'sandbox_run',
  'sandbox_preview', 'sandbox_files', 'sandbox_read', 'sandbox_stop',
  'sandbox_destroy', 'sandbox_promote',
]);

function stripToolNamePollution(delta: string): string {
  let hasKnown = false;
  for (const name of KNOWN_TOOL_NAMES) {
    if (delta.includes(name)) { hasKnown = true; break; }
  }
  if (!hasKnown) return delta;

  const lines = delta.split('\n');
  const cleaned = lines.filter(line => {
    const trimmed = line.trim();
    return trimmed === '' || !KNOWN_TOOL_NAMES.has(trimmed);
  });
  const result = cleaned.join('\n');
  if (result.trim() === '' && delta.trim() !== '') return '';
  return result;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function retroStripToolName(text: string, toolName: string): string {
  const pattern = new RegExp(`(\\n?${escapeRegex(toolName)}\\s*)+$`);
  return text.replace(pattern, '');
}

/** Finalize segments when the authoritative final content arrives.
 *  Preserves tool segments, updates text around them. */
function finalizeSegments(
  segments: MessageSegment[] | undefined,
  finalContent: string,
): MessageSegment[] {
  if (!segments || segments.length === 0) {
    return finalContent ? [{ type: 'text', content: finalContent }] : [];
  }
  const hasTools = segments.some(s => s.type === 'tool' || s.type === 'interaction');
  if (!hasTools) {
    // Simple case: no tools — replace with final content
    return finalContent ? [{ type: 'text', content: finalContent }] : [];
  }
  // Has tools: keep segment structure as built during streaming
  // (tool segments are authoritative, text segments were already cleaned)
  return segments;
}

// ─── Transcript → ChatMessage[] conversion ──────────────────────

/** Convert a server transcript into ChatMessage[] */
function transcriptToMessages(transcript: TranscriptLine[]): ChatMessage[] {
  const msgs: ChatMessage[] = [];
  const pendingTools = new Map<string, { msgIdx: number; segIdx: number }>();

  for (const line of transcript) {
    const ts = new Date(line.timestamp);

    if (line.type === 'user') {
      msgs.push({
        id: `t-user-${ts.getTime()}-${msgs.length}`,
        role: 'user',
        content: line.content,
        timestamp: ts,
      });
    } else if (line.type === 'assistant') {
      msgs.push({
        id: `t-asst-${ts.getTime()}-${msgs.length}`,
        role: 'assistant',
        content: line.content,
        timestamp: ts,
        segments: [{ type: 'text', content: line.content }],
        agentId: line.agentId,
      });
    } else if (line.type === 'tool_call') {
      // Attach tool as a segment to the preceding assistant message
      let lastAssistantIdx = -1;
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].role === 'assistant') { lastAssistantIdx = i; break; }
      }

      const toolArgs = (line.metadata?.arguments as Record<string, unknown>) || {};

      if (lastAssistantIdx >= 0) {
        const msg = msgs[lastAssistantIdx];
        const segments = msg.segments || [];
        const segIdx = segments.length;
        segments.push({
          type: 'tool',
          tool: {
            callId: `t-tool-${ts.getTime()}-${segIdx}`,
            name: line.content,
            status: 'success',
            args: toolArgs,
          },
        });
        msg.segments = segments;
        pendingTools.set(line.content + '-' + segIdx, { msgIdx: lastAssistantIdx, segIdx });
      } else {
        // No assistant message yet — create one with just a tool segment
        const segIdx = 0;
        msgs.push({
          id: `t-asst-tool-${ts.getTime()}-${msgs.length}`,
          role: 'assistant',
          content: '',
          timestamp: ts,
          segments: [{
            type: 'tool',
            tool: {
              callId: `t-tool-${ts.getTime()}-${segIdx}`,
              name: line.content,
              status: 'success',
              args: toolArgs,
            },
          }],
        });
        pendingTools.set(line.content + '-' + segIdx, { msgIdx: msgs.length - 1, segIdx });
      }
    } else if (line.type === 'tool_result') {
      // Find the most recent matching tool segment
      for (const [key, info] of pendingTools) {
        if (key.startsWith(line.content + '-')) {
          const seg = msgs[info.msgIdx]?.segments?.[info.segIdx];
          if (seg && seg.type === 'tool') {
            seg.tool.result = line.metadata?.result;
          }
          pendingTools.delete(key);
          break;
        }
      }
    } else if (line.type === 'interaction') {
      // Reconstruct interaction widget from persisted data
      const meta = line.metadata || {};
      const interactionData: InteractionRequestData = {
        id: (meta.interactionId as string) || `t-interaction-${ts.getTime()}`,
        type: (meta.interactionType as 'approval' | 'question') || 'question',
        sessionId: (meta.sessionId as string) || '',
        runId: (meta.runId as string) || line.conversationId || '',
        agentId: (meta.agentId as string) || '',
        channelId: meta.channelId as string | undefined,
        toolName: meta.toolName as string | undefined,
        toolCallId: meta.toolCallId as string | undefined,
        toolArguments: meta.toolArguments as Record<string, unknown> | undefined,
        skillId: meta.skillId as string | undefined,
        risk: meta.risk as 'low' | 'medium' | 'high' | undefined,
        question: meta.question as string | undefined,
        options: meta.options as InteractionRequestData['options'],
        allowFreeText: meta.allowFreeText as boolean | undefined,
        multiSelect: meta.multiSelect as boolean | undefined,
        reason: (meta.question as string) || (meta.reason as string) || line.content,
        status: (meta.status as 'pending' | 'resolved' | 'expired') || 'resolved',
        requestedAt: meta.requestedAt as string || line.timestamp,
        expiresAt: meta.expiresAt as string || line.timestamp,
        response: meta.response as InteractionRequestData['response'],
      };

      if (interactionData.type === 'question') {
        // Replace the ask_user tool segment with an interaction segment (in-place)
        let replaced = false;
        const toolCallId = meta.toolCallId as string | undefined;
        if (toolCallId) {
          for (let i = msgs.length - 1; i >= 0; i--) {
            if (msgs[i].role !== 'assistant' || !msgs[i].segments) continue;
            const segIdx = msgs[i].segments!.findIndex(
              (s) => s.type === 'tool' && s.tool?.name === 'ask_user' && s.tool?.callId === toolCallId,
            );
            if (segIdx >= 0) {
              msgs[i].segments![segIdx] = { type: 'interaction', interaction: interactionData };
              replaced = true;
              break;
            }
          }
        }
        // Fallback: append interaction segment to last assistant message
        if (!replaced) {
          let lastAssistantIdx = -1;
          for (let i = msgs.length - 1; i >= 0; i--) {
            if (msgs[i].role === 'assistant') { lastAssistantIdx = i; break; }
          }
          if (lastAssistantIdx >= 0) {
            const segments = msgs[lastAssistantIdx].segments || [];
            segments.push({ type: 'interaction', interaction: interactionData });
            msgs[lastAssistantIdx].segments = segments;
          }
        }
      } else {
        // Approval — standalone system message
        msgs.push({
          id: `t-interaction-${ts.getTime()}-${msgs.length}`,
          role: 'system',
          content: '',
          timestamp: ts,
          interaction: interactionData,
        });
      }
    } else if (line.type === 'system') {
      msgs.push({
        id: `t-sys-${ts.getTime()}-${msgs.length}`,
        role: 'system',
        content: line.content,
        timestamp: ts,
      });
    }
  }

  return msgs;
}

// ═══════════════════════════════════════════════════════════════
// App — top-level state, WS handlers, routing shell
// ═══════════════════════════════════════════════════════════════

function CapabilityGate({ service, capabilities, children }: { service: string; capabilities: Capabilities; children: React.ReactNode }) {
  const navigate = useNavigate();
  const isAvailable = capabilities.hasService(service);

  useEffect(() => {
    if (!capabilities.loading && !isAvailable) {
      navigate('/', { replace: true });
    }
  }, [capabilities.loading, isAvailable, navigate]);

  if (capabilities.loading) return null;
  if (!isAvailable) return null;
  return <>{children}</>;
}

function isAuthRequired(): boolean {
  return !!(window as unknown as Record<string, unknown>).__GATEWAY_AUTH_REQUIRED__
    && !(window as unknown as Record<string, unknown>).__GATEWAY_AUTH_TOKEN__;
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [needsAuth, setNeedsAuth] = useState(isAuthRequired);

  // Re-show auth gate when a 401 invalidates the token
  useEffect(() => {
    const onExpired = () => setNeedsAuth(true);
    window.addEventListener('pons:auth-expired', onExpired);
    return () => window.removeEventListener('pons:auth-expired', onExpired);
  }, []);

  // Reconnect when gateway config changes (deferred — reconnect not yet available)
  const reconnectRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    const onConfigChanged = () => reconnectRef.current?.();
    window.addEventListener('pons:gateway-config-changed', onConfigChanged);
    return () => window.removeEventListener('pons:gateway-config-changed', onConfigChanged);
  }, []);

  // ─── Per-session state store (ref — never triggers re-render directly) ──
  const sessionStates = useRef<Map<string, SessionState>>(new Map());

  // Helper: get-or-create a SessionState for a given channelId
  const getSessionState = useCallback((channelId: string): SessionState => {
    let st = sessionStates.current.get(channelId);
    if (!st) {
      st = createSessionState();
      sessionStates.current.set(channelId, st);
    }
    return st;
  }, []);

  // ─── "Active" session — projected into React state for rendering ──
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>('idle');
  const [planSteps, setPlanSteps] = useState<PlanStep[]>([]);
  const [hierarchicalPlan, setHierarchicalPlan] = useState<HierarchicalPlanData | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [activeChannelId, setActiveChannelId] = useState('web-default');
  const activeChannelIdRef = useRef(activeChannelId);
  const loadedSessions = useRef<Set<string>>(new Set());

  // Mapping: backend sessionId → channelId (so we can route WS events)
  const sessionIdToChannelId = useRef<Map<string, string>>(new Map());

  // Track the backend sessionId for the active session (so we can resume existing sessions)
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>(undefined);
  const activeSessionIdRef = useRef<string | undefined>(undefined);

  // Agent management state
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [targetAgentId, setTargetAgentId] = useState<string | undefined>(undefined);
  const [selectedAgentFull, setSelectedAgentFull] = useState<AgentFullInfo | null>(null);

  const [showGroupModal, setShowGroupModal] = useState(false);

  const { agents, getAgent, createAgent, updateAgent, updatePersona, deleteAgent, refresh: refreshAgents } = useAgents();
  const { skills, getSkill, createSkill, updateSkill, refresh: refreshSkills } = useSkills();
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null);
  const { toasts, addToast, dismissToast } = useToasts();

  const { status, send, onMessage, reconnect, setChannelId, subscribe, resolveInteraction, cancelRun } = useWebSocket();
  reconnectRef.current = reconnect;
  const {
    definitions: workflowDefs, runs: workflowRuns,
    startWorkflow, cancelRun: cancelWorkflowRun,
    createWorkflow, updateWorkflow, deleteWorkflow, refresh: refreshWorkflows,
  } = useWorkflows(onMessage);
  const { plans: allPlans, cancelPlan } = usePlans(onMessage);
  const { usage } = useUsage(onMessage);
  const { entries: presenceEntries, counts: presenceCounts } = usePresence(onMessage);
  const {
    sandboxes, previewUrl: sandboxPreviewUrl, activeSandboxId,
    consoleOutput: sandboxConsole, files: sandboxFiles, closeSandbox, clearConsole: clearSandboxConsole,
  } = useSandbox(onMessage);
  const { status: remoteStatus } = useRemote(onMessage);
  const { profiles: providerProfiles, providers: providerList } = useProviderHealth(onMessage);
  const { results: securityResults, summary: securitySummary } = useSecurity();
  const { identities } = useIdentities(onMessage);
  const { commands } = useCommands();
  const { config: systemConfig, schema: configSchema, updateConfig: saveConfig, restartRequired, dismissRestart, loading: configLoading, refresh: refreshConfig } = useConfig(onMessage);
  const capabilities = useCapabilities();

  // Keep the refs in sync with state
  useEffect(() => {
    activeChannelIdRef.current = activeChannelId;
  }, [activeChannelId]);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  // Load full agent info when targetAgentId changes
  useEffect(() => {
    if (targetAgentId) {
      getAgent(targetAgentId).then(setSelectedAgentFull);
    } else {
      setSelectedAgentFull(null);
    }
  }, [targetAgentId, getAgent]);

  // ─── Projector: push a SessionState's values into React state ──
  const projectSession = useCallback((channelId: string) => {
    const st = getSessionState(channelId);
    setMessages(st.messages);
    setIsStreaming(st.isStreaming);
    setAgentStatus(st.agentStatus);
    setPlanSteps(st.planSteps);
    setHierarchicalPlan(st.hierarchicalPlan);
  }, [getSessionState]);

  // Helper to update a session's messages (works for any session, not just active)
  // If the session IS the active one, also updates React state.
  const updateSessionMessages = useCallback(
    (channelId: string, updater: (prev: ChatMessage[]) => ChatMessage[]) => {
      const st = getSessionState(channelId);
      st.messages = updater(st.messages);
      if (channelId === activeChannelIdRef.current) {
        setMessages(st.messages);
      }
    },
    [getSessionState],
  );

  // Helper to resolve which channelId an event belongs to.
  // Priority: channelId from event > sessionId mapping > active channel fallback.
  const resolveChannelId = useCallback((channelId?: string, sessionId?: string): string => {
    // Best: the event itself carries the channelId
    if (channelId) return channelId;
    // Fallback: resolve via sessionId mapping
    if (sessionId) {
      const ch = sessionIdToChannelId.current.get(sessionId);
      if (ch) return ch;
    }
    return activeChannelIdRef.current;
  }, []);

  // Fetch sessions — extracted so it can be called on-demand
  const fetchSessions = useCallback(async () => {
    try {
      const res = await apiFetch('/api/sessions');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          // Map backend Session fields to frontend SessionInfo fields
          const mapped = data.map((s: Record<string, unknown>) => ({
            ...s,
            createdAt: s.createdAt ?? s.startedAt,
            lastActivityAt: s.lastActivityAt ?? s.lastActiveAt,
            messageCount: s.messageCount ?? 0,
            tokenCount: s.tokenCount ?? 0,
          }));
          setSessions(mapped);
        }
      }
    } catch {
      // Silent
    }
  }, []);

  // Poll sessions periodically
  useEffect(() => {
    fetchSessions();
    const interval = setInterval(fetchSessions, 5000);
    return () => clearInterval(interval);
  }, [fetchSessions]);

  // ─── Subscribe to all session channels when sessions list updates ──
  useEffect(() => {
    for (const session of sessions) {
      const channelId = session.channelId || session.id;
      // Build sessionId→channelId mapping for event routing
      sessionIdToChannelId.current.set(session.id, channelId);
      // Subscribe to each session's channel
      subscribe(channelId);
    }
  }, [sessions, subscribe]);

  // ─── WS message handler — routes events to the correct session ──
  useEffect(() => {
    const unsubscribe = onMessage((msg: WsInboundMessage) => {
      switch (msg.type) {
        case 'status': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          if (msg.status === 'assembling') st.agentStatus = 'assembling';
          else if (msg.status === 'inferring') st.agentStatus = 'inferring';
          else if (msg.status === 'complete') {
            st.agentStatus = 'idle';
            st.planSteps = [];
            st.hierarchicalPlan = null;
          }
          if (ch === activeChannelIdRef.current) {
            setAgentStatus(st.agentStatus);
            if (msg.status === 'complete') {
              setPlanSteps([]);
              setHierarchicalPlan(null);
            }
          }
          break;
        }

        case 'plan:update': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          st.planSteps = msg.steps;
          if (ch === activeChannelIdRef.current) setPlanSteps(msg.steps);
          break;
        }

        case 'plan:update:v2': {
          const plan = msg.plan;
          const ch = resolveChannelId(undefined, plan.sessionId);
          const st = getSessionState(ch);
          st.hierarchicalPlan = plan;
          if (ch === activeChannelIdRef.current) setHierarchicalPlan(plan);
          break;
        }

        case 'run:stats': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          const stats: RunStats = {
            model: msg.model,
            provider: msg.provider,
            promptTokens: msg.promptTokens,
            completionTokens: msg.completionTokens,
            totalTokens: msg.totalTokens,
            contextWindow: msg.contextWindow,
            tokensPerSecond: msg.tokensPerSecond,
            durationMs: msg.durationMs,
            toolCalls: msg.toolCalls,
          };
          st.pendingStats = stats;
          const targetId = msg.runId || st.streamingMessageId;
          if (targetId) {
            updateSessionMessages(ch, (prev) =>
              prev.map((m) => (m.id === targetId ? { ...m, stats } : m)),
            );
          }
          break;
        }

        case 'stream:delta': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          st.isStreaming = true;
          st.agentStatus = 'streaming';
          if (ch === activeChannelIdRef.current) {
            setIsStreaming(true);
            setAgentStatus('streaming');
          }

          // Clean tool-name pollution from stream content
          const cleanedDelta = stripToolNamePollution(msg.content);
          if (!cleanedDelta) break; // Entire delta was tool-name pollution

          const runId = msg.runId;
          updateSessionMessages(ch, (prev) => {
            const id = runId || st.streamingMessageId || `assistant-${Date.now()}`;
            st.streamingMessageId = id;

            const existingIdx = prev.findIndex((m) => m.id === id);
            if (existingIdx >= 0) {
              const existing = prev[existingIdx];
              const segments = [...(existing.segments || [])];

              // Append to last text segment, or create new one after a tool
              const lastSeg = segments[segments.length - 1];
              if (lastSeg && lastSeg.type === 'text') {
                segments[segments.length - 1] = { type: 'text', content: lastSeg.content + cleanedDelta };
              } else {
                segments.push({ type: 'text', content: cleanedDelta });
              }

              return prev.map((m) =>
                m.id === id
                  ? { ...m, content: m.content + cleanedDelta, segments, isStreaming: true }
                  : m,
              );
            }
            return [
              ...prev,
              {
                id,
                role: 'assistant' as const,
                content: cleanedDelta,
                timestamp: new Date(),
                isStreaming: true,
                segments: [{ type: 'text' as const, content: cleanedDelta }],
                agentId: msg.agentId,
              },
            ];
          });
          break;
        }

        case 'message': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          const stats = st.pendingStats;
          st.pendingStats = null;
          st.isStreaming = false;
          st.agentStatus = 'idle';
          if (ch === activeChannelIdRef.current) {
            setIsStreaming(false);
            setAgentStatus('idle');
          }
          const msgId = msg.id || st.streamingMessageId || `msg-${Date.now()}`;
          st.streamingMessageId = null;
          updateSessionMessages(ch, (prev) => {
            const existingIdx = prev.findIndex((m) => m.id === msgId);
            if (existingIdx >= 0) {
              return prev.map((m) =>
                m.id === msgId
                  ? {
                      ...m,
                      content: msg.content,
                      isStreaming: false,
                      stats: m.stats || stats || undefined,
                      segments: finalizeSegments(m.segments, msg.content),
                    }
                  : m,
              );
            }
            const streamIdx = prev.findIndex((m) => m.role === 'assistant' && m.isStreaming);
            if (streamIdx >= 0) {
              return prev.map((m, i) =>
                i === streamIdx
                  ? {
                      ...m,
                      content: msg.content,
                      isStreaming: false,
                      stats: m.stats || stats || undefined,
                      segments: finalizeSegments(m.segments, msg.content),
                    }
                  : m,
              );
            }
            return [
              ...prev,
              {
                id: msgId,
                role: 'assistant' as const,
                content: msg.content,
                timestamp: new Date(),
                isStreaming: false,
                stats: stats || undefined,
                segments: msg.content ? [{ type: 'text' as const, content: msg.content }] : [],
                agentId: msg.agentId,
              },
            ];
          });
          break;
        }

        case 'stream:final': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          const stats = st.pendingStats;
          st.pendingStats = null;
          st.isStreaming = false;
          st.agentStatus = 'idle';
          if (ch === activeChannelIdRef.current) {
            setIsStreaming(false);
            setAgentStatus('idle');
          }
          const targetId = msg.runId || st.streamingMessageId;
          st.streamingMessageId = null;
          if (targetId) {
            updateSessionMessages(ch, (prev) =>
              prev.map((m) =>
                m.id === targetId
                  ? {
                      ...m,
                      // Only overwrite content if final carries actual content;
                      // SSE transport sends empty stream:final as end-of-stream marker.
                      content: msg.content || m.content,
                      isStreaming: false,
                      stats: m.stats || stats || undefined,
                      segments: msg.content ? finalizeSegments(m.segments, msg.content) : (m.segments || []).map(s => s.type === 'text' ? s : s),
                    }
                  : m,
              ),
            );
          }
          break;
        }

        case 'tool:start': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          updateSessionMessages(ch, (prev) => {
            // Find the current assistant message to attach this tool segment to
            const targetId = st.streamingMessageId;
            let targetIdx = targetId ? prev.findIndex((m) => m.id === targetId) : -1;

            // Fallback: last assistant message, but only if it's still streaming
            // (i.e. still part of the current agent turn). If it's finalized,
            // we need a new bubble for this tool call.
            if (targetIdx < 0) {
              for (let i = prev.length - 1; i >= 0; i--) {
                if (prev[i].role === 'assistant' && prev[i].isStreaming) {
                  targetIdx = i;
                  break;
                }
              }
            }

            if (targetIdx >= 0) {
              const existing = prev[targetIdx];
              const segments: MessageSegment[] = [...(existing.segments || [])];

              // Retroactively strip tool name from preceding text segment
              const lastSeg = segments[segments.length - 1];
              if (lastSeg && lastSeg.type === 'text' && msg.toolName) {
                const stripped = retroStripToolName(lastSeg.content, msg.toolName);
                if (stripped !== lastSeg.content) {
                  segments[segments.length - 1] = { type: 'text', content: stripped };
                }
              }

              segments.push({
                type: 'tool',
                tool: {
                  callId: msg.toolCallId,
                  name: msg.toolName,
                  status: 'running',
                  args: msg.arguments,
                },
              });

              return prev.map((m, i) =>
                i === targetIdx ? { ...m, segments } : m,
              );
            }

            // Edge case: no assistant message yet — create one with tool segment
            // Use the runId (which is the turnId) so subsequent stream:delta events match
            const newId = msg.runId || `assistant-${Date.now()}`;
            st.streamingMessageId = newId;
            return [
              ...prev,
              {
                id: newId,
                role: 'assistant' as const,
                content: '',
                timestamp: new Date(),
                isStreaming: true,
                segments: [{
                  type: 'tool' as const,
                  tool: {
                    callId: msg.toolCallId,
                    name: msg.toolName,
                    status: 'running' as const,
                    args: msg.arguments,
                  },
                }],
                agentId: msg.agentId,
              },
            ];
          });
          break;
        }

        case 'tool:end': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          updateSessionMessages(ch, (prev) =>
            prev.map((m) => {
              if (!m.segments) return m;
              const segIdx = m.segments.findIndex(
                (s) => s.type === 'tool' && s.tool.callId === msg.toolCallId,
              );
              if (segIdx < 0) return m;

              const segments = [...m.segments];
              const seg = segments[segIdx];
              if (seg.type !== 'tool') return m;

              segments[segIdx] = {
                type: 'tool',
                tool: {
                  ...seg.tool,
                  status: msg.error ? 'error' : 'success',
                  result: msg.result,
                  error: msg.error,
                  duration: msg.durationMs,
                },
              };

              return { ...m, segments };
            }),
          );
          break;
        }

        case 'turn:end': {
          // The agent completed a turn (e.g. after an ask_user interaction).
          // Finalize the current streaming message and reset so the next
          // stream deltas create a new message bubble.
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          const targetId = st.streamingMessageId;
          if (targetId) {
            updateSessionMessages(ch, (prev) =>
              prev.map((m) =>
                m.id === targetId ? { ...m, isStreaming: false } : m,
              ),
            );
          }
          st.streamingMessageId = null;
          break;
        }

        case 'error': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          st.isStreaming = false;
          st.agentStatus = 'idle';
          st.streamingMessageId = null;
          if (ch === activeChannelIdRef.current) {
            setIsStreaming(false);
            setAgentStatus('idle');
          }
          updateSessionMessages(ch, (prev) => [
            ...prev,
            { id: `error-${Date.now()}`, role: 'system' as const, content: `Error: ${msg.error}`, timestamp: new Date() },
          ]);
          break;
        }

        case 'run:cancelled': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const st = getSessionState(ch);
          const stats = st.pendingStats;
          st.pendingStats = null;
          st.isStreaming = false;
          st.agentStatus = 'idle';
          st.streamingMessageId = null;
          if (ch === activeChannelIdRef.current) {
            setIsStreaming(false);
            setAgentStatus('idle');
          }
          // Mark any streaming message as finalized with cancelled indicator
          updateSessionMessages(ch, (prev) =>
            prev.map((m) =>
              m.isStreaming
                ? { ...m, isStreaming: false, cancelled: true, stats: m.stats || stats || undefined }
                : m,
            ),
          );
          break;
        }

        case 'notification': {
          addToast({
            sessionId: msg.sessionId,
            agentId: msg.agentId,
            agentName: msg.agentName,
            preview: msg.preview,
            channelId: msg.channelId,
          });
          break;
        }

        case 'session:updated': {
          setSessions((prev) => {
            const exists = prev.some((s) => s.id === msg.sessionId);
            if (!exists) {
              fetchSessions();
              return prev;
            }
            return prev.map((s) =>
              s.id === msg.sessionId
                ? {
                    ...s,
                    ...(msg.title !== undefined && { title: msg.title }),
                    ...(msg.identityName !== undefined && { identityName: msg.identityName }),
                    ...(msg.identityVerified !== undefined && { identityVerified: msg.identityVerified }),
                    ...(msg.userName !== undefined && { userName: msg.userName }),
                  }
                : s,
            );
          });
          break;
        }

        case 'interaction:request': {
          const ch = resolveChannelId(msg.channelId, msg.sessionId);
          const interactionData = {
            id: msg.id,
            type: msg.interactionType,
            sessionId: msg.sessionId,
            runId: msg.runId,
            agentId: msg.agentId,
            channelId: msg.channelId,
            toolName: msg.toolName,
            toolCallId: msg.toolCallId,
            toolArguments: msg.toolArguments,
            skillId: msg.skillId,
            risk: msg.risk,
            question: msg.question,
            options: msg.options,
            allowFreeText: msg.allowFreeText,
            multiSelect: msg.multiSelect,
            reason: msg.reason,
            status: msg.status,
            requestedAt: msg.requestedAt,
            expiresAt: msg.expiresAt,
          };

          if (msg.interactionType === 'question') {
            // Replace the ask_user tool segment with an interaction segment (in-place)
            updateSessionMessages(ch, (prev) => {
              // Find the assistant message containing the ask_user tool segment by toolCallId
              for (let i = prev.length - 1; i >= 0; i--) {
                const m = prev[i];
                if (m.role !== 'assistant' || !m.segments) continue;
                const toolSegIdx = m.segments.findIndex(
                  (s) => s.type === 'tool' && s.tool?.name === 'ask_user' && s.tool?.callId === msg.toolCallId,
                );
                if (toolSegIdx >= 0) {
                  const newSegments = [...m.segments];
                  newSegments[toolSegIdx] = { type: 'interaction', interaction: interactionData };
                  return prev.map((pm, pi) => pi === i ? { ...pm, segments: newSegments } : pm);
                }
              }

              // Fallback: append interaction segment to last assistant message
              let lastAssistantIdx = -1;
              for (let i = prev.length - 1; i >= 0; i--) {
                if (prev[i].role === 'assistant') { lastAssistantIdx = i; break; }
              }
              if (lastAssistantIdx >= 0) {
                const m = prev[lastAssistantIdx];
                const newSegments = [...(m.segments || []), { type: 'interaction' as const, interaction: interactionData }];
                return prev.map((pm, pi) => pi === lastAssistantIdx ? { ...pm, segments: newSegments } : pm);
              }

              // Last resort: standalone system message
              return [
                ...prev,
                {
                  id: `interaction-${msg.id}`,
                  role: 'system' as const,
                  content: '',
                  timestamp: new Date(),
                  interaction: interactionData,
                },
              ];
            });
          } else {
            // Approval-type: standalone system message
            updateSessionMessages(ch, (prev) => [
              ...prev,
              {
                id: `interaction-${msg.id}`,
                role: 'system' as const,
                content: '',
                timestamp: new Date(),
                interaction: interactionData,
              },
            ]);
          }
          break;
        }

        case 'interaction:resolved': {
          // Update the interaction in-place (standalone, segment, or legacy inline)
          for (const [ch, st] of sessionStates.current.entries()) {
            // Check standalone interaction messages
            const standaloneIdx = st.messages.findIndex((m) => m.interaction?.id === msg.id);
            if (standaloneIdx >= 0) {
              updateSessionMessages(ch, (prev) =>
                prev.map((m) =>
                  m.interaction?.id === msg.id
                    ? { ...m, interaction: { ...m.interaction!, status: msg.status, response: msg.response } }
                    : m,
                ),
              );
              break;
            }
            // Check interaction segments within assistant messages
            const segmentMatch = st.messages.findIndex((m) =>
              m.segments?.some((s) => s.type === 'interaction' && s.interaction.id === msg.id),
            );
            if (segmentMatch >= 0) {
              updateSessionMessages(ch, (prev) =>
                prev.map((m) => {
                  if (!m.segments) return m;
                  const hasMatch = m.segments.some(
                    (s) => s.type === 'interaction' && s.interaction.id === msg.id,
                  );
                  if (!hasMatch) return m;
                  return {
                    ...m,
                    segments: m.segments.map((s) =>
                      s.type === 'interaction' && s.interaction.id === msg.id
                        ? { ...s, interaction: { ...s.interaction, status: msg.status, response: msg.response } }
                        : s,
                    ),
                  };
                }),
              );
              break;
            }
            // Legacy: check inline interactions
            const inlineIdx = st.messages.findIndex((m) => m.inlineInteraction?.id === msg.id);
            if (inlineIdx >= 0) {
              updateSessionMessages(ch, (prev) =>
                prev.map((m) =>
                  m.inlineInteraction?.id === msg.id
                    ? { ...m, inlineInteraction: { ...m.inlineInteraction!, status: msg.status, response: msg.response } }
                    : m,
                ),
              );
              break;
            }
          }
          break;
        }
      }
    });

    return unsubscribe;
  }, [onMessage, resolveChannelId, getSessionState, updateSessionMessages, addToast, fetchSessions]);

  const handleSend = useCallback(
    (content: string, attachments?: WsAttachment[]) => {
      if (!targetAgentId) {
        addToast('Select an agent first', 'warn');
        return;
      }
      const ch = activeChannelIdRef.current;
      const st = getSessionState(ch);
      st.agentStatus = 'assembling';
      st.planSteps = [];

      updateSessionMessages(ch, (prev) => [
        ...prev,
        { id: `user-${Date.now()}`, role: 'user', content, timestamp: new Date(), attachments },
      ]);
      setAgentStatus('assembling');
      setPlanSteps([]);
      // Navigate to chat if not already there
      if (!location.pathname.startsWith('/sessions') && location.pathname !== '/') {
        navigate('/');
      }
      // Pass sessionId so the server can resume existing sessions
      send(content, targetAgentId, activeSessionIdRef.current, attachments);
    },
    [send, getSessionState, updateSessionMessages, targetAgentId, navigate, location.pathname, addToast],
  );

  const handleStop = useCallback(() => {
    cancelRun(activeSessionIdRef.current);
    const ch = activeChannelIdRef.current;
    const st = getSessionState(ch);
    st.isStreaming = false;
    st.agentStatus = 'idle';
    setIsStreaming(false);
    setAgentStatus('idle');
  }, [cancelRun, getSessionState]);

  const handleNewSession = useCallback(
    (agentId?: string) => {
      const newId = `web-${Date.now()}`;
      setActiveChannelId(newId);
      setChannelId(newId);
      setActiveSessionId(undefined);
      sessionStates.current.set(newId, createSessionState());
      projectSession(newId);
      setTargetAgentId(agentId);
      navigate('/');
    },
    [setChannelId, projectSession, navigate],
  );

  // ─── Group Chat ──────────────────────────────────────────────
  const handleGroupCreated = useCallback(
    (sessionId: string, channelId: string) => {
      setShowGroupModal(false);
      // Navigate to the new group session
      setActiveChannelId(channelId);
      setChannelId(channelId);
      setActiveSessionId(sessionId);
      sessionStates.current.set(channelId, createSessionState());
      sessionIdToChannelId.current.set(sessionId, channelId);
      projectSession(channelId);
      subscribe(channelId);
      setTargetAgentId(undefined);
      fetchSessions();
      navigate(`/sessions/${sessionId}`);
    },
    [setChannelId, projectSession, subscribe, fetchSessions, navigate],
  );

  // ─── Slash Command Handler ─────────────────────────────────
  const handleCommand = useCallback(
    (commandName: string, args: string[]) => {
      // Navigate to chat if not already there
      if (!location.pathname.startsWith('/sessions') && location.pathname !== '/') {
        navigate('/');
      }

      switch (commandName) {
        case 'new': {
          handleNewSession(args[0] || undefined);
          break;
        }
        case 'agent': {
          const agentId = args[0];
          if (agentId) {
            handleNewSession(agentId);
          }
          break;
        }
        case 'clear': {
          const ch = activeChannelIdRef.current;
          const st = getSessionState(ch);
          st.messages = [];
          setMessages([]);
          break;
        }
        case 'help': {
          const ch = activeChannelIdRef.current;
          const helpLines = commands.map(
            (c) => `**/${c.name}**${c.args?.length ? ` <${c.args.map((a) => a.required ? a.name : `${a.name}?`).join('> <')}>` : ''} — ${c.description}`,
          );
          const helpText = `**Available Commands**\n\n${helpLines.join('\n')}`;
          updateSessionMessages(ch, (prev) => [
            ...prev,
            { id: `system-help-${Date.now()}`, role: 'system' as const, content: helpText, timestamp: new Date() },
          ]);
          break;
        }
        case 'status': {
          apiFetch('/api/health')
            .then((r) => r.json())
            .then((data) => {
              const ch = activeChannelIdRef.current;
              const text = `**Gateway Status**\nUptime: ${Math.round(data.uptime)}s | Sessions: ${data.sessions} | WS Clients: ${data.wsClients}`;
              updateSessionMessages(ch, (prev) => [
                ...prev,
                { id: `system-status-${Date.now()}`, role: 'system' as const, content: text, timestamp: new Date() },
              ]);
            })
            .catch(() => {
              const ch = activeChannelIdRef.current;
              updateSessionMessages(ch, (prev) => [
                ...prev,
                { id: `system-status-err-${Date.now()}`, role: 'system' as const, content: 'Failed to fetch gateway status', timestamp: new Date() },
              ]);
            });
          break;
        }
        case 'workflow': {
          const id = args[0];
          if (id) startWorkflow(id, {});
          break;
        }
        case 'debug': {
          // DebugPanel manages its own state; simulate a keyboard toggle
          // by dispatching a custom event the DebugPanel can listen for
          window.dispatchEvent(new CustomEvent('toggle-debug-panel'));
          break;
        }
        default: {
          // Unknown command — send as regular message to the agent
          const fullText = `/${commandName}${args.length ? ' ' + args.join(' ') : ''}`;
          handleSend(fullText);
        }
      }
    },
    [handleNewSession, getSessionState, updateSessionMessages, commands, startWorkflow, handleSend, navigate, location.pathname],
  );

  const handleSelectSession = useCallback(
    async (sessionId: string) => {
      const session = sessions.find((s) => s.id === sessionId);
      if (!session) return;

      const wsChannelId = session.channelId || sessionId;
      setActiveChannelId(wsChannelId);
      setChannelId(wsChannelId);
      setActiveSessionId(sessionId);
      setTargetAgentId(session.agentId);
      setSelectedAgentId(session.agentId);

      // If we already have state for this session, project it
      const existing = sessionStates.current.get(wsChannelId);
      if (existing && existing.messages.length > 0) {
        projectSession(wsChannelId);
        return;
      }

      // Try loading from transcript API
      if (!loadedSessions.current.has(sessionId)) {
        try {
          const res = await apiFetch(`/api/sessions/${sessionId}/transcript`);
          if (res.ok) {
            const transcript: TranscriptLine[] = await res.json();
            const loaded = transcriptToMessages(transcript);
            const st = getSessionState(wsChannelId);
            st.messages = loaded;
            loadedSessions.current.add(sessionId);
            projectSession(wsChannelId);
            return;
          }
        } catch {
          // Fall through to empty
        }
      }

      projectSession(wsChannelId);
    },
    [sessions, setChannelId, getSessionState, projectSession],
  );

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      // Capture current sessions before state update
      const currentSessions = sessions;
      const session = currentSessions.find((s) => s.id === sessionId);
      const deletedChannelId = session?.channelId || sessionId;

      try {
        const res = await apiFetch(`/api/sessions/${sessionId}`, { method: 'DELETE' });
        if (!res.ok) {
          addToast('Failed to delete session', 'error');
          return;
        }
      } catch {
        addToast('Failed to delete session', 'error');
        return;
      }

      // Remove parent + any child sessions (cascade)
      setSessions((prev) => prev.filter((s) => s.id !== sessionId && s.parentSessionId !== sessionId));

      // Clean up child session state
      for (const child of currentSessions.filter((s) => s.parentSessionId === sessionId)) {
        const childChannelId = child.channelId || child.id;
        sessionStates.current.delete(childChannelId);
        sessionIdToChannelId.current.delete(child.id);
        loadedSessions.current.delete(child.id);
      }

      // Clean up parent state
      sessionStates.current.delete(deletedChannelId);
      sessionIdToChannelId.current.delete(sessionId);
      loadedSessions.current.delete(sessionId);

      if (activeChannelId === deletedChannelId || activeChannelId === sessionId) {
        const newId = `web-${Date.now()}`;
        setActiveChannelId(newId);
        setChannelId(newId);
        setActiveSessionId(undefined);
        sessionStates.current.set(newId, createSessionState());
        projectSession(newId);
        setTargetAgentId(undefined);
        setSelectedAgentId(null);
        navigate('/');
      }
    },
    [sessions, activeChannelId, setChannelId, projectSession, navigate, addToast],
  );

  // Clicking an agent in sidebar: select it, start a new session targeting that agent
  const handleSelectAgent = useCallback(
    (agentId: string) => {
      setSelectedAgentId(agentId);
      handleNewSession(agentId);
    },
    [handleNewSession],
  );

  const handleInteractionResolve = useCallback(
    (id: string, decision: 'approved' | 'denied' | 'answered' | 'skipped', selectedOptions?: string[], freeText?: string) => {
      resolveInteraction(id, decision, selectedOptions, freeText);
    },
    [resolveInteraction],
  );

  const handleToastNavigate = useCallback(
    (_sessionId: string, channelId: string) => {
      const session = sessions.find((s) => s.channelId === channelId || s.id === channelId);
      if (session) {
        handleSelectSession(session.id);
        navigate(`/sessions/${session.id}`);
      }
    },
    [sessions, handleSelectSession, navigate],
  );

  const handleStartSessionWithAgent = useCallback(
    (agentId: string) => {
      handleNewSession(agentId);
    },
    [handleNewSession],
  );

  const handleAgentCreated = useCallback(
    (agentId: string) => {
      refreshAgents();
      setSelectedAgentId(agentId);
      navigate(`/agents/${agentId}`);
    },
    [refreshAgents, navigate],
  );

  const handleAgentDeleted = useCallback(
    () => {
      refreshAgents();
      setSelectedAgentId(null);
      setTargetAgentId(undefined);
      navigate('/');
    },
    [refreshAgents, navigate],
  );

  const handleWorkflowCreated = useCallback(
    (workflowId: string) => {
      refreshWorkflows();
      setSelectedWorkflowId(workflowId);
      navigate('/workflows');
    },
    [refreshWorkflows, navigate],
  );

  const handleWorkflowDeleted = useCallback(() => {
    refreshWorkflows();
    navigate('/workflows');
  }, [refreshWorkflows, navigate]);

  const handleSkillCreated = useCallback(
    (skillId: string) => {
      refreshSkills();
      setSelectedSkillId(skillId);
      navigate(`/skills/${skillId}`);
    },
    [refreshSkills, navigate],
  );

  // Resolve the name of the agent for the active session
  const activeAgentName = targetAgentId
    ? agents.find((a) => a.id === targetAgentId)?.name
    : undefined;

  // Resolve the active session object for title display
  const activeSession = sessions.find(
    (s) => s.channelId === activeChannelId || s.id === activeChannelId,
  );

  // ─── Group chat context ────────────────────────────────────
  const isGroupSession = activeSession?.isGroup === true;
  const groupAgentNames: Record<string, string> | undefined = isGroupSession && activeSession?.agentIds
    ? activeSession.agentIds.reduce<Record<string, string>>((acc, id) => {
        const agent = agents.find((a) => a.id === id);
        acc[id] = agent?.name || id;
        return acc;
      }, {})
    : undefined;

  const mentionableAgents = isGroupSession && activeSession?.agentIds
    ? activeSession.agentIds.map((id) => ({
        id,
        name: agents.find((a) => a.id === id)?.name || id,
      }))
    : [];

  const handleUpdateTitle = useCallback(
    async (title: string) => {
      if (!activeSession) return;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id ? { ...s, title: title || undefined } : s,
        ),
      );
      try {
        await apiFetch(`/api/sessions/${activeSession.id}/title`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title }),
        });
      } catch {
        // Silent
      }
    },
    [activeSession],
  );

  // ─── Chat route sync ──────────────────────────────────
  // Detect if we're on a chat route and which session
  const isChatRoute = location.pathname === '/' || location.pathname.startsWith('/sessions/');
  const chatSessionId = location.pathname.startsWith('/sessions/')
    ? location.pathname.split('/sessions/')[1]?.split('/')[0]
    : undefined;

  // Re-project session state when navigating to a chat route
  useEffect(() => {
    if (!isChatRoute) return;
    if (chatSessionId) {
      const session = sessions.find((s) => s.id === chatSessionId);
      if (session) {
        handleSelectSession(chatSessionId);
      }
    } else {
      projectSession(activeChannelIdRef.current);
    }
  }, [isChatRoute, chatSessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (needsAuth) {
    return <AuthGate onAuthenticated={() => { setNeedsAuth(false); reconnect(); refreshConfig(); capabilities.refetch(); }} />;
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <Topbar
        connectionStatus={status}
        sessionCount={sessions.length}
        activeSession={activeChannelId}
        activeSessionTitle={activeSession?.title}
        activeSessionKey={activeSession?.key}
        onReconnect={reconnect}
      />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          isCollapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
          sessions={sessions}
          activeSessionId={activeChannelId}
          onSelectSession={(sessionId) => {
            handleSelectSession(sessionId);
            navigate(`/sessions/${sessionId}`);
          }}
          onDeleteSession={handleDeleteSession}
          onNewSession={() => handleNewSession()}
          onNewGroupSession={() => setShowGroupModal(true)}
          agents={agents}
          selectedAgentId={selectedAgentId}
          onSelectAgent={handleSelectAgent}
          skills={skills}
          workflows={workflowDefs}
          workflowRuns={workflowRuns}
          usage={usage}
          presence={presenceEntries.length > 0 ? { entries: presenceEntries, counts: presenceCounts } : null}
          sandboxes={sandboxes}
          remote={remoteStatus}
          providerHealth={providerProfiles.length > 0 ? { profiles: providerProfiles, providers: providerList } : null}
          security={securityResults.length > 0 ? { results: securityResults, summary: securitySummary } : null}
          identities={identities}
          capabilities={capabilities}
        />

        <main className="relative flex flex-1 flex-col overflow-hidden">
          {/* Chat — always mounted, hidden when on non-chat routes */}
          <div className={`flex flex-1 overflow-hidden ${isChatRoute ? '' : 'hidden'}`}>
            {/* Chat column — shrinks to 50% when sandbox preview is active */}
            <div className={`flex flex-col overflow-hidden ${sandboxPreviewUrl ? 'w-1/2' : 'flex-1'}`}>
              {activeSession && (
                <SessionHeader
                  title={activeSession.title}
                  agentId={activeSession.agentId}
                  agentName={activeAgentName}
                  isGroupSession={isGroupSession}
                  groupAgentNames={groupAgentNames}
                  onUpdateTitle={handleUpdateTitle}
                />
              )}
              <ChatArea
                messages={messages}
                agentName={activeAgentName}
                operatorName={activeSession?.identityVerified ? activeSession.identityName : activeSession?.userName}
                selectedAgent={selectedAgentFull}
                agents={agents}
                isGroupSession={isGroupSession}
                agentNames={groupAgentNames}
                onQuickMessage={handleSend}
                onSelectAgent={handleSelectAgent}
                onOpenAgentInfo={(agentId) => navigate(`/agents/${agentId}`)}
                onInteractionResolve={handleInteractionResolve}
              />
              <BottomPanel
                agentStatus={agentStatus}
                agentName={activeAgentName}
                planSteps={planSteps}
                hierarchicalPlan={hierarchicalPlan}
              />
              <MessageInput
                onSend={handleSend}
                onCommand={handleCommand}
                onStop={handleStop}
                disabled={status !== 'connected'}
                isStreaming={isStreaming}
                commands={commands}
                agents={agents}
                workflows={workflowDefs}
                mentionableAgents={mentionableAgents}
              />
            </div>

            {/* Sandbox preview panel — 50% width when active */}
            {sandboxPreviewUrl && activeSandboxId && (
              <div className="w-1/2">
                <SandboxPreviewPanel
                  previewUrl={sandboxPreviewUrl}
                  files={sandboxFiles}
                  consoleOutput={sandboxConsole}
                  sandboxId={activeSandboxId}
                  onClose={closeSandbox}
                  onClearConsole={clearSandboxConsole}
                />
              </div>
            )}
          </div>

          {/* Non-chat routes — overlay when active */}
          {!isChatRoute && (
            <div className="flex flex-1 flex-col overflow-hidden">
              <Routes>
                {/* Agent routes */}
                <Route
                  path="/agents/new"
                  element={
                    <CapabilityGate service="agents" capabilities={capabilities}>
                      <CreateAgentModal
                        createAgent={createAgent}
                        onCreated={handleAgentCreated}
                        onClose={() => navigate('/')}
                      />
                    </CapabilityGate>
                  }
                />
                <Route
                  path="/agents/:agentId"
                  element={
                    <CapabilityGate service="agents" capabilities={capabilities}>
                      <AgentDetailRoute
                        getAgent={getAgent}
                        onStartSession={handleStartSessionWithAgent}
                        onOpenSettings={(agentId) => navigate(`/agents/${agentId}/settings`)}
                        onBack={() => navigate('/')}
                      />
                    </CapabilityGate>
                  }
                />
                <Route
                  path="/agents/:agentId/settings"
                  element={
                    <CapabilityGate service="agents" capabilities={capabilities}>
                      <AgentSettingsRoute
                        getAgent={getAgent}
                        updateAgent={updateAgent}
                        updatePersona={updatePersona}
                        deleteAgent={deleteAgent}
                        availableSkills={skills}
                        onBack={(agentId) => {
                          refreshAgents();
                          navigate(`/agents/${agentId}`);
                        }}
                        onDeleted={handleAgentDeleted}
                      />
                    </CapabilityGate>
                  }
                />

                {/* Skill routes */}
                <Route
                  path="/skills/new"
                  element={
                    <CapabilityGate service="agents" capabilities={capabilities}>
                      <CreateSkillModal
                        createSkill={createSkill}
                        onCreated={handleSkillCreated}
                        onClose={() => navigate('/')}
                      />
                    </CapabilityGate>
                  }
                />
                <Route
                  path="/skills/:skillId"
                  element={
                    <CapabilityGate service="agents" capabilities={capabilities}>
                      <SkillDetailRoute
                        getSkill={getSkill}
                        onOpenSettings={(skillId) => navigate(`/skills/${skillId}/settings`)}
                        onBack={() => navigate('/')}
                      />
                    </CapabilityGate>
                  }
                />
                <Route
                  path="/skills/:skillId/settings"
                  element={
                    <CapabilityGate service="agents" capabilities={capabilities}>
                      <SkillSettingsRoute
                        getSkill={getSkill}
                        updateSkill={updateSkill}
                        onBack={(skillId) => {
                          refreshSkills();
                          navigate(`/skills/${skillId}`);
                        }}
                      />
                    </CapabilityGate>
                  }
                />

                {/* Workflow routes */}
                <Route
                  path="/workflows"
                  element={
                    <CapabilityGate service="agents" capabilities={capabilities}>
                      <WorkflowPanel
                        definitions={workflowDefs}
                        runs={workflowRuns}
                        onStartWorkflow={startWorkflow}
                        onCancelRun={cancelWorkflowRun}
                        onCreateWorkflow={() => navigate('/workflows/new')}
                        onEditWorkflow={(workflowId) => navigate(`/workflows/${workflowId}/settings`)}
                        onBack={() => navigate('/')}
                      />
                    </CapabilityGate>
                  }
                />
                <Route
                  path="/workflows/new"
                  element={
                    <CapabilityGate service="agents" capabilities={capabilities}>
                      <CreateWorkflowModal
                        createWorkflow={createWorkflow}
                        agents={agents}
                        onCreated={handleWorkflowCreated}
                        onClose={() => navigate('/workflows')}
                      />
                    </CapabilityGate>
                  }
                />
                <Route
                  path="/workflows/:workflowId/settings"
                  element={
                    <CapabilityGate service="agents" capabilities={capabilities}>
                      <WorkflowSettingsRoute
                        definitions={workflowDefs}
                        agents={agents}
                        updateWorkflow={updateWorkflow}
                        deleteWorkflow={deleteWorkflow}
                        onBack={() => {
                          refreshWorkflows();
                          navigate('/workflows');
                        }}
                        onDeleted={handleWorkflowDeleted}
                      />
                    </CapabilityGate>
                  }
                />

                {/* Settings route */}
                <Route
                  path="/settings"
                  element={
                    <SystemSettings
                      config={systemConfig}
                      schema={configSchema}
                      onSave={saveConfig}
                      restartRequired={restartRequired}
                      onDismissRestart={dismissRestart}
                      onBack={() => navigate('/')}
                      loading={configLoading}
                    />
                  }
                />

                {/* Catch-all: redirect unknown routes back to chat */}
                <Route path="*" element={null} />
              </Routes>
            </div>
          )}
        </main>
      </div>

      {/* Group Chat Modal */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md border border-border bg-card shadow-2xl">
            <CreateGroupModal
              agents={agents}
              onCreated={handleGroupCreated}
              onClose={() => setShowGroupModal(false)}
            />
          </div>
        </div>
      )}

      <ToastContainer
        toasts={toasts}
        agents={agents}
        onDismiss={dismissToast}
        onNavigate={handleToastNavigate}
      />

      <DebugPanel
        activeChannelId={activeChannelId}
        activeSessionId={activeSessionId}
        onOpenWorkflows={() => navigate('/workflows')}
      />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Thin route wrappers — read URL params and pass to components
// ═══════════════════════════════════════════════════════════════

function AgentDetailRoute({ getAgent, onStartSession, onOpenSettings, onBack }: {
  getAgent: (id: string) => Promise<AgentFullInfo | null>;
  onStartSession: (agentId: string) => void;
  onOpenSettings: (agentId: string) => void;
  onBack: () => void;
}) {
  const { agentId } = useParams<{ agentId: string }>();
  if (!agentId) return null;
  return (
    <AgentPanel
      agentId={agentId}
      getAgent={getAgent}
      onStartSession={onStartSession}
      onOpenSettings={() => onOpenSettings(agentId)}
      onBack={onBack}
    />
  );
}

function AgentSettingsRoute({ getAgent, updateAgent, updatePersona, deleteAgent, availableSkills, onBack, onDeleted }: {
  getAgent: (id: string) => Promise<AgentFullInfo | null>;
  updateAgent: (id: string, update: UpdateAgentInput) => Promise<AgentInfo | null>;
  updatePersona: (id: string, soul?: string, agent?: string) => Promise<boolean>;
  deleteAgent: (id: string) => Promise<boolean>;
  availableSkills: SkillInfo[];
  onBack: (agentId: string) => void;
  onDeleted: () => void;
}) {
  const { agentId } = useParams<{ agentId: string }>();
  if (!agentId) return null;
  return (
    <AgentSettings
      agentId={agentId}
      getAgent={getAgent}
      updateAgent={updateAgent}
      updatePersona={updatePersona}
      deleteAgent={deleteAgent}
      availableSkills={availableSkills}
      onBack={() => onBack(agentId)}
      onDeleted={onDeleted}
    />
  );
}

function SkillDetailRoute({ getSkill, onOpenSettings, onBack }: {
  getSkill: (id: string) => Promise<SkillFullInfo | null>;
  onOpenSettings: (skillId: string) => void;
  onBack: () => void;
}) {
  const { skillId } = useParams<{ skillId: string }>();
  const navigate = useNavigate();
  if (!skillId) return null;
  return (
    <SkillPanel
      skillId={skillId}
      getSkill={getSkill}
      onSelectAgent={(agentId) => navigate(`/agents/${agentId}`)}
      onOpenSettings={() => onOpenSettings(skillId)}
      onBack={onBack}
    />
  );
}

function SkillSettingsRoute({ getSkill, updateSkill, onBack }: {
  getSkill: (id: string) => Promise<SkillFullInfo | null>;
  updateSkill: (id: string, input: UpdateSkillInput) => Promise<SkillInfo | null>;
  onBack: (skillId: string) => void;
}) {
  const { skillId } = useParams<{ skillId: string }>();
  if (!skillId) return null;
  return (
    <SkillSettings
      skillId={skillId}
      getSkill={getSkill}
      updateSkill={updateSkill}
      onBack={() => onBack(skillId)}
    />
  );
}

function WorkflowSettingsRoute({ definitions, agents, updateWorkflow, deleteWorkflow, onBack, onDeleted }: {
  definitions: WorkflowDefinition[];
  agents: AgentInfo[];
  updateWorkflow: (id: string, input: UpdateWorkflowInput) => Promise<WorkflowDefinition | null>;
  deleteWorkflow: (id: string) => Promise<boolean>;
  onBack: () => void;
  onDeleted: () => void;
}) {
  const { workflowId } = useParams<{ workflowId: string }>();
  if (!workflowId) return null;
  return (
    <WorkflowSettings
      workflowId={workflowId}
      definitions={definitions}
      agents={agents}
      updateWorkflow={updateWorkflow}
      deleteWorkflow={deleteWorkflow}
      onBack={onBack}
      onDeleted={onDeleted}
    />
  );
}
