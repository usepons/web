// ─── WebSocket Protocol Types ────────────────────────────────
// Matches the gateway server.ts message format

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';
export type AgentStatus = 'idle' | 'assembling' | 'inferring' | 'streaming' | 'complete';

export type PlanStepStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export interface PlanStep {
  id: string;
  label: string;
  status: PlanStepStatus;
}

// ─── Attachment Types ────────────────────────────────────────

export interface WsAttachment {
  id: string;
  type: 'image' | 'document' | 'audio' | 'video' | 'other';
  filename: string;
  mimeType: string;
  size: number;
  /** base64-encoded data for inline transport */
  data: string;
  /** data URL for local preview (not sent over WS) */
  previewUrl?: string;
}

// Outbound (client → server)
export type WsOutboundMessage =
  | { type: 'message'; channelId: string; senderId: string; senderName?: string; content: string; attachments?: WsAttachment[]; agentId?: string; sessionId?: string; metadata?: Record<string, unknown> }
  | { type: 'subscribe'; channelId: string }
  | { type: 'unsubscribe'; channelId: string }
  | { type: 'interaction:resolve'; id: string; decision: 'approved' | 'denied' | 'answered' | 'skipped'; selectedOptions?: string[]; freeText?: string }
  | { type: 'run:cancel'; channelId: string; sessionId?: string };

// Inbound (server → client)
export type WsInboundMessage =
  | { type: 'stream:delta'; content: string; sessionId?: string; runId?: string; channelId?: string; agentId?: string }
  | { type: 'stream:final'; content: string; sessionId?: string; runId?: string; channelId?: string; agentId?: string }
  | { type: 'message'; id: string; sessionId: string; content: string; format: string; streaming: boolean; channelId?: string; agentId?: string }
  | { type: 'tool:start'; toolCallId: string; toolName: string; arguments?: Record<string, unknown>; sessionId?: string; runId?: string; channelId?: string; agentId?: string }
  | { type: 'tool:end'; toolCallId: string; toolName: string; result?: unknown; error?: string; durationMs?: number; sessionId?: string; runId?: string; channelId?: string; agentId?: string }
  | { type: 'status'; status: 'assembling' | 'inferring' | 'complete'; sessionId?: string; runId?: string; channelId?: string; agentId?: string }
  | { type: 'error'; error: string; sessionId?: string; runId?: string; channelId?: string }
  | { type: 'notification'; sessionId: string; agentId: string; agentName: string; preview: string; channelId: string }
  | { type: 'session:updated'; sessionId: string; title?: string; identityName?: string; identityVerified?: boolean; userName?: string }
  | { type: 'plan:update'; steps: PlanStep[]; sessionId?: string; runId?: string; channelId?: string }
  | { type: 'run:stats'; model: string; provider: string; promptTokens: number; completionTokens: number; totalTokens: number; contextWindow: number; tokensPerSecond: number; durationMs: number; toolCalls: number; sessionId?: string; runId?: string; channelId?: string }
  | { type: 'interaction:request'; id: string; interactionType: InteractionType; sessionId: string; runId: string; agentId: string; channelId?: string; toolName?: string; toolCallId?: string; toolArguments?: Record<string, unknown>; skillId?: string; risk?: PermissionRisk; question?: string; options?: InteractionOption[]; allowFreeText?: boolean; multiSelect?: boolean; reason: string; status: InteractionStatus; requestedAt: string; expiresAt: string }
  | { type: 'interaction:resolved'; id: string; status: InteractionStatus; response?: InteractionResponse }
  | { type: 'workflow:update'; run: WorkflowRun }
  | { type: 'plan:update:v2'; plan: HierarchicalPlanData }
  | { type: 'turn:end'; turnId?: string; sessionId?: string; runId?: string; channelId?: string }
  | { type: 'usage:updated'; dailySpend: number; monthlySpend: number; dailyLimit: number; monthlyLimit: number; totalTokens: number; entries: number }
  | { type: 'run:cancelled'; sessionId?: string; runId?: string; channelId?: string; reason: string }
  | { type: 'presence:snapshot'; entries: PresenceEntry[] }
  | { type: 'presence:delta'; entries: PresenceEntry[] }
  | { type: 'sandbox:created'; scopeKey: string; containerId: string }
  | { type: 'sandbox:destroyed'; scopeKey: string }
  | { type: 'sandbox:updated'; sandboxId: string; status: string; files?: string[]; previewUrl?: string; channelId?: string; agentId?: string }
  | { type: 'sandbox:preview'; sandboxId: string; previewUrl: string; channelId?: string; agentId?: string }
  | { type: 'sandbox:output'; sandboxId: string; stream: 'stdout' | 'stderr'; data: string; channelId?: string; agentId?: string }
  | { type: 'remote:connected'; method: string; url?: string }
  | { type: 'remote:disconnected'; method: string }
  | { type: 'remote:error'; method: string; error: string }
  | { type: 'config:updated'; sections: string[]; requiresRestart: string[] }
  | { type: 'failover:attempt'; providerId: string; profileId: string; reason?: string }
  | { type: 'failover:exhausted'; providerId: string; reason?: string }
  | { type: 'failover:profile_health'; profileId: string; status: string }
  | { type: 'identity:linked'; canonicalId: string; senderId: string }
  | { type: 'identity:unlinked'; canonicalId: string; senderId: string };

