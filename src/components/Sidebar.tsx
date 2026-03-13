import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { apiFetch } from '@/lib/api';
import {
  Bot,
  Wrench,
  Activity,
  Users,
  ChevronDown,
  ChevronRight,
  Globe,
  Terminal,
  FileCode,
  Code,
  Github,
  Layout,
  FileText,
  BarChart3,
  Clock,
  Plus,
  MessageSquare,
  Info,
  X,
  GitBranch,
  DollarSign,
  Box,
  Wifi,
  Eye,
  Radio,
  Server,
  Shield,
  Settings,
} from 'lucide-react';
import { AgentIconRenderer } from './AgentIconRenderer';
import type { HealthResponse, SessionInfo, AgentInfo, SkillInfo, WorkflowDefinition, WorkflowRun, UsageData, PresenceEntry, SandboxInfo, RemoteStatus, ProviderHealthProfile, SecurityAuditResult, IdentityLink } from '@/lib/types';
import type { Capabilities } from '@/hooks/useCapabilities';

interface PresenceData {
  entries: PresenceEntry[];
  counts: { online: number; idle: number; away: number; total: number };
}

interface ProviderHealthData {
  profiles: ProviderHealthProfile[];
  providers: string[];
}

interface SecurityData {
  results: SecurityAuditResult[];
  summary: { pass: number; warn: number; fail: number; info: number };
}

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
  sessions: SessionInfo[];
  activeSessionId: string;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onNewSession: () => void;
  onNewGroupSession?: () => void;
  agents: AgentInfo[];
  selectedAgentId: string | null;
  onSelectAgent: (agentId: string) => void;
  skills: SkillInfo[];
  workflows?: WorkflowDefinition[];
  workflowRuns?: WorkflowRun[];
  usage?: UsageData | null;
  presence?: PresenceData | null;
  sandboxes?: SandboxInfo[];
  remote?: RemoteStatus | null;
  providerHealth?: ProviderHealthData | null;
  security?: SecurityData | null;
  identities?: IdentityLink[];
  capabilities?: Capabilities;
}

const SKILL_ICONS: Record<string, typeof Wrench> = {
  filesystem: FileCode,
  shell: Terminal,
  'code-gen': Code,
  github: Github,
  browser: Globe,
  linear: Layout,
  content: FileText,
  seo: BarChart3,
  cron: Clock,
};

function formatTimeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function formatCooldown(cooldownUntil: number): string {
  const remaining = Math.max(0, cooldownUntil - Date.now());
  if (remaining <= 0) return 'expired';
  const secs = Math.ceil(remaining / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.ceil(secs / 60);
  return `${mins}m`;
}

export function Sidebar({
  isCollapsed,
  onToggle,
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  onNewSession,
  onNewGroupSession,
  agents,
  selectedAgentId,
  onSelectAgent,
  skills,
  workflows,
  workflowRuns,
  usage,
  presence,
  sandboxes,
  remote,
  providerHealth,
  security,
  identities,
  capabilities,
}: SidebarProps) {
  const navigate = useNavigate();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(['sessions']),
  );

  useEffect(() => {
    const fetchHealth = async () => {
      try {
        const res = await apiFetch('/api/health');
        if (res.ok) setHealth(await res.json());
      } catch {
        // Silent — sidebar is non-critical
      }
    };
    fetchHealth();
    const interval = setInterval(fetchHealth, 10000);
    return () => clearInterval(interval);
  }, []);

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  };

  // Capability-driven visibility helpers
  const sectionVisible = (service: string): boolean => {
    if (!capabilities || capabilities.loading) return true; // Show all while loading
    return capabilities.hasService(service);
  };

  const sectionReady = (service: string): boolean => {
    if (!capabilities || capabilities.loading) return true;
    return capabilities.isReady(service);
  };

  const degradedClass = (service: string): string => {
    return sectionReady(service) ? '' : 'opacity-50 pointer-events-none';
  };

  const degradedDot = (service: string): React.ReactNode => {
    if (!capabilities || capabilities.loading) return null;
    if (!capabilities.hasService(service)) return null;
    if (capabilities.isReady(service)) return null;
    return <span className="inline-block h-1.5 w-1.5 rounded-full bg-yellow-400 animate-pulse" title="Module loading..." />;
  };

  if (isCollapsed) {
    return (
      <aside className="flex w-12 flex-col items-center border-r border-border bg-card py-4">
        <button
          onClick={onToggle}
          className="mb-4 text-muted-foreground transition-colors hover:text-foreground"
          title="Expand sidebar"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="flex flex-col items-center gap-3">
          {sectionVisible('sessionManager') && <MessageSquare className="h-4 w-4 text-accent" />}
          {sectionVisible('agentManager') && <Bot className="h-4 w-4 text-muted-foreground" />}
          {sectionVisible('agentManager') && <Wrench className="h-4 w-4 text-muted-foreground" />}
          {sectionVisible('agentManager') && workflows && workflows.length > 0 && (
            <button onClick={() => navigate('/workflows')} title="Workflows">
              <GitBranch className="h-4 w-4 text-muted-foreground hover:text-accent transition-colors" />
            </button>
          )}
          <Activity className="h-4 w-4 text-muted-foreground" />
          {sectionVisible('model-router') && <Server className="h-4 w-4 text-muted-foreground" />}
          <Shield className="h-4 w-4 text-muted-foreground" />
          <Eye className="h-4 w-4 text-muted-foreground" />
          <Radio className="h-4 w-4 text-muted-foreground" />
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex w-56 flex-col border-r border-border bg-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          System Panel
        </span>
        <button
          onClick={onToggle}
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronDown className="h-3 w-3 rotate-90" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Sessions */}
        {sectionVisible('sessionManager') && <div className={`border-b border-border ${degradedClass('sessionManager')}`}>
          <div className="flex items-center justify-between px-3 py-2">
            <button
              onClick={() => toggleSection('sessions')}
              className="flex items-center gap-2 text-left"
            >
              <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <MessageSquare className="h-3 w-3" />
                Sessions {degradedDot('sessionManager')}
                {sessions.length > 0 && (
                  <span className="text-accent">{sessions.length}</span>
                )}
              </span>
              <ChevronDown
                className={`h-3 w-3 text-muted-foreground transition-transform ${
                  expandedSections.has('sessions') ? '' : '-rotate-90'
                }`}
              />
            </button>
            <div className="flex items-center gap-1.5">
              {onNewGroupSession && (
                <button
                  onClick={onNewGroupSession}
                  className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground transition-colors hover:text-accent"
                  title="New group chat"
                >
                  <Users className="h-3 w-3" />
                </button>
              )}
              <button
                onClick={onNewSession}
                className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-accent transition-colors hover:text-foreground"
                title="New session"
              >
                <Plus className="h-3 w-3" />
                NEW
              </button>
            </div>
          </div>
          {expandedSections.has('sessions') && (
            <div className="px-2 pb-2">
              {sessions.length === 0 ? (
                <div className="px-2 py-1.5 font-mono text-[10px] text-muted-foreground">
                  No active sessions
                </div>
              ) : (
                (() => {
                  const parentSessions = sessions.filter((s) => !s.parentSessionId);
                  const childrenByParent = new Map<string, SessionInfo[]>();
                  for (const s of sessions) {
                    if (s.parentSessionId) {
                      const arr = childrenByParent.get(s.parentSessionId) || [];
                      arr.push(s);
                      childrenByParent.set(s.parentSessionId, arr);
                    }
                  }

                  return parentSessions.map((session) => {
                    const children = childrenByParent.get(session.id) || [];
                    const hasChildren = children.length > 0;
                    const isActive = activeSessionId === session.id || activeSessionId === session.channelId;

                    return (
                      <div key={session.id}>
                        <div
                          className={`group/session flex items-center justify-between px-2 py-1.5 transition-colors hover:bg-secondary/50 ${
                            isActive ? 'bg-accent/10 border-l-2 border-accent' : ''
                          }`}
                        >
                          <button
                            onClick={() => onSelectSession(session.id)}
                            className="flex flex-1 items-center justify-between min-w-0 text-left"
                          >
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-1.5">
                                {session.isGroup ? (
                                  <Users className="h-3 w-3 text-accent shrink-0" />
                                ) : (
                                  <span
                                    className={`inline-block h-1.5 w-1.5 rounded-full shrink-0 ${
                                      session.status === 'active' ? 'bg-green-400' : 'bg-muted-foreground'
                                    }`}
                                  />
                                )}
                                <span className="font-mono text-[10px] text-secondary-foreground truncate">
                                  {session.title ?? (session.isGroup ? 'Group Chat' : 'Untitled Session')}
                                </span>
                                {session.isGroup && session.agentIds && (
                                  <span className="font-mono text-[8px] text-accent/70 shrink-0">
                                    {session.agentIds.length}
                                  </span>
                                )}
                                {hasChildren && (
                                  <span title={`${children.length} sub-agent session${children.length > 1 ? 's' : ''}`}>
                                    <GitBranch className="h-2.5 w-2.5 text-muted-foreground shrink-0" />
                                  </span>
                                )}
                              </div>
                              {session.agentId && !session.isGroup && (
                                <span className="font-mono text-[9px] text-muted-foreground pl-3 truncate" title={session.agentId}>
                                  {session.agentId}
                                </span>
                              )}
                              {session.isGroup && session.agentIds && (
                                <span className="font-mono text-[9px] text-muted-foreground pl-3 truncate" title={session.agentIds.join(', ')}>
                                  {session.agentIds.join(', ')}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[9px] text-muted-foreground shrink-0">
                              {formatTimeAgo(session.lastActivityAt)}
                            </span>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSession(session.id);
                            }}
                            className="ml-1 opacity-0 group-hover/session:opacity-100 text-muted-foreground hover:text-red-400 transition-all shrink-0"
                            title="Delete session"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>

                        {children.map((child) => {
                          const childAgent = agents.find((a) => a.id === child.agentId);
                          const isChildActive = activeSessionId === child.id || activeSessionId === child.channelId;

                          return (
                            <div
                              key={child.id}
                              className={`group/session flex items-center justify-between pl-5 pr-2 py-1 transition-colors hover:bg-secondary/50 ${
                                isChildActive ? 'bg-accent/10 border-l-2 border-accent' : ''
                              }`}
                            >
                              <button
                                onClick={() => onSelectSession(child.id)}
                                className="flex flex-1 items-center justify-between min-w-0 text-left"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-muted-foreground/40 font-mono text-[9px] shrink-0">└</span>
                                  <AgentIconRenderer agent={childAgent || {}} className="h-2.5 w-2.5 shrink-0" />
                                  <span className="font-mono text-[9px] text-muted-foreground truncate" title={child.title || child.agentId}>
                                    {child.title || child.agentId}
                                  </span>
                                  <span
                                    className={`inline-block h-1 w-1 rounded-full shrink-0 ${
                                      child.status === 'active' ? 'bg-green-400' : child.status === 'closed' ? 'bg-muted-foreground/40' : 'bg-yellow-400'
                                    }`}
                                  />
                                </div>
                                <span className="font-mono text-[8px] text-muted-foreground/60 shrink-0">
                                  {formatTimeAgo(child.lastActivityAt)}
                                </span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteSession(child.id);
                                }}
                                className="ml-1 opacity-0 group-hover/session:opacity-100 text-muted-foreground hover:text-red-400 transition-all shrink-0"
                                title="Delete session"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  });
                })()
              )}
            </div>
          )}
        </div>}

        {/* Agents */}
        {sectionVisible('agentManager') && <div className={`border-b border-border ${degradedClass('agentManager')}`}>
          <div className="flex items-center justify-between px-3 py-2">
            <button
              onClick={() => toggleSection('agents')}
              className="flex items-center gap-2 text-left"
            >
              <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <Users className="h-3 w-3" />
                Agents {degradedDot('agentManager')}
                {agents.length > 0 && (
                  <span className="text-accent">{agents.length}</span>
                )}
              </span>
              <ChevronDown
                className={`h-3 w-3 text-muted-foreground transition-transform ${
                  expandedSections.has('agents') ? '' : '-rotate-90'
                }`}
              />
            </button>
            <button
              onClick={() => navigate('/agents/new')}
              className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-accent transition-colors hover:text-foreground"
              title="Create new agent"
            >
              <Plus className="h-3 w-3" />
              NEW
            </button>
          </div>
          {expandedSections.has('agents') && (
            <div className="px-2 pb-2">
              {agents.map((agent) => {
                const isSelected = selectedAgentId === agent.id;
                return (
                  <div
                    key={agent.id}
                    className={`group flex items-center justify-between px-2 py-1.5 transition-colors cursor-pointer hover:bg-secondary/50 ${
                      isSelected ? 'bg-accent/10 border-l-2 border-accent' : ''
                    }`}
                  >
                    <button
                      onClick={() => onSelectAgent(agent.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      <AgentIconRenderer agent={agent} className="h-3.5 w-3.5 shrink-0" colorOverride={isSelected ? 'var(--accent)' : undefined} />
                      <span className={`font-mono text-[11px] truncate ${isSelected ? 'text-foreground' : 'text-secondary-foreground'}`}>
                        {agent.name}
                      </span>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/agents/${agent.id}`);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-all shrink-0"
                      title="Agent info"
                    >
                      <Info className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>}

        {/* Identities */}
        {sectionVisible('agentManager') && <div className={`border-b border-border ${degradedClass('agentManager')}`}>
          <button
            onClick={() => toggleSection('identities')}
            className="flex w-full items-center justify-between px-3 py-2 text-left"
          >
            <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <Radio className="h-3 w-3" />
              Identities {degradedDot('agentManager')}
              {identities && identities.length > 0 && (
                <span className="text-accent">{identities.length}</span>
              )}
            </span>
            <ChevronDown
              className={`h-3 w-3 text-muted-foreground transition-transform ${
                expandedSections.has('identities') ? '' : '-rotate-90'
              }`}
            />
          </button>
          {expandedSections.has('identities') && (
            <div className="px-3 pb-3">
              {!identities || identities.length === 0 ? (
                <div className="font-mono text-[10px] text-muted-foreground">
                  No linked identities
                </div>
              ) : (
                <div className="space-y-1.5">
                  {identities.map((identity) => {
                    const isExpanded = expandedSections.has(`identity:${identity.canonicalId}`);
                    return (
                      <div key={identity.canonicalId}>
                        <button
                          onClick={() => toggleSection(`identity:${identity.canonicalId}`)}
                          className="flex w-full items-center justify-between py-0.5 text-left"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <ChevronDown
                              className={`h-2.5 w-2.5 text-muted-foreground transition-transform shrink-0 ${
                                isExpanded ? '' : '-rotate-90'
                              }`}
                            />
                            <span className="font-mono text-[10px] text-secondary-foreground truncate">
                              {identity.displayName}
                            </span>
                          </div>
                          <span className="font-mono text-[9px] text-accent shrink-0">
                            {identity.linkedSenders.length}
                          </span>
                        </button>
                        {isExpanded && (
                          <div className="ml-4 mt-0.5 space-y-0.5">
                            {identity.linkedSenders.map((sender) => (
                              <div key={sender.senderId} className="flex items-center justify-between">
                                <span className="font-mono text-[9px] text-muted-foreground truncate max-w-[100px]">
                                  {sender.senderId}
                                </span>
                                <span className="font-mono text-[8px] text-accent/70 shrink-0 uppercase">
                                  {sender.channelType}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {/* Placeholder link label */}
                  <div className="mt-1 font-mono text-[9px] text-muted-foreground">
                    + Link
                  </div>
                </div>
              )}
            </div>
          )}
        </div>}

        {/* Skills */}
        {sectionVisible('agentManager') && <div className={`border-b border-border ${degradedClass('agentManager')}`}>
          <div className="flex items-center justify-between px-3 py-2">
            <button
              onClick={() => toggleSection('skills')}
              className="flex items-center gap-2 text-left"
            >
              <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <Wrench className="h-3 w-3" />
                Skills {degradedDot('agentManager')}
                {skills.length > 0 && (
                  <span className="text-accent">
                    {skills.reduce((sum, s) => sum + s.tools.length, 0)}
                  </span>
                )}
              </span>
              <ChevronDown
                className={`h-3 w-3 text-muted-foreground transition-transform ${
                  expandedSections.has('skills') ? '' : '-rotate-90'
                }`}
              />
            </button>
            <button
              onClick={() => navigate('/skills/new')}
              className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-accent transition-colors hover:text-foreground"
              title="Create new skill"
            >
              <Plus className="h-3 w-3" />
              NEW
            </button>
          </div>
          {expandedSections.has('skills') && (
            <div className="px-2 pb-2">
              {skills.length === 0 ? (
                <div className="px-2 py-1.5 font-mono text-[10px] text-muted-foreground">
                  No skills loaded
                </div>
              ) : (
                skills.map((skill) => {
                  const SkillIcon = SKILL_ICONS[skill.id] || Wrench;
                  return (
                    <button
                      key={skill.id}
                      onClick={() => navigate(`/skills/${skill.id}`)}
                      className="group flex w-full items-center justify-between px-2 py-1.5 text-left transition-colors hover:bg-secondary/50"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <SkillIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-accent transition-colors" />
                        <span className="font-mono text-[11px] text-secondary-foreground truncate group-hover:text-foreground transition-colors">
                          {skill.name}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                        {skill.tools.length}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>}

        {/* Workflows */}
        {sectionVisible('agentManager') && <div className={`border-b border-border ${degradedClass('agentManager')}`}>
          <div className="flex items-center justify-between px-3 py-2">
            <button
              onClick={() => toggleSection('workflows')}
              className="flex items-center gap-2 text-left"
            >
              <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <GitBranch className="h-3 w-3" />
                Workflows {degradedDot('agentManager')}
                {workflows && workflows.length > 0 && (
                  <span className="text-accent">{workflows.length}</span>
                )}
              </span>
              <ChevronDown
                className={`h-3 w-3 text-muted-foreground transition-transform ${
                  expandedSections.has('workflows') ? '' : '-rotate-90'
                }`}
              />
            </button>
            <div className="flex items-center gap-2">
              {workflowRuns && workflowRuns.filter(r => r.status === 'running').length > 0 && (
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" title="Running" />
              )}
              <button
                onClick={() => navigate('/workflows/new')}
                className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-accent transition-colors hover:text-foreground"
                title="Create new workflow"
              >
                <Plus className="h-3 w-3" />
                NEW
              </button>
            </div>
          </div>
          {expandedSections.has('workflows') && (
            <div className="px-2 pb-2">
              {!workflows || workflows.length === 0 ? (
                <div className="px-2 py-1.5 font-mono text-[10px] text-muted-foreground">
                  No workflows defined
                </div>
              ) : (
                <>
                  {workflows.map((wf) => {
                    const activeRuns = workflowRuns?.filter(r => r.workflowId === wf.id && r.status === 'running') || [];
                    return (
                      <button
                        key={wf.id}
                        onClick={() => navigate('/workflows')}
                        className="group flex w-full items-center justify-between px-2 py-1.5 text-left transition-colors hover:bg-secondary/50"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GitBranch className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-accent transition-colors" />
                          <span className="font-mono text-[11px] text-secondary-foreground truncate group-hover:text-foreground transition-colors">
                            {wf.name}
                          </span>
                          {activeRuns.length > 0 && (
                            <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse shrink-0" />
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                          {Object.keys(wf.steps).length}
                        </span>
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          )}
        </div>}

        {/* Usage */}
        {sectionVisible('cost-tracker') && <div className={`border-b border-border ${degradedClass('cost-tracker')}`}>
          <button
            onClick={() => toggleSection('usage')}
            className="flex w-full items-center justify-between px-3 py-2 text-left"
          >
            <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <DollarSign className="h-3 w-3" />
              Usage {degradedDot('cost-tracker')}
            </span>
            <ChevronDown
              className={`h-3 w-3 text-muted-foreground transition-transform ${
                expandedSections.has('usage') ? '' : '-rotate-90'
              }`}
            />
          </button>
          {expandedSections.has('usage') && usage && (
            <div className="px-3 pb-3">
              <div className="space-y-2">
                {/* Daily spend */}
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-muted-foreground">DAILY</span>
                    <span className={`font-mono text-[10px] ${
                      usage.dailySpend / usage.dailyLimit > 0.9 ? 'text-red-400' :
                      usage.dailySpend / usage.dailyLimit > 0.7 ? 'text-yellow-400' :
                      'text-green-400'
                    }`}>
                      ${usage.dailySpend.toFixed(2)} / ${usage.dailyLimit.toFixed(0)}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1 rounded-full bg-secondary">
                    <div
                      className={`h-full rounded-full transition-all ${
                        usage.dailySpend / usage.dailyLimit > 0.9 ? 'bg-red-400' :
                        usage.dailySpend / usage.dailyLimit > 0.7 ? 'bg-yellow-400' :
                        'bg-green-400'
                      }`}
                      style={{ width: `${Math.min(100, (usage.dailySpend / usage.dailyLimit) * 100)}%` }}
                    />
                  </div>
                </div>
                {/* Monthly spend */}
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-muted-foreground">MONTHLY</span>
                    <span className={`font-mono text-[10px] ${
                      usage.monthlySpend / usage.monthlyLimit > 0.9 ? 'text-red-400' :
                      usage.monthlySpend / usage.monthlyLimit > 0.7 ? 'text-yellow-400' :
                      'text-green-400'
                    }`}>
                      ${usage.monthlySpend.toFixed(2)} / ${usage.monthlyLimit.toFixed(0)}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1 rounded-full bg-secondary">
                    <div
                      className={`h-full rounded-full transition-all ${
                        usage.monthlySpend / usage.monthlyLimit > 0.9 ? 'bg-red-400' :
                        usage.monthlySpend / usage.monthlyLimit > 0.7 ? 'bg-yellow-400' :
                        'bg-green-400'
                      }`}
                      style={{ width: `${Math.min(100, (usage.monthlySpend / usage.monthlyLimit) * 100)}%` }}
                    />
                  </div>
                </div>
                {/* Token count */}
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-muted-foreground">TOKENS</span>
                  <span className="font-mono text-[10px] text-foreground">
                    {usage.totalTokens.toLocaleString()}
                  </span>
                </div>
                {/* API calls */}
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-muted-foreground">API CALLS</span>
                  <span className="font-mono text-[10px] text-foreground">{usage.entries}</span>
                </div>
              </div>
            </div>
          )}
        </div>}

        {/* Providers */}
        {sectionVisible('model-router') && <div className={`border-b border-border ${degradedClass('model-router')}`}>
          <button
            onClick={() => toggleSection('providers')}
            className="flex w-full items-center justify-between px-3 py-2 text-left"
          >
            <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <Server className="h-3 w-3" />
              Providers {degradedDot('model-router')}
              {providerHealth && providerHealth.providers.length > 0 && (
                <span className="text-accent">{providerHealth.providers.length}</span>
              )}
            </span>
            <ChevronDown
              className={`h-3 w-3 text-muted-foreground transition-transform ${
                expandedSections.has('providers') ? '' : '-rotate-90'
              }`}
            />
          </button>
          {expandedSections.has('providers') && (
            <div className="px-3 pb-3">
              {!providerHealth || providerHealth.profiles.length === 0 ? (
                <div className="font-mono text-[10px] text-muted-foreground">
                  No auth profiles
                </div>
              ) : (
                <div className="space-y-2">
                  {providerHealth.providers.map((providerId) => {
                    const providerProfiles = providerHealth.profiles.filter(
                      (p) => p.providerId === providerId,
                    );
                    if (providerProfiles.length === 0) return null;
                    return (
                      <div key={providerId}>
                        <div className="font-mono text-[9px] font-bold text-muted-foreground uppercase mb-0.5">
                          {providerId}
                        </div>
                        <div className="space-y-0.5 ml-2">
                          {providerProfiles.map((profile) => (
                            <div key={profile.id} className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`inline-block h-1.5 w-1.5 rounded-full shrink-0 ${
                                    profile.status === 'healthy'
                                      ? 'bg-green-400'
                                      : profile.status === 'cooldown'
                                        ? 'bg-yellow-400'
                                        : 'bg-red-400'
                                  }`}
                                />
                                <span className="font-mono text-[9px] text-secondary-foreground truncate">
                                  {profile.id}
                                </span>
                              </div>
                              <span className={`font-mono text-[8px] shrink-0 ${
                                profile.status === 'healthy'
                                  ? 'text-green-400'
                                  : profile.status === 'cooldown'
                                    ? 'text-yellow-400'
                                    : 'text-red-400'
                              }`}>
                                {profile.status === 'cooldown' && profile.cooldownUntil
                                  ? formatCooldown(profile.cooldownUntil)
                                  : profile.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>}

        {/* Security */}
        <div className="border-b border-border">
          <button
            onClick={() => toggleSection('security')}
            className="flex w-full items-center justify-between px-3 py-2 text-left"
          >
            <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <Shield className="h-3 w-3" />
              Security
            </span>
            <ChevronDown
              className={`h-3 w-3 text-muted-foreground transition-transform ${
                expandedSections.has('security') ? '' : '-rotate-90'
              }`}
            />
          </button>
          {expandedSections.has('security') && (
            <div className="px-3 pb-3">
              {!security || security.results.length === 0 ? (
                <div className="font-mono text-[10px] text-muted-foreground">
                  No audit data
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Summary line */}
                  <div className="flex items-center gap-2 font-mono text-[10px]">
                    {security.summary.pass > 0 && (
                      <span className="text-green-400">{security.summary.pass} pass</span>
                    )}
                    {security.summary.warn > 0 && (
                      <>
                        {security.summary.pass > 0 && <span className="text-muted-foreground">&middot;</span>}
                        <span className="text-yellow-400">{security.summary.warn} warn</span>
                      </>
                    )}
                    {security.summary.fail > 0 && (
                      <>
                        {(security.summary.pass > 0 || security.summary.warn > 0) && <span className="text-muted-foreground">&middot;</span>}
                        <span className="text-red-400">{security.summary.fail} fail</span>
                      </>
                    )}
                    {security.summary.info > 0 && (
                      <>
                        {(security.summary.pass > 0 || security.summary.warn > 0 || security.summary.fail > 0) && <span className="text-muted-foreground">&middot;</span>}
                        <span className="text-blue-400">{security.summary.info} info</span>
                      </>
                    )}
                  </div>
                  {/* Checks grouped by category */}
                  {(() => {
                    const categories = new Map<string, SecurityAuditResult[]>();
                    for (const r of security.results) {
                      const arr = categories.get(r.category) || [];
                      arr.push(r);
                      categories.set(r.category, arr);
                    }
                    return Array.from(categories.entries()).map(([category, checks]) => (
                      <div key={category}>
                        <div className="font-mono text-[9px] font-bold text-muted-foreground uppercase mb-0.5">
                          {category}
                        </div>
                        <div className="space-y-0.5 ml-2">
                          {checks.map((check) => (
                            <div key={check.id} className="flex items-start gap-1.5">
                              <span className={`font-mono text-[9px] shrink-0 ${
                                check.status === 'pass'
                                  ? 'text-green-400'
                                  : check.status === 'warn'
                                    ? 'text-yellow-400'
                                    : check.status === 'fail'
                                      ? 'text-red-400'
                                      : 'text-blue-400'
                              }`}>
                                {check.status === 'pass' ? '\u2713' : check.status === 'warn' ? '\u26A0' : check.status === 'fail' ? '\u2717' : '\u2139'}
                              </span>
                              <div className="min-w-0">
                                <span className="font-mono text-[9px] text-secondary-foreground">
                                  {check.id}
                                </span>
                                <span className="font-mono text-[8px] text-muted-foreground ml-1 truncate">
                                  {check.detail}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Health */}
        <div className="border-b border-border">
          <button
            onClick={() => toggleSection('health')}
            className="flex w-full items-center justify-between px-3 py-2 text-left"
          >
            <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <Activity className="h-3 w-3" />
              Health
            </span>
            <ChevronDown
              className={`h-3 w-3 text-muted-foreground transition-transform ${
                expandedSections.has('health') ? '' : '-rotate-90'
              }`}
            />
          </button>
          {expandedSections.has('health') && health && (
            <div className="px-3 pb-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-muted-foreground">STATUS</span>
                  <span className="font-mono text-[10px] text-green-400 uppercase">
                    {health.status}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-muted-foreground">UPTIME</span>
                  <span className="font-mono text-[10px] text-foreground">
                    {Math.floor(health.uptime / 60)}m
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-muted-foreground">SESSIONS</span>
                  <span className="font-mono text-[10px] text-foreground">{health.sessions}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-muted-foreground">WS CLIENTS</span>
                  <span className="font-mono text-[10px] text-foreground">{health.wsClients}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Presence */}
        <div className="border-b border-border">
          <button
            onClick={() => toggleSection('presence')}
            className="flex w-full items-center justify-between px-3 py-2 text-left"
          >
            <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <Eye className="h-3 w-3" />
              Presence
              {presence && presence.counts.total > 0 && (
                <span className="text-green-400">{presence.counts.online}</span>
              )}
            </span>
            <ChevronDown
              className={`h-3 w-3 text-muted-foreground transition-transform ${
                expandedSections.has('presence') ? '' : '-rotate-90'
              }`}
            />
          </button>
          {expandedSections.has('presence') && presence && (
            <div className="px-3 pb-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-muted-foreground">ONLINE</span>
                  <span className="font-mono text-[10px] text-green-400">{presence.counts.online}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-muted-foreground">IDLE</span>
                  <span className="font-mono text-[10px] text-yellow-400">{presence.counts.idle}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-muted-foreground">AWAY</span>
                  <span className="font-mono text-[10px] text-muted-foreground">{presence.counts.away}</span>
                </div>
                {/* Individual entries */}
                {presence.entries.length > 0 && (
                  <div className="mt-2 border-t border-border pt-2 space-y-1">
                    {presence.entries.map((entry) => (
                      <div key={entry.clientId} className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className={`inline-block h-1.5 w-1.5 rounded-full ${
                            entry.status === 'online' ? 'bg-green-400' :
                            entry.status === 'idle' ? 'bg-yellow-400' :
                            'bg-muted-foreground/40'
                          }`} />
                          <span className="font-mono text-[9px] text-secondary-foreground truncate max-w-[100px]">
                            {entry.agentId || entry.clientType}
                          </span>
                        </div>
                        <span className="font-mono text-[8px] text-muted-foreground">
                          {entry.clientType}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sandboxes */}
        {sandboxes && sandboxes.length > 0 && (
          <div className="border-b border-border">
            <button
              onClick={() => toggleSection('sandboxes')}
              className="flex w-full items-center justify-between px-3 py-2 text-left"
            >
              <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <Box className="h-3 w-3" />
                Sandboxes
                <span className="text-accent">{sandboxes.length}</span>
              </span>
              <ChevronDown
                className={`h-3 w-3 text-muted-foreground transition-transform ${
                  expandedSections.has('sandboxes') ? '' : '-rotate-90'
                }`}
              />
            </button>
            {expandedSections.has('sandboxes') && (
              <div className="px-3 pb-3 space-y-1">
                {sandboxes.map((sb) => (
                  <div key={sb.scopeKey} className="flex items-center justify-between py-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`inline-block h-1.5 w-1.5 rounded-full ${
                        sb.status === 'running' ? 'bg-green-400' : 'bg-muted-foreground/40'
                      }`} />
                      <span className="font-mono text-[9px] text-secondary-foreground truncate">
                        {sb.scopeKey}
                      </span>
                    </div>
                    <span className="font-mono text-[8px] text-muted-foreground shrink-0">
                      {sb.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Remote Access */}
        {remote && (
          <div className="border-b border-border">
            <button
              onClick={() => toggleSection('remote')}
              className="flex w-full items-center justify-between px-3 py-2 text-left"
            >
              <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <Wifi className="h-3 w-3" />
                Remote
                {(remote.tailscale?.serving || remote.ssh?.active || remote.bonjour?.advertising) && (
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse" />
                )}
              </span>
              <ChevronDown
                className={`h-3 w-3 text-muted-foreground transition-transform ${
                  expandedSections.has('remote') ? '' : '-rotate-90'
                }`}
              />
            </button>
            {expandedSections.has('remote') && (
              <div className="px-3 pb-3 space-y-2">
                {/* Tailscale */}
                {remote.tailscale && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <Shield className="h-2.5 w-2.5 text-muted-foreground" />
                      <span className="font-mono text-[9px] font-bold text-muted-foreground uppercase">Tailscale</span>
                    </div>
                    <div className="space-y-0.5 ml-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[9px] text-muted-foreground">Status</span>
                        <span className={`font-mono text-[9px] ${remote.tailscale.serving ? 'text-green-400' : remote.tailscale.available ? 'text-yellow-400' : 'text-muted-foreground/40'}`}>
                          {remote.tailscale.serving ? 'serving' : remote.tailscale.available ? 'available' : 'unavailable'}
                        </span>
                      </div>
                      {remote.tailscale.url && (
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[9px] text-muted-foreground">URL</span>
                          <span className="font-mono text-[8px] text-accent truncate max-w-[100px]">{remote.tailscale.url}</span>
                        </div>
                      )}
                      {remote.tailscale.hostname && (
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[9px] text-muted-foreground">Host</span>
                          <span className="font-mono text-[8px] text-foreground truncate max-w-[100px]">{remote.tailscale.hostname}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {/* SSH */}
                {remote.ssh && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <Server className="h-2.5 w-2.5 text-muted-foreground" />
                      <span className="font-mono text-[9px] font-bold text-muted-foreground uppercase">SSH Tunnel</span>
                    </div>
                    <div className="space-y-0.5 ml-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[9px] text-muted-foreground">Status</span>
                        <span className={`font-mono text-[9px] ${remote.ssh.active ? 'text-green-400' : 'text-muted-foreground/40'}`}>
                          {remote.ssh.active ? 'connected' : 'inactive'}
                        </span>
                      </div>
                      {remote.ssh.host && (
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[9px] text-muted-foreground">Host</span>
                          <span className="font-mono text-[8px] text-foreground truncate max-w-[100px]">{remote.ssh.host}</span>
                        </div>
                      )}
                      {remote.ssh.reconnects !== undefined && remote.ssh.reconnects > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[9px] text-muted-foreground">Reconnects</span>
                          <span className="font-mono text-[9px] text-yellow-400">{remote.ssh.reconnects}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {/* Bonjour */}
                {remote.bonjour && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <Radio className="h-2.5 w-2.5 text-muted-foreground" />
                      <span className="font-mono text-[9px] font-bold text-muted-foreground uppercase">Bonjour</span>
                    </div>
                    <div className="space-y-0.5 ml-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[9px] text-muted-foreground">Status</span>
                        <span className={`font-mono text-[9px] ${remote.bonjour.advertising ? 'text-green-400' : 'text-muted-foreground/40'}`}>
                          {remote.bonjour.advertising ? 'advertising' : 'inactive'}
                        </span>
                      </div>
                      {remote.bonjour.serviceName && (
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[9px] text-muted-foreground">Service</span>
                          <span className="font-mono text-[8px] text-foreground truncate max-w-[100px]">{remote.bonjour.serviceName}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-border px-3 py-2">
        <button
          onClick={() => navigate('/settings')}
          className="flex w-full items-center gap-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground mb-1"
        >
          <Settings className="h-3 w-3" />
          Settings
        </button>
        <div className="font-mono text-[9px] text-muted-foreground">
          <div>ENTITY.ID: PONS</div>
          <div>VERSION: 0.1.0</div>
        </div>
      </div>
    </aside>
  );
}
