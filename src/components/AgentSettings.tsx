import { useEffect, useState, useMemo } from 'react';
import { ChevronLeft, ChevronDown, ChevronRight, Save, X, Settings2, Trash2, AlertTriangle } from 'lucide-react';
import type {
  AgentFullInfo,
  AgentPermissionGrant,
  AgentPermissionConfig,
  PermissionScopeDefinition,
  PermissionRisk,
  UpdateAgentInput,
  SkillInfo,
} from '@/lib/types';
import { usePermissions } from '@/hooks/usePermissions';
import { useModels } from '@/hooks/useModels';
import { LUCIDE_ICON_MAP, LUCIDE_ICON_NAMES, isEmoji } from '@/lib/agent-style';
import { AgentIconRenderer } from './AgentIconRenderer';

interface AgentSettingsProps {
  agentId: string;
  getAgent: (id: string) => Promise<AgentFullInfo | null>;
  updateAgent: (id: string, update: UpdateAgentInput) => Promise<unknown>;
  updatePersona: (id: string, soul?: string, agent?: string) => Promise<boolean>;
  deleteAgent?: (id: string) => Promise<boolean>;
  availableSkills?: SkillInfo[];
  onBack: () => void;
  onDeleted?: () => void;
}

const RISK_COLORS: Record<PermissionRisk, { dot: string; border: string; bg: string }> = {
  low: { dot: 'bg-green-400', border: 'border-green-500/30', bg: 'bg-green-500/10' },
  medium: { dot: 'bg-yellow-400', border: 'border-yellow-500/30', bg: 'bg-yellow-500/10' },
  high: { dot: 'bg-red-400', border: 'border-red-500/30', bg: 'bg-red-500/10' },
};

const PERMISSION_PRESETS: Record<string, { label: string; description: string; scopes: string[] }> = {
  sandboxed: {
    label: 'Sandboxed',
    description: 'Read-only filesystem access. No shell, network, or browser.',
    scopes: ['core:filesystem:read'],
  },
  standard: {
    label: 'Standard',
    description: 'Filesystem, restricted shell, network, and messaging.',
    scopes: ['core:filesystem', 'core:filesystem:read', 'core:filesystem:write', 'core:shell:restricted', 'core:network', 'core:messaging'],
  },
  full: {
    label: 'Full Access',
    description: 'All permissions granted. Use with trusted agents only.',
    scopes: [], // special: grants ALL scopes
  },
};

const SKILL_CATEGORIES: { label: string; skills: string[] }[] = [
  { label: 'Agent Core', skills: ['reflection', 'user-context', 'identity-proof', 'self-management'] },
  { label: 'Development', skills: ['code-gen', 'filesystem', 'shell', 'github'] },
  { label: 'Content & Marketing', skills: ['content', 'seo', 'threads'] },
  { label: 'Integrations', skills: ['linear', 'browser'] },
];

function ConstraintEditor({
  scope,
  constraints,
  onChange,
}: {
  scope: string;
  constraints: Record<string, unknown>;
  onChange: (c: Record<string, unknown>) => void;
}) {
  if (scope.startsWith('core:filesystem')) {
    return (
      <div className="mt-2 ml-4 space-y-2 border-l border-border pl-3">
        <label className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
          <input
            type="checkbox"
            checked={!!constraints['readOnly']}
            onChange={(e) => onChange({ ...constraints, readOnly: e.target.checked })}
            className="accent-accent"
          />
          Read-Only
        </label>
        <div>
          <label className="block font-mono text-[9px] text-muted-foreground mb-1">PATH PREFIX</label>
          <input
            type="text"
            value={(constraints['pathPrefix'] as string) || ''}
            onChange={(e) => onChange({ ...constraints, pathPrefix: e.target.value || undefined })}
            placeholder="/src"
            className="w-full border border-border bg-background px-2 py-1 font-mono text-[10px] text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
          />
        </div>
      </div>
    );
  }

  if (scope.startsWith('core:shell')) {
    return (
      <div className="mt-2 ml-4 border-l border-border pl-3">
        <label className="block font-mono text-[9px] text-muted-foreground mb-1">ALLOWED COMMANDS</label>
        <input
          type="text"
          value={Array.isArray(constraints['allowedCommands']) ? (constraints['allowedCommands'] as string[]).join(', ') : ''}
          onChange={(e) => {
            const cmds = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
            onChange({ ...constraints, allowedCommands: cmds.length > 0 ? cmds : undefined });
          }}
          placeholder="git, npm, ls"
          className="w-full border border-border bg-background px-2 py-1 font-mono text-[10px] text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
        />
      </div>
    );
  }

  return null;
}