// ─── Chat UI Types ──────────────────────────────────────────

export type MessageRole = 'user' | 'assistant' | 'system';

export interface RunStats {
  model: string;
  provider: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  contextWindow: number;
  tokensPerSecond: number;
  durationMs: number;
  toolCalls: number;
}

// ─── Segment Types (for assistant turn grouping) ──────────

export interface ToolCallSegment {
  callId: string;
  name: string;
  status: 'running' | 'success' | 'error';
  args?: Record<string, unknown>;
  result?: unknown;
  error?: string;
  duration?: number;
}

export type MessageSegment =
  | { type: 'text'; content: string }
  | { type: 'tool'; tool: ToolCallSegment }
  | { type: 'interaction'; interaction: InteractionRequestData };

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
  stats?: RunStats;
  interaction?: InteractionRequestData;
  /** Ordered segments for assistant messages (text and tool calls interleaved) */
  segments?: MessageSegment[];
  /** Inline question interaction attached to this assistant message */
  inlineInteraction?: InteractionRequestData;
  /** File attachments on user messages */
  attachments?: WsAttachment[];
  /** Whether this message was interrupted/cancelled by the user */
  cancelled?: boolean;
  /** Agent ID for group chat attribution */
  agentId?: string;
}

// ─── Transcript Types (from API) ────────────────────────────

export interface TranscriptLine {
  timestamp: string;
  type: 'user' | 'assistant' | 'tool_call' | 'tool_result' | 'system' | 'interaction';
  content: string;
  metadata?: Record<string, unknown>;
  /** Groups all lines belonging to a single agent run / user request */
  conversationId?: string;
  /** Agent ID that produced this line (for group chat attribution) */
  agentId?: string;
}

// ─── API Types ──────────────────────────────────────────────

export interface HealthResponse {
  status: string;
  uptime: number;
  sessions: number;
  wsClients: number;
}

export type ModuleStatus = 'starting' | 'ready' | 'restarting' | 'stopped' | 'crashed';

export interface ModuleInfo {
  id: string;
  status: ModuleStatus;
  provides: string[];
}

export interface UsageData {
  dailySpend: number;
  monthlySpend: number;
  dailyLimit: number;
  monthlyLimit: number;
  totalTokens: number;
  entries: number;
}

export interface SessionInfo {
  id: string;
  agentId: string;
  title?: string;
  status: string;
  messageCount: number;
  tokenCount: number;
  createdAt: string;
  lastActivityAt: string;
  channelId?: string;
  parentSessionId?: string;
  key?: string;
  identityName?: string;
  identityVerified?: boolean;
  userName?: string;
  isGroup?: boolean;
  agentIds?: string[];
}

// ─── Permission Types ────────────────────────────────────────

export type PermissionRisk = 'low' | 'medium' | 'high';

export interface PermissionScopeDefinition {
  scope: string;
  namespace: string;
  action: string;
  description: string;
  risk: PermissionRisk;
  registeredBy: string;
}

export interface AgentPermissionGrant {
  scope: string;
  granted: boolean;
  constraints?: Record<string, unknown>;
}

export interface AgentPermissionConfig {
  grants: AgentPermissionGrant[];
  skillOverrides: Record<string, AgentPermissionGrant[]>;
  maxSubAgents: number;
  allowedSkills: string[];
  deniedSkills: string[];
}

// ─── Agent Types ─────────────────────────────────────────────

export interface AgentModelConfig {
  provider: string;
  model: string;
  maxTokens: number;
  temperature: number;
}

export interface AgentInfo {
  id: string;
  name: string;
  skills: string[];
  permissionConfig: AgentPermissionConfig;
  model: AgentModelConfig;
  source: 'config' | 'runtime' | 'merged';
  icon?: string;
  color?: string;
  quickMessages?: string[];
}

export interface AgentFullInfo extends AgentInfo {
  soul: string;
  agent: string;
  bootstrapping: boolean;
}

