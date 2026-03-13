import { useEffect, useState } from 'react';
import { ChevronLeft, Save, X, Plus, Trash2 } from 'lucide-react';
import type { SkillFullInfo, UpdateSkillInput } from '@/lib/types';
import { usePermissions } from '@/hooks/usePermissions';

interface SkillSettingsProps {
  skillId: string;
  getSkill: (id: string) => Promise<SkillFullInfo | null>;
  updateSkill: (id: string, input: UpdateSkillInput) => Promise<unknown>;
  onBack: () => void;
}

export function SkillSettings({ skillId, getSkill, updateSkill, onBack }: SkillSettingsProps) {
  const [skill, setSkill] = useState<SkillFullInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const { scopes: registeredScopes } = usePermissions();

  // Build dynamic permission options from registered scopes (legacy types)
  // Include core types + any extra scopes registered by skills/plugins
  const permissionOptions = Array.from(new Set([
    'filesystem', 'shell', 'network', 'browser',
    ...registeredScopes
      .filter((s) => s.namespace === 'core')
      .map((s) => s.action),
  ]));

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [version, setVersion] = useState('');
  const [author, setAuthor] = useState('');
  const [permissions, setPermissions] = useState<string[]>([]);
  const [triggers, setTriggers] = useState<string[]>([]);
  const [triggerInput, setTriggerInput] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [handlerCode, setHandlerCode] = useState('');
  const [showHandler, setShowHandler] = useState(false);

  useEffect(() => {
    setLoading(true);
    getSkill(skillId).then((data) => {
      if (data) {
        setSkill(data);
        setName(data.name);
        setDescription(data.description);
        setVersion(data.version);
        setAuthor(data.author);
        setPermissions([...data.permissions]);
        setTriggers([...data.triggers]);
        setSystemPrompt(data.systemPrompt);
        setHandlerCode(data.handlerCode || '');
      }
      setLoading(false);
    });
  }, [skillId, getSkill]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);

    const input: UpdateSkillInput = {
      name,
      description,
      version,
      author,
      permissions,
      triggers,
      systemPrompt,
    };

    // Only include handlerCode if it was changed
    if (handlerCode && handlerCode !== skill?.handlerCode) {
      input.handlerCode = handlerCode;
    }

    await updateSkill(skillId, input);

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const togglePermission = (perm: string) => {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const addTrigger = () => {
    const trimmed = triggerInput.trim();
    if (trimmed && !triggers.includes(trimmed)) {
      setTriggers((prev) => [...prev, trimmed]);
      setTriggerInput('');
    }
  };

  const removeTrigger = (trigger: string) => {
    setTriggers((prev) => prev.filter((t) => t !== trigger));
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <div className="h-4 w-4 animate-spin border-2 border-accent border-t-transparent rounded-full" />
          Loading...
        </div>
      </div>
    );
  }

  if (!skill) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="font-mono text-xs text-muted-foreground">Skill not found</div>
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
              <h2 className="font-mono text-sm font-bold text-foreground">Edit: {skill.name}</h2>
              <div className="font-mono text-[10px] text-muted-foreground">{skill.id}</div>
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
        {/* Metadata */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Metadata
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-mono text-[9px] text-muted-foreground">NAME</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[9px] text-muted-foreground">VERSION</label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent"
              />
            </div>
          </div>
          <div className="mt-3">
            <label className="mb-1 block font-mono text-[9px] text-muted-foreground">DESCRIPTION</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-accent resize-y"
            />
          </div>
          <div className="mt-3">
            <label className="mb-1 block font-mono text-[9px] text-muted-foreground">AUTHOR</label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent"
            />
          </div>
        </div>

        {/* Permissions */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Required Permissions
          </div>
          <div className="flex flex-wrap gap-2">
            {permissionOptions.map((perm) => {
              const active = permissions.includes(perm);
              return (
                <button
                  key={perm}
                  onClick={() => togglePermission(perm)}
                  className={`border px-3 py-1.5 font-mono text-[10px] transition-colors ${
                    active
                      ? 'border-accent/50 bg-accent/10 text-accent'
                      : 'border-border text-muted-foreground hover:bg-secondary/50'
                  }`}
                >
                  {perm}
                </button>
              );
            })}
          </div>
        </div>

        {/* Triggers */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Triggers
          </div>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {triggers.map((trigger) => (
              <span
                key={trigger}
                className="flex items-center gap-1 border border-border bg-secondary/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
              >
                {trigger}
                <button
                  onClick={() => removeTrigger(trigger)}
                  className="text-muted-foreground hover:text-red-400 transition-colors"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={triggerInput}
              onChange={(e) => setTriggerInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addTrigger()}
              placeholder="Add trigger phrase..."
              className="flex-1 border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
            />
            <button
              onClick={addTrigger}
              className="flex items-center gap-1 border border-border px-3 py-1.5 font-mono text-[10px] text-muted-foreground hover:bg-secondary/50 transition-colors"
            >
              <Plus className="h-3 w-3" />
              Add
            </button>
          </div>
        </div>

        {/* System Prompt */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            System Prompt
          </label>
          <textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={10}
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y"
          />
        </div>

        {/* Handler Code (Advanced) */}
        <div className="border border-border bg-card p-4">
          <button
            onClick={() => setShowHandler(!showHandler)}
            className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
          >
            <span>{showHandler ? '▼' : '▶'}</span>
            Handler Code (Advanced)
          </button>
          {showHandler && (
            <textarea
              value={handlerCode}
              onChange={(e) => setHandlerCode(e.target.value)}
              rows={20}
              spellCheck={false}
              className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y"
            />
          )}
        </div>

        {/* Tools (read-only) */}
        {skill.tools.length > 0 && (
          <div className="border border-border bg-card p-4">
            <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Tools ({skill.tools.length}) — read-only, defined by handler
            </div>
            <div className="space-y-1.5">
              {skill.tools.map((tool) => (
                <div key={tool.name} className="flex items-center gap-2 font-mono text-xs text-foreground/80">
                  <span className="font-bold">{tool.name}</span>
                  <span className="text-muted-foreground">— {tool.description}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
