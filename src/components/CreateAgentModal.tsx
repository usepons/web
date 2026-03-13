import { useState } from 'react';
import { X, Plus } from 'lucide-react';
import type { CreateAgentInput, AgentInfo } from '@/lib/types';
import { useModels } from '@/hooks/useModels';
import { useSkills } from '@/hooks/useSkills';
import { LUCIDE_ICON_MAP, LUCIDE_ICON_NAMES, isEmoji, resolveAgentStyle } from '@/lib/agent-style';
import { AgentIconRenderer } from './AgentIconRenderer';

interface CreateAgentModalProps {
  createAgent: (input: CreateAgentInput) => Promise<AgentInfo | null>;
  onCreated: (agentId: string) => void;
  onClose: () => void;
}

export function CreateAgentModal({ createAgent, onCreated, onClose }: CreateAgentModalProps) {
  const { providers: availableProviders, models: modelsByProvider, loading: modelsLoading, fetchModelsForProvider } = useModels();
  const { skills: availableSkills } = useSkills();

  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [providerInitialized, setProviderInitialized] = useState(false);
  const [soul, setSoul] = useState('');

  // Set default provider/model once models are loaded
  if (!providerInitialized && !modelsLoading && availableProviders.length > 0) {
    const defaultProvider = availableProviders[0];
    setProvider(defaultProvider);
    const defaultModels = modelsByProvider[defaultProvider] || [];
    setModel(defaultModels[0] || '');
    setProviderInitialized(true);
  }
  const [agent, setAgent] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [icon, setIcon] = useState('bot');
  const [color, setColor] = useState('#a1a1aa');
  const [emojiInput, setEmojiInput] = useState('');
  const [quickMessagesText, setQuickMessagesText] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    if (!id || !name) {
      setError('ID and name are required');
      return;
    }
    if (!/^[a-z0-9-]+$/.test(id)) {
      setError('ID must be lowercase letters, numbers, and hyphens only');
      return;
    }

    setCreating(true);
    setError('');

    const quickMessages = quickMessagesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const input: CreateAgentInput = {
      id,
      name,
      soul: soul || '',  // Empty → backend generates seed SOUL.md
      agent: agent || '', // Empty → backend generates seed IDENTITY.md
      skills: selectedSkills,
      model: { provider, model },
      icon,
      color,
      quickMessages: quickMessages.length > 0 ? quickMessages : undefined,
    };

    const result = await createAgent(input);
    setCreating(false);

    if (result) {
      onCreated(result.id);
    } else {
      setError('Failed to create agent');
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="border-b border-border px-6 py-4">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-sm font-bold text-foreground">Create New Agent</h2>
          <button
            onClick={onClose}
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 px-6 py-4 space-y-5">
        {error && (
          <div className="border border-red-500/30 bg-red-500/10 px-3 py-2 font-mono text-[10px] text-red-400">
            {error}
          </div>
        )}

        {/* ID & Name */}
        <div className="grid grid-cols-2 gap-3">
          <div className="border border-border bg-card p-4">
            <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Agent ID (slug)
            </label>
            <input
              type="text"
              value={id}
              onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
              placeholder="my-agent"
              className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
            />
          </div>
          <div className="border border-border bg-card p-4">
            <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Agent"
              className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
            />
          </div>
        </div>

        {/* Icon & Color */}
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
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-8 w-8 cursor-pointer border border-border bg-transparent p-0"
                />
                <input
                  type="text"
                  value={color}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (/^#[0-9a-fA-F]{0,6}$/.test(v)) setColor(v);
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
                  <AgentIconRenderer agent={{ icon, color }} className="h-5 w-5" />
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

        {/* Model */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Model
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-mono text-[9px] text-muted-foreground">PROVIDER</label>
              <select
                value={provider}
                onChange={(e) => {
                  const newProvider = e.target.value;
                  setProvider(newProvider);
                  const providerModels = modelsByProvider[newProvider] || [];
                  setModel(providerModels[0] || '');
                  fetchModelsForProvider(newProvider);
                }}
                className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent appearance-none cursor-pointer"
              >
                {availableProviders.length === 0 && !modelsLoading && provider && (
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
          </div>
        </div>

        {/* Skills */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Skills
          </div>
          <div className="flex flex-wrap gap-2">
            {availableSkills.map((skill) => {
              const active = selectedSkills.includes(skill.id);
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() =>
                    setSelectedSkills((prev) =>
                      active ? prev.filter((s) => s !== skill.id) : [...prev, skill.id],
                    )
                  }
                  className={`border px-3 py-1.5 font-mono text-[10px] transition-colors ${
                    active
                      ? 'border-accent/50 bg-accent/10 text-accent'
                      : 'border-border text-muted-foreground hover:bg-secondary/50'
                  }`}
                  title={skill.description}
                >
                  {skill.id}
                </button>
              );
            })}
            {availableSkills.length === 0 && (
              <span className="font-mono text-[10px] text-muted-foreground/50">No skills loaded</span>
            )}
          </div>
        </div>

        {/* Quick Messages */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Quick Messages (one per line, optional)
          </label>
          <textarea
            value={quickMessagesText}
            onChange={(e) => setQuickMessagesText(e.target.value)}
            rows={3}
            placeholder={"Tell me about yourself\nWhat can you help me with?\nStart a new task"}
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Soul */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Soul (optional — discovered during bootstrap)
          </label>
          <textarea
            value={soul}
            onChange={(e) => setSoul(e.target.value)}
            rows={5}
            placeholder="Leave empty to let the agent discover its personality during the first-run ritual..."
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Identity Instructions */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Identity (optional — personalized during bootstrap)
          </label>
          <textarea
            value={agent}
            onChange={(e) => setAgent(e.target.value)}
            rows={5}
            placeholder="Leave empty for seed defaults. The agent's role will be shaped during the first conversation..."
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Submit */}
        <button
          onClick={handleCreate}
          disabled={creating || !id || !name}
          className="flex w-full items-center justify-center gap-2 border border-accent bg-accent/10 px-4 py-3 font-mono text-xs uppercase tracking-wider text-accent transition-colors hover:bg-accent/20 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {creating ? 'Creating...' : 'Create Agent'}
        </button>
      </div>
    </div>
  );
}
