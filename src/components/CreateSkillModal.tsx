import { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import type { CreateSkillInput, SkillInfo } from '@/lib/types';

interface CreateSkillModalProps {
  createSkill: (input: CreateSkillInput) => Promise<SkillInfo | null>;
  onCreated: (skillId: string) => void;
  onClose: () => void;
}

const PERMISSION_OPTIONS = ['filesystem', 'shell', 'network', 'browser'];

const DEFAULT_HANDLER = `import type { SkillModule, SkillToolDefinition } from '@pons/skills';

const skillModule: SkillModule = {
  createTools(services): SkillToolDefinition[] {
    return [
      {
        name: 'my_tool',
        description: 'Description of what this tool does',
        parameters: {
          type: 'object',
          properties: {
            input: { type: 'string', description: 'The input' },
          },
          required: ['input'],
        },
        handler: async (args) => {
          return { result: args['input'] };
        },
      },
    ];
  },
};

export default skillModule;
`;

export function CreateSkillModal({ createSkill, onCreated, onClose }: CreateSkillModalProps) {
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [permissions, setPermissions] = useState<string[]>([]);
  const [triggers, setTriggers] = useState<string[]>([]);
  const [triggerInput, setTriggerInput] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [handlerCode, setHandlerCode] = useState(DEFAULT_HANDLER);
  const [showHandler, setShowHandler] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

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

    const input: CreateSkillInput = {
      id,
      name,
      description: description || `${name} skill`,
      permissions,
      triggers,
      systemPrompt: systemPrompt || `# ${name}\n\nDescribe what this skill does.`,
      handlerCode: handlerCode || undefined,
    };

    const result = await createSkill(input);
    setCreating(false);

    if (result) {
      onCreated(result.id);
    } else {
      setError('Failed to create skill');
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="border-b border-border px-6 py-4">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-sm font-bold text-foreground">Create New Skill</h2>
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
              Skill ID (slug)
            </label>
            <input
              type="text"
              value={id}
              onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
              placeholder="my-skill"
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
              placeholder="My Skill"
              className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
            />
          </div>
        </div>

        {/* Description */}
        <div className="border border-border bg-card p-4">
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="What does this skill do?"
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-accent resize-y placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Permissions */}
        <div className="border border-border bg-card p-4">
          <div className="mb-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Required Permissions
          </div>
          <div className="flex flex-wrap gap-2">
            {PERMISSION_OPTIONS.map((perm) => {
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
          {triggers.length > 0 && (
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
          )}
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
            rows={6}
            placeholder="Define the skill's system prompt..."
            className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y placeholder:text-muted-foreground/50"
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
              rows={15}
              spellCheck={false}
              className="w-full border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed text-foreground outline-none focus:border-accent resize-y"
            />
          )}
        </div>

        {/* Submit */}
        <button
          onClick={handleCreate}
          disabled={creating || !id || !name}
          className="flex w-full items-center justify-center gap-2 border border-accent bg-accent/10 px-4 py-3 font-mono text-xs uppercase tracking-wider text-accent transition-colors hover:bg-accent/20 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {creating ? 'Creating...' : 'Create Skill'}
        </button>
      </div>
    </div>
  );
}