export interface CreateAgentInput {
  id: string;
  name: string;
  soul: string;
  agent: string;
  skills?: string[];
  permissionConfig?: Partial<AgentPermissionConfig>;
  model?: Partial<AgentModelConfig>;
  icon?: string;
  color?: string;
  quickMessages?: string[];
}

export interface UpdateAgentInput {
  name?: string;
  skills?: string[];
  permissionConfig?: Partial<AgentPermissionConfig>;
  model?: Partial<AgentModelConfig>;
  icon?: string;
  color?: string;
  quickMessages?: string[];
}

// ─── Skill Types ─────────────────────────────────────────────

export interface SkillToolInfo {
  name: string;
  description: string;
  confirmBefore: boolean;
}

export interface SkillPermissionScope {
  scope: string;
  description: string;
  risk?: PermissionRisk;
}

export interface SkillInfo {
  id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  permissions: string[];
  permissionScopes?: SkillPermissionScope[];
  tools: SkillToolInfo[];
  triggers: string[];
}

export interface SkillFullInfo extends SkillInfo {
  systemPrompt: string;
  handlerCode?: string;
  agents: { id: string; name: string }[];
}

export interface CreateSkillInput {
  id: string;
  name: string;
  description: string;
  version?: string;
  author?: string;
  permissions: string[];
  triggers: string[];
  systemPrompt: string;
  handlerCode?: string;
}

export interface UpdateSkillInput {
  name?: string;
  description?: string;
  version?: string;
  author?: string;
  permissions?: string[];
  triggers?: string[];
  systemPrompt?: string;
  handlerCode?: string;
}

// ─── Interaction Types (Approvals + Questions) ───────────────

export type InteractionType = 'approval' | 'question';
export type InteractionStatus = 'pending' | 'resolved' | 'expired';

export interface InteractionOption {
  id: string;
  label: string;
  description?: string;
  style?: 'default' | 'danger' | 'success';
}

export interface InteractionResponse {
  decision: 'approved' | 'denied' | 'answered' | 'skipped';
  selectedOptions?: string[];
  freeText?: string;
  respondedBy?: string;
}

export interface InteractionRequestData {
  id: string;
  type: InteractionType;
  sessionId: string;
  runId: string;
  agentId: string;
  channelId?: string;
  toolName?: string;
  toolCallId?: string;
  toolArguments?: Record<string, unknown>;
  skillId?: string;
  risk?: PermissionRisk;
  question?: string;
  options?: InteractionOption[];
  allowFreeText?: boolean;
  multiSelect?: boolean;
  reason: string;
  status: InteractionStatus;
  requestedAt: string;
  expiresAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  response?: InteractionResponse;
}

// ─── Workflow Types ──────────────────────────────────────────

export interface WorkflowInput {
  name: string;
  type: 'string' | 'number' | 'boolean';
  required?: boolean;
  default?: unknown;
}

export interface WorkflowStepDefinition {
  agent: string;
  task: string;
  dependsOn?: string[];
  timeout?: number;
  optional?: boolean;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description?: string;
  version?: string;
  inputs: WorkflowInput[];
  steps: Record<string, WorkflowStepDefinition>;
}

export type WorkflowRunStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export type WorkflowStepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

export interface WorkflowStepState {
  status: WorkflowStepStatus;
  sessionId?: string;
  output?: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  inputs: Record<string, unknown>;
  status: WorkflowRunStatus;
  steps: Record<string, WorkflowStepState>;
  startedAt: string;
  completedAt?: string;
  error?: string;
  triggeredBy?: string;
}

export interface CreateWorkflowInput {
  id: string;
  name: string;
  description?: string;
  version?: string;
  inputs: WorkflowInput[];
  steps: Record<string, WorkflowStepDefinition>;
}

export interface UpdateWorkflowInput {
  name?: string;
  description?: string;
  version?: string;
  inputs?: WorkflowInput[];
  steps?: Record<string, WorkflowStepDefinition>;
}

// ─── Hierarchical Plan Types ────────────────────────────────

export type PlanStepStatusV2 =
  | 'pending' | 'ready' | 'in_progress'
  | 'awaiting_approval' | 'delegated'
  | 'completed' | 'failed' | 'skipped';

export type HierarchicalPlanStatus =
  | 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface PlanStepV2Data {
  id: string;
  label: string;
  description?: string;
  status: PlanStepStatusV2;
  parentId?: string;
  children?: string[];
  dependsOn?: string[];
  delegation?: {
    agentId: string;
    subAgentSessionId?: string;
    task?: string;
    dispatched?: boolean;
  };
  approval?: {
    required: boolean;
    reason?: string;
    interactionId?: string;
  };
  metrics?: {
    startedAt?: string;
    completedAt?: string;
    durationMs?: number;
    promptTokens?: number;
    completionTokens?: number;
    toolCalls?: number;
  };
  output?: string;
  error?: string;
}