export function AgentSettings({
  agentId,
  getAgent,
  updateAgent,
  updatePersona,
  deleteAgent,
  availableSkills = [],
  onBack,
  onDeleted,
}: AgentSettingsProps) {
  const [agent, setAgent] = useState<AgentFullInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { grouped: permGrouped, loading: permLoading } = usePermissions();
  const { providers: availableProviders, models: modelsByProvider, loading: modelsLoading, fetchModelsForProvider } = useModels();

  // Form state
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [maxTokens, setMaxTokens] = useState(8192);
  const [temperature, setTemperature] = useState(0.7);
  const [soul, setSoul] = useState('');
  const [agentText, setAgentText] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [grants, setGrants] = useState<AgentPermissionGrant[]>([]);
  const [maxSubAgents, setMaxSubAgents] = useState(0);
  const [icon, setIcon] = useState('');
  const [agentColor, setAgentColor] = useState('#a1a1aa');
  const [emojiInput, setEmojiInput] = useState('');
  const [quickMessagesText, setQuickMessagesText] = useState('');

  // UI state
  const [editingConstraints, setEditingConstraints] = useState<string | null>(null);
  const [showAdvancedPerms, setShowAdvancedPerms] = useState(false);

  useEffect(() => {
    setLoading(true);
    getAgent(agentId).then((data) => {
      if (data) {
        setAgent(data);
        setName(data.name);
        setProvider(data.model.provider);
        setModel(data.model.model);
        setMaxTokens(data.model.maxTokens);
        setTemperature(data.model.temperature);
        setSoul(data.soul);
        setAgentText(data.agent);
        setSelectedSkills([...data.skills]);

        // Load permission config
        const pc = data.permissionConfig;
        if (pc) {
          setGrants(pc.grants || []);
          setMaxSubAgents(pc.maxSubAgents || 0);
        }

        // Load appearance
        setIcon(data.icon || '');
        setAgentColor(data.color || '#a1a1aa');
        if (data.icon && isEmoji(data.icon)) setEmojiInput(data.icon);
        setQuickMessagesText((data.quickMessages || []).join('\n'));
      }
      setLoading(false);
    });
  }, [agentId, getAgent]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);

    const permissionConfig: AgentPermissionConfig = {
      grants,
      skillOverrides: {},
      maxSubAgents,
      allowedSkills: [],
      deniedSkills: [],
    };

    const quickMessages = quickMessagesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    await updateAgent(agentId, {
      name,
      skills: selectedSkills,
      permissionConfig,
      model: { provider, model, maxTokens, temperature },
      icon: icon || undefined,
      color: agentColor,
      quickMessages,
    });

    await updatePersona(agentId, soul, agentText);

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleDelete = async () => {
    if (!deleteAgent || deleteConfirmText !== agentId) return;
    setDeleting(true);
    setDeleteError(null);
    const success = await deleteAgent(agentId);
    if (success) {
      onDeleted?.();
    } else {
      setDeleteError('Failed to delete agent. Config-defined agents cannot be deleted.');
      setDeleting(false);
    }
  };

  // Permission helpers
  const isScopeGranted = (scope: string): boolean => {
    const grant = grants.find((g) => g.scope === scope);
    return grant?.granted ?? false;
  };

  const getConstraints = (scope: string): Record<string, unknown> => {
    const grant = grants.find((g) => g.scope === scope);
    return grant?.constraints ?? {};
  };

  const toggleScope = (scope: string) => {
    setGrants((prev) => {
      const existing = prev.find((g) => g.scope === scope);
      if (existing) {
        return prev.map((g) => (g.scope === scope ? { ...g, granted: !g.granted } : g));
      }
      return [...prev, { scope, granted: true }];
    });
  };

  const updateConstraints = (scope: string, constraints: Record<string, unknown>) => {
    setGrants((prev) => {
      const existing = prev.find((g) => g.scope === scope);
      if (existing) {
        return prev.map((g) => (g.scope === scope ? { ...g, constraints } : g));
      }
      return [...prev, { scope, granted: true, constraints }];
    });
  };

  const toggleSkill = (skillId: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skillId) ? prev.filter((s) => s !== skillId) : [...prev, skillId],
    );
  };

  // Group namespace labels
  const namespaceLabels = useMemo(() => {
    const labels: Record<string, string> = { core: 'Core Permissions' };
    for (const ns of Object.keys(permGrouped)) {
      if (ns !== 'core') {
        labels[ns] = `${ns.charAt(0).toUpperCase()}${ns.slice(1)} (plugin)`;
      }
    }
    return labels;
  }, [permGrouped]);

  const allScopes = useMemo(() => Object.values(permGrouped).flat().map((d) => d.scope), [permGrouped]);

  const activePreset = useMemo(() => {
    for (const [key, preset] of Object.entries(PERMISSION_PRESETS)) {
      if (key === 'full') {
        if (allScopes.length > 0 && allScopes.every((s) => isScopeGranted(s))) return 'full';
        continue;
      }
      const grantedScopes = grants.filter((g) => g.granted).map((g) => g.scope);
      const presetSet = new Set(preset.scopes);
      const grantedSet = new Set(grantedScopes);
      if (presetSet.size === grantedSet.size && [...presetSet].every((s) => grantedSet.has(s))) return key;
    }
    return 'custom';
  }, [grants, allScopes, permGrouped]);

  const applyPreset = (key: string) => {
    const preset = PERMISSION_PRESETS[key];
    if (!preset) return;
    // Preserve existing constraints (e.g. filesystem path prefixes, allowed commands)
    const constraintsMap = new Map(grants.map((g) => [g.scope, g.constraints]));
    if (key === 'full') {
      setGrants(allScopes.map((scope) => ({ scope, granted: true, ...(constraintsMap.get(scope) ? { constraints: constraintsMap.get(scope) } : {}) })));
    } else {
      const presetSet = new Set(preset.scopes);
      setGrants(allScopes.map((scope) => ({ scope, granted: presetSet.has(scope), ...(constraintsMap.get(scope) ? { constraints: constraintsMap.get(scope) } : {}) })));
    }
  };

  const autoGrantedPerms = useMemo(() => {
    const needed = new Set<string>();
    for (const skillId of selectedSkills) {
      const skill = availableSkills.find((s) => s.id === skillId);
      if (skill) {
        for (const perm of skill.permissions) needed.add(perm);
      }
    }
    const alreadyGranted = new Set(grants.filter((g) => g.granted).map((g) => g.scope));
    return [...needed].filter((p) => {
      return !alreadyGranted.has(p) && !alreadyGranted.has(`core:${p}`);
    });
  }, [selectedSkills, availableSkills, grants]);

  if (loading || permLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <div className="h-4 w-4 animate-spin border-2 border-accent border-t-transparent rounded-full" />
          Loading...
        </div>
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="font-mono text-xs text-muted-foreground">Agent not found</div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="border-b border-border px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div>
              <h2 className="font-mono text-sm font-bold text-foreground">Settings: {agent.name}</h2>
              <div className="font-mono text-[10px] text-muted-foreground">{agent.id}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 border border-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-secondary/50"
            >
              <X className="h-3 w-3" />
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 border border-accent bg-accent/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-accent transition-colors hover:bg-accent/20 disabled:opacity-50"
            >
              <Save className="h-3 w-3" />
              {saving ? 'Saving...' : saved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 px-6 py-4 space-y-6">
        {/* Name */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Display Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-accent"
          />
        </div>

        {/* Appearance */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Appearance
          </div>
          <div className="flex gap-4">
            {/* Color picker */}
            <div className="shrink-0">
              <label className="mb-1 block font-mono text-[9px] text-muted-foreground">COLOR</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={agentColor}
                  onChange={(e) => setAgentColor(e.target.value)}
                  className="h-8 w-8 cursor-pointer border border-border bg-transparent p-0"
                />
                <input
                  type="text"
                  value={agentColor}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (/^#[0-9a-fA-F]{0,6}$/.test(v)) setAgentColor(v);
                  }}
                  className="w-20 border border-border bg-background px-2 py-1 font-mono text-[10px] text-foreground outline-none focus:border-accent"
                />
              </div>
            </div>

            {/* Icon preview + emoji input */}
            <div className="shrink-0">
              <label className="mb-1 block font-mono text-[9px] text-muted-foreground">ICON PREVIEW</label>
              <div className="flex items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center border border-border bg-background">
                  <AgentIconRenderer agent={{ icon, color: agentColor }} className="h-5 w-5" />
                </div>
                <div>
                  <input
                    type="text"
                    value={emojiInput}
                    onChange={(e) => {
                      setEmojiInput(e.target.value);
                      if (isEmoji(e.target.value.trim())) {
                        setIcon(e.target.value.trim());
                      }
                    }}
                    placeholder="Type emoji..."
                    className="w-28 border border-border bg-background px-2 py-1 font-mono text-[10px] text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Lucide icon grid */}
          <div className="mt-3">
            <label className="mb-1 block font-mono text-[9px] text-muted-foreground">OR PICK AN ICON</label>
            <div className="grid grid-cols-8 gap-1 max-h-28 overflow-y-auto">
              {LUCIDE_ICON_NAMES.map((iconName) => {
                const LucideIcon = LUCIDE_ICON_MAP[iconName];
                const isSelected = icon === iconName && !isEmoji(icon);
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => { setIcon(iconName); setEmojiInput(''); }}
                    className={`flex h-7 w-7 items-center justify-center border transition-colors ${
                      isSelected ? 'border-accent bg-accent/10' : 'border-transparent hover:bg-secondary/50'
                    }`}
                    title={iconName}
                  >
                    <LucideIcon className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick Messages */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Quick Messages (one per line)
          </label>
          <textarea
            value={quickMessagesText}
            onChange={(e) => setQuickMessagesText(e.target.value)}
            rows={4}
            placeholder={"Tell me about yourself\nWhat can you help me with?"}
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Model Config */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Model Configuration
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-mono text-[9px] text-muted-foreground">PROVIDER</label>
              <select
                value={provider}
                onChange={(e) => {
                  const newProvider = e.target.value;
                  setProvider(newProvider);
                  // Reset model when provider changes, pick first available
                  const providerModels = modelsByProvider[newProvider] || [];
                  setModel(providerModels[0] || '');
                  // Refresh models for this provider
                  fetchModelsForProvider(newProvider);
                }}
                className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent appearance-none cursor-pointer"
              >
                {availableProviders.length === 0 && !modelsLoading && (
                  <option value={provider}>{provider}</option>
                )}
                {availableProviders.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[9px] text-muted-foreground">MODEL</label>
              {(modelsByProvider[provider]?.length ?? 0) > 0 ? (
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent appearance-none cursor-pointer"
                >
                  {/* Keep current value if not in list */}
                  {model && !modelsByProvider[provider]?.includes(model) && (
                    <option value={model}>{model}</option>
                  )}
                  {(modelsByProvider[provider] || []).map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="model name"
                  className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
                />
              )}
            </div>
            <div>
              <label className="mb-1 block font-mono text-[9px] text-muted-foreground">MAX TOKENS</label>
              <input
                type="number"
                value={maxTokens}
                onChange={(e) => setMaxTokens(Number(e.target.value))}
                className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[9px] text-muted-foreground">TEMPERATURE</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="2"
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent"
              />
            </div>
          </div>
        </div>

        {/* Permission Level */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Permission Level
          </div>
          <div className="flex gap-2 mb-3">
            {Object.entries(PERMISSION_PRESETS).map(([key, preset]) => {
              const isActive = activePreset === key;
              return (
                <button
                  key={key}
                  onClick={() => applyPreset(key)}
                  className={`border px-4 py-2 font-mono text-[10px] transition-colors ${
                    isActive
                      ? 'border-accent/50 bg-accent/10 text-accent'
                      : 'border-border text-muted-foreground hover:bg-secondary/50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {activePreset === 'custom' && (
              <div className="flex items-center border border-border/50 bg-secondary/20 px-4 py-2 font-mono text-[10px] text-muted-foreground">
                Custom
              </div>
            )}
          </div>
          <p className="font-mono text-[10px] text-muted-foreground leading-relaxed mb-3">
            {activePreset !== 'custom'
              ? PERMISSION_PRESETS[activePreset]?.description
              : 'Custom permission configuration.'}
          </p>
          <button
            onClick={() => setShowAdvancedPerms((v) => !v)}
            className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors"
          >
            {showAdvancedPerms ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
            Advanced
          </button>
          {showAdvancedPerms && (
            <div className="mt-3 space-y-4">
              {Object.entries(permGrouped).map(([namespace, defs]) => (
                <div key={namespace}>
                  <div className="mb-1.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                    {namespaceLabels[namespace] || namespace}
                  </div>
                  <div className="space-y-1">
                    {(defs as PermissionScopeDefinition[]).map((def) => {
                      const granted = isScopeGranted(def.scope);
                      const colors = RISK_COLORS[def.risk];
                      const hasConstraints = def.scope.startsWith('core:filesystem') || def.scope.startsWith('core:shell');
                      const isEditing = editingConstraints === def.scope;

                      return (
                        <div key={def.scope}>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => toggleScope(def.scope)}
                              className={`flex flex-1 items-center gap-2.5 border px-3 py-2 text-left font-mono text-[10px] transition-colors ${
                                granted
                                  ? `${colors.border} ${colors.bg} text-foreground`
                                  : 'border-border text-muted-foreground hover:bg-secondary/50'
                              }`}
                            >
                              <div className={`h-2 w-2 rounded-full ${granted ? colors.dot : 'bg-muted-foreground/30'}`} />
                              <span className="flex-1">{def.description}</span>
                              <span className="text-[8px] text-muted-foreground">{def.scope}</span>
                            </button>
                            {hasConstraints && granted && (
                              <button
                                onClick={() => setEditingConstraints(isEditing ? null : def.scope)}
                                className={`border p-2 font-mono text-[10px] transition-colors ${
                                  isEditing
                                    ? 'border-accent/50 bg-accent/10 text-accent'
                                    : 'border-border text-muted-foreground hover:bg-secondary/50'
                                }`}
                                title="Configure constraints"
                              >
                                <Settings2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          {isEditing && granted && (
                            <ConstraintEditor
                              scope={def.scope}
                              constraints={getConstraints(def.scope)}
                              onChange={(c) => updateConstraints(def.scope, c)}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sub-agents limit */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Max Sub-Agents
          </label>
          <input
            type="number"
            min="0"
            max="50"
            value={maxSubAgents}
            onChange={(e) => setMaxSubAgents(Number(e.target.value))}
            className="w-24 border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent"
          />
        </div>

        {/* Skills */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Skills
          </div>
          {availableSkills.length === 0 ? (
            <div className="font-mono text-[10px] text-muted-foreground/50 py-2">
              No skills available. Check that the skills-layer module is running.
            </div>
          ) : (
            <div className="space-y-4">
              {SKILL_CATEGORIES.map((category) => {
                const categorySkills = category.skills
                  .map((id) => availableSkills.find((s) => s.id === id))
                  .filter(Boolean) as SkillInfo[];
                if (categorySkills.length === 0) return null;
                return (
                  <div key={category.label}>
                    <div className="mb-1.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                      {category.label}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {categorySkills.map((skill) => {
                        const active = selectedSkills.includes(skill.id);
                        return (
                          <button
                            key={skill.id}
                            onClick={() => toggleSkill(skill.id)}
                            className={`border px-3 py-1.5 font-mono text-[10px] transition-colors ${
                              active
                                ? 'border-accent/50 bg-accent/10 text-accent'
                                : 'border-border text-muted-foreground hover:bg-secondary/50'
                            }`}
                            title={skill.description}
                          >
                            {skill.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {(() => {
                const categorized = new Set(SKILL_CATEGORIES.flatMap((c) => c.skills));
                const uncategorized = availableSkills.filter((s) => !categorized.has(s.id));
                if (uncategorized.length === 0) return null;
                return (
                  <div>
                    <div className="mb-1.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                      Other
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {uncategorized.map((skill) => {
                        const active = selectedSkills.includes(skill.id);
                        return (
                          <button
                            key={skill.id}
                            onClick={() => toggleSkill(skill.id)}
                            className={`border px-3 py-1.5 font-mono text-[10px] transition-colors ${
                              active
                                ? 'border-accent/50 bg-accent/10 text-accent'
                                : 'border-border text-muted-foreground hover:bg-secondary/50'
                            }`}
                            title={skill.description}
                          >
                            {skill.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
          {autoGrantedPerms.length > 0 && (
            <div className="mt-3 border-t border-border pt-3">
              <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
                <div className="h-1.5 w-1.5 rounded-full bg-yellow-400" />
                <span>
                  Required by skills (not yet granted):{' '}
                  <span className="text-foreground/70">{autoGrantedPerms.join(', ')}</span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Soul */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Soul (SOUL.md)
          </label>
          <textarea
            value={soul}
            onChange={(e) => setSoul(e.target.value)}
            rows={8}
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y"
          />
        </div>

        {/* Agent Instructions */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Instructions (AGENT.md)
          </label>
          <textarea
            value={agentText}
            onChange={(e) => setAgentText(e.target.value)}
            rows={8}
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y"
          />
        </div>

        {/* Danger Zone */}
        {deleteAgent && agent?.source !== 'config' && (
          <div className="border border-red-500/30 bg-red-500/5 p-4">
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-red-400">
                Danger Zone
              </span>
            </div>
            <p className="mb-3 font-mono text-[10px] text-muted-foreground leading-relaxed">
              Permanently delete this agent, including its personal space (identity, memory, soul, config) and workspace data. This action cannot be undone.
            </p>
            <button
              onClick={() => { setShowDeleteConfirm(true); setDeleteConfirmText(''); setDeleteError(null); }}
              className="flex items-center gap-1.5 border border-red-500/50 bg-red-500/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-red-400 transition-colors hover:bg-red-500/20"
            >
              <Trash2 className="h-3 w-3" />
              Delete Agent
            </button>
          </div>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="mx-4 w-full max-w-md border border-red-500/30 bg-card p-6 shadow-2xl">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center border border-red-500/30 bg-red-500/10">
                <AlertTriangle className="h-4 w-4 text-red-400" />
              </div>
              <div>
                <h3 className="font-mono text-sm font-bold text-foreground">Delete Agent</h3>
                <p className="font-mono text-[10px] text-muted-foreground">This action is permanent</p>
              </div>
            </div>

            <div className="mb-4 border border-border bg-background p-3">
              <p className="font-mono text-[10px] text-muted-foreground leading-relaxed">
                You are about to permanently delete <span className="font-bold text-red-400">{agent?.name}</span> (<code className="text-[9px]">{agentId}</code>). This will remove:
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[10px] text-muted-foreground">
                <li className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-red-400" />
                  Personal space (soul, identity, memory, config)
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-red-400" />
                  Workspace data and artifacts
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-red-400" />
                  All reflections and user profiles
                </li>
              </ul>
            </div>

            <div className="mb-4">
              <label className="mb-1.5 block font-mono text-[10px] text-muted-foreground">
                Type <code className="border border-border bg-background px-1 py-0.5 text-red-400">{agentId}</code> to confirm
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={agentId}
                className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-red-500/50 placeholder:text-muted-foreground/30"
                autoFocus
              />
            </div>

            {deleteError && (
              <div className="mb-4 border border-red-500/30 bg-red-500/10 px-3 py-2 font-mono text-[10px] text-red-400">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="border border-border px-4 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-secondary/50"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleteConfirmText !== agentId || deleting}
                className="flex items-center gap-1.5 border border-red-500/50 bg-red-500/10 px-4 py-1.5 font-mono text-[10px] uppercase tracking-wider text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Trash2 className="h-3 w-3" />
                {deleting ? 'Deleting...' : 'Delete Forever'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
