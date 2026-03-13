import { useState } from 'react';
import { X, Plus, Trash2, GitBranch } from 'lucide-react';
import type { CreateWorkflowInput, WorkflowDefinition, AgentInfo } from '@/lib/types';

interface CreateWorkflowModalProps {
  createWorkflow: (input: CreateWorkflowInput) => Promise<WorkflowDefinition | null>;
  agents: AgentInfo[];
  onCreated: (workflowId: string) => void;
  onClose: () => void;
}

interface InputRow {
  name: string;
  type: 'string' | 'number' | 'boolean';
  required: boolean;
  default: string;
}

interface StepRow {
  stepId: string;
  agent: string;
  task: string;
  dependsOn: string[];
  timeout: string;
  optional: boolean;
}

export function CreateWorkflowModal({ createWorkflow, agents, onCreated, onClose }: CreateWorkflowModalProps) {
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [version, setVersion] = useState('1.0');
  const [inputs, setInputs] = useState<InputRow[]>([]);
  const [steps, setSteps] = useState<StepRow[]>([
    { stepId: '', agent: agents[0]?.id || '', task: '', dependsOn: [], timeout: '', optional: false },
  ]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  // ─── Input management ──────────────────────────────────────

  const addInput = () => {
    setInputs((prev) => [...prev, { name: '', type: 'string', required: false, default: '' }]);
  };

  const removeInput = (idx: number) => {
    setInputs((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateInput = (idx: number, field: keyof InputRow, value: string | boolean) => {
    setInputs((prev) => prev.map((inp, i) => (i === idx ? { ...inp, [field]: value } : inp)));
  };

  // ─── Step management ───────────────────────────────────────

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      { stepId: '', agent: agents[0]?.id || '', task: '', dependsOn: [], timeout: '', optional: false },
    ]);
  };

  const removeStep = (idx: number) => {
    const removedId = steps[idx]?.stepId;
    setSteps((prev) => {
      const updated = prev.filter((_, i) => i !== idx);
      // Clean up dependsOn references to the removed step
      if (removedId) {
        return updated.map((s) => ({
          ...s,
          dependsOn: s.dependsOn.filter((d) => d !== removedId),
        }));
      }
      return updated;
    });
  };

  const updateStep = (idx: number, field: keyof StepRow, value: string | string[] | boolean) => {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)));
  };

  const toggleDependency = (stepIdx: number, depId: string) => {
    setSteps((prev) =>
      prev.map((s, i) => {
        if (i !== stepIdx) return s;
        const deps = s.dependsOn.includes(depId)
          ? s.dependsOn.filter((d) => d !== depId)
          : [...s.dependsOn, depId];
        return { ...s, dependsOn: deps };
      }),
    );
  };

  // ─── Submit ────────────────────────────────────────────────

  const handleCreate = async () => {
    if (!id || !name) {
      setError('ID and name are required');
      return;
    }
    if (!/^[a-z0-9-]+$/.test(id)) {
      setError('ID must be lowercase letters, numbers, and hyphens only');
      return;
    }

    // Validate steps
    const validSteps = steps.filter((s) => s.stepId && s.agent && s.task);
    if (validSteps.length === 0) {
      setError('At least one step with ID, agent, and task is required');
      return;
    }

    // Check for duplicate step IDs
    const stepIds = validSteps.map((s) => s.stepId);
    const uniqueIds = new Set(stepIds);
    if (uniqueIds.size !== stepIds.length) {
      setError('Step IDs must be unique');
      return;
    }

    // Check for duplicate input names
    const validInputs = inputs.filter((inp) => inp.name.trim());
    const inputNames = validInputs.map((inp) => inp.name.trim());
    const uniqueInputNames = new Set(inputNames);
    if (uniqueInputNames.size !== inputNames.length) {
      setError('Input names must be unique');
      return;
    }

    // Build the payload
    const stepsRecord: Record<string, { agent: string; task: string; dependsOn?: string[]; timeout?: number; optional?: boolean }> = {};
    for (const step of validSteps) {
      stepsRecord[step.stepId] = {
        agent: step.agent,
        task: step.task,
        ...(step.dependsOn.length > 0 ? { dependsOn: step.dependsOn } : {}),
        ...(step.timeout ? { timeout: parseInt(step.timeout, 10) } : {}),
        ...(step.optional ? { optional: true } : {}),
      };
    }

    const inputsArr = validInputs.map((inp) => ({
      name: inp.name.trim(),
      type: inp.type,
      ...(inp.required ? { required: true as const } : {}),
      ...(inp.default ? { default: inp.type === 'number' ? Number(inp.default) : inp.type === 'boolean' ? inp.default === 'true' : inp.default } : {}),
    }));

    setCreating(true);
    setError('');

    const input: CreateWorkflowInput = {
      id,
      name,
      description: description || undefined,
      version: version || undefined,
      inputs: inputsArr,
      steps: stepsRecord,
    };

    const result = await createWorkflow(input);
    setCreating(false);

    if (result) {
      onCreated(result.id);
    } else {
      setError('Failed to create workflow');
    }
  };

  // Available step IDs for dependency selection (excludes self)
  const getAvailableStepIds = (currentIdx: number) =>
    steps.filter((s, i) => i !== currentIdx && s.stepId.trim()).map((s) => s.stepId);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="border-b border-border px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-accent" />
            <h2 className="font-mono text-sm font-bold text-foreground">Create New Workflow</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground transition-colors hover:text-foreground">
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
              Workflow ID (slug)
            </label>
            <input
              type="text"
              value={id}
              onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
              placeholder="my-workflow"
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
              placeholder="My Workflow"
              className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
            />
          </div>
        </div>

        {/* Metadata */}
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div className="border border-border bg-card p-4">
            <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="What does this workflow do?"
              className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-accent resize-y placeholder:text-muted-foreground/50"
            />
          </div>
          <div className="border border-border bg-card p-4 w-32">
            <label className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Version
            </label>
            <input
              type="text"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="1.0"
              className="w-full border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
            />
          </div>
        </div>

        {/* Inputs */}
        <div className="border border-border bg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Inputs
            </div>
            <button
              onClick={addInput}
              className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-accent transition-colors hover:text-foreground"
            >
              <Plus className="h-3 w-3" />
              Add
            </button>
          </div>
          {inputs.length === 0 ? (
            <div className="font-mono text-[10px] text-muted-foreground/60 py-1">
              No inputs defined. Click Add to create template variables.
            </div>
          ) : (
            <div className="space-y-2">
              {inputs.map((inp, idx) => (
                <div key={idx} className="flex items-center gap-2 border border-border/50 p-2">
                  <input
                    type="text"
                    value={inp.name}
                    onChange={(e) => updateInput(idx, 'name', e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                    placeholder="paramName"
                    className="flex-1 border border-border bg-background px-2 py-1 font-mono text-[11px] text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
                  />
                  <select
                    value={inp.type}
                    onChange={(e) => updateInput(idx, 'type', e.target.value)}
                    className="border border-border bg-background px-2 py-1 font-mono text-[11px] text-foreground outline-none focus:border-accent"
                  >
                    <option value="string">string</option>
                    <option value="number">number</option>
                    <option value="boolean">boolean</option>
                  </select>
                  <label className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inp.required}
                      onChange={(e) => updateInput(idx, 'required', e.target.checked)}
                      className="accent-accent"
                    />
                    req
                  </label>
                  <input
                    type="text"
                    value={inp.default}
                    onChange={(e) => updateInput(idx, 'default', e.target.value)}
                    placeholder="default"
                    className="w-24 border border-border bg-background px-2 py-1 font-mono text-[11px] text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
                  />
                  <button
                    onClick={() => removeInput(idx)}
                    className="text-muted-foreground hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Steps */}
        <div className="border border-border bg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Steps
            </div>
            <button
              onClick={addStep}
              className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-accent transition-colors hover:text-foreground"
            >
              <Plus className="h-3 w-3" />
              Add Step
            </button>
          </div>
          <div className="space-y-3">
            {steps.map((step, idx) => {
              const availableDeps = getAvailableStepIds(idx);
              return (
                <div key={idx} className="border border-border/50 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                      Step {idx + 1}
                    </span>
                    {steps.length > 1 && (
                      <button
                        onClick={() => removeStep(idx)}
                        className="text-muted-foreground hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {/* Step ID + Agent */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block font-mono text-[9px] text-muted-foreground">Step ID</label>
                      <input
                        type="text"
                        value={step.stepId}
                        onChange={(e) => updateStep(idx, 'stepId', e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ''))}
                        placeholder="step-name"
                        className="w-full border border-border bg-background px-2 py-1.5 font-mono text-[11px] text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[9px] text-muted-foreground">Agent</label>
                      <select
                        value={step.agent}
                        onChange={(e) => updateStep(idx, 'agent', e.target.value)}
                        className="w-full border border-border bg-background px-2 py-1.5 font-mono text-[11px] text-foreground outline-none focus:border-accent"
                      >
                        {agents.length === 0 && <option value="">No agents available</option>}
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Task */}
                  <div>
                    <label className="mb-1 block font-mono text-[9px] text-muted-foreground">
                      Task Prompt
                      <span className="ml-2 text-muted-foreground/50">
                        {'Use {{inputName}} and {{steps.X.output}} for templates'}
                      </span>
                    </label>
                    <textarea
                      value={step.task}
                      onChange={(e) => updateStep(idx, 'task', e.target.value)}
                      rows={4}
                      placeholder="Describe what the agent should do in this step..."
                      className="w-full border border-border bg-background px-2 py-1.5 font-mono text-[11px] leading-relaxed text-foreground outline-none focus:border-accent resize-y placeholder:text-muted-foreground/50"
                    />
                  </div>

                  {/* Dependencies + Options */}
                  <div className="flex items-start gap-4">
                    {/* Depends On */}
                    {availableDeps.length > 0 && (
                      <div>
                        <label className="mb-1 block font-mono text-[9px] text-muted-foreground">Depends On</label>
                        <div className="flex flex-wrap gap-1.5">
                          {availableDeps.map((depId) => {
                            const active = step.dependsOn.includes(depId);
                            return (
                              <button
                                key={depId}
                                onClick={() => toggleDependency(idx, depId)}
                                className={`border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                                  active
                                    ? 'border-accent/50 bg-accent/10 text-accent'
                                    : 'border-border text-muted-foreground hover:bg-secondary/50'
                                }`}
                              >
                                {depId}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Timeout */}
                    <div className="w-28">
                      <label className="mb-1 block font-mono text-[9px] text-muted-foreground">Timeout (ms)</label>
                      <input
                        type="number"
                        value={step.timeout}
                        onChange={(e) => updateStep(idx, 'timeout', e.target.value)}
                        placeholder="600000"
                        className="w-full border border-border bg-background px-2 py-1 font-mono text-[11px] text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
                      />
                    </div>

                    {/* Optional */}
                    <div className="pt-4">
                      <label className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={step.optional}
                          onChange={(e) => updateStep(idx, 'optional', e.target.checked)}
                          className="accent-accent"
                        />
                        Optional
                      </label>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Submit */}
        <button
          onClick={handleCreate}
          disabled={creating || !id || !name}
          className="flex w-full items-center justify-center gap-2 border border-accent bg-accent/10 px-4 py-3 font-mono text-xs uppercase tracking-wider text-accent transition-colors hover:bg-accent/20 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {creating ? 'Creating...' : 'Create Workflow'}
        </button>
      </div>
    </div>
  );
}