export interface HierarchicalPlanData {
  id: string;
  sessionId: string;
  runId: string;
  agentId: string;
  title: string;
  userRequest: string;
  status: HierarchicalPlanStatus;
  steps: Record<string, PlanStepV2Data>;
  rootStepIds: string[];
  metrics: {
    createdAt: string;
    startedAt?: string;
    completedAt?: string;
    totalDurationMs?: number;
    totalPromptTokens: number;
    totalCompletionTokens: number;
    totalToolCalls: number;
    stepsCompleted: number;
    stepsFailed: number;
    stepsTotal: number;
  };
  version: number;
}

// ─── Slash Command Types ─────────────────────────────────────

export interface SlashCommandArgument {
  name: string;
  description: string;
  required: boolean;
  /** Static choices for autocomplete */
  choices?: string[];
  /** Dynamic autocomplete source: 'agents' | 'workflows' | 'sessions' */
  autocompleteSource?: string;
}

export interface SlashCommandDefinition {
  /** Command name without the leading slash, e.g. 'new', 'agent' */
  name: string;
  /** Short description shown in the palette */
  description: string;
  /** Arguments the command accepts */
  args?: SlashCommandArgument[];
  /** Source: 'builtin' for web-hardcoded, 'module' for server-registered */
  source: 'builtin' | 'module';
  /** Module ID if source is 'module' */
  moduleId?: string;
  /** Category for grouping in the palette */
  category?: 'session' | 'navigation' | 'system' | 'module';
}

// ─── Presence Types ─────────────────────────────────────────

export type PresenceStatus = 'online' | 'idle' | 'away';

export interface PresenceEntry {
  clientId: string;
  clientType: 'web' | 'api' | 'channel' | 'unknown';
  agentId?: string;
  sessionId?: string;
  channelId?: string;
  status: PresenceStatus;
  connectedAt: string;
  lastActivityAt: string;
  metadata?: Record<string, unknown>;
}

// ─── Sandbox Types ──────────────────────────────────────────

export interface SandboxInfo {
  id: string;
  agentId: string;
  sessionId: string;
  label?: string;
  status: 'created' | 'running' | 'stopped' | 'destroyed';
  previewUrl?: string;
  files: string[];
  createdAt: string;
  lastActiveAt: string;
}

// ─── Remote Access Types ────────────────────────────────────

export interface TailscaleStatus {
  available: boolean;
  ip?: string;
  hostname?: string;
  tailnet?: string;
  serving?: boolean;
  funnelActive?: boolean;
  url?: string;
}

export interface SSHTunnelStatus {
  active: boolean;
  host?: string;
  remotePort?: number;
  localPort?: number;
  reconnects?: number;
}

export interface BonjourStatus {
  advertising: boolean;
  serviceName?: string;
  port?: number;
}

export interface RemoteStatus {
  tailscale?: TailscaleStatus;
  ssh?: SSHTunnelStatus;
  bonjour?: BonjourStatus;
}

// ─── Config Types ───────────────────────────────────────────

export interface ConfigFieldMeta {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'select';
  description?: string;
  requiresRestart: boolean;
  sensitive: boolean;
  options?: string[];
  default?: unknown;
}

export type ConfigSchema = Record<string, Record<string, ConfigFieldMeta>>;

export interface ConfigUpdateResult {
  applied: string[];
  requiresRestart: string[];
  persisted: boolean;
}

// ─── Provider Health Types ───────────────────────────────────

export interface ProviderHealthProfile {
  id: string;
  providerId: string;
  status: 'healthy' | 'cooldown' | 'failed';
  cooldownUntil?: number;
  failCount: number;
  lastUsed?: number;
}

// ─── Security Audit Types ───────────────────────────────────

export interface SecurityAuditResult {
  id: string;
  category: string;
  status: 'pass' | 'warn' | 'fail' | 'info';
  detail: string;
}

// ─── Identity Link Types ────────────────────────────────────

export interface IdentityLink {
  canonicalId: string;
  displayName: string;
  linkedSenders: Array<{
    senderId: string;
    channelType: string;
    linkedAt: string;
    linkedBy: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

// ─── Toast Types ──────────────────────────────────────────────

export interface ToastData {
  id: string;
  sessionId: string;
  agentId: string;
  agentName: string;
  preview: string;
  channelId: string;
  createdAt: number;
}
