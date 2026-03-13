import { useState, useCallback } from 'react';
import {
  Play,
  GitBranch,
  ChevronRight,
  ArrowLeft,
  AlertCircle,
  Plus,
  Settings,
} from 'lucide-react';
import type { WorkflowDefinition, WorkflowRun } from '@/lib/types';
import { WorkflowRunView } from './WorkflowRunView';

interface WorkflowPanelProps {
  definitions: WorkflowDefinition[];
  runs: WorkflowRun[];
  onStartWorkflow: (workflowId: string, inputs: Record<string, unknown>) => Promise<WorkflowRun | null>;
  onCancelRun: (runId: string) => Promise<void>;
  onCreateWorkflow?: () => void;
  onEditWorkflow?: (workflowId: string) => void;
  onBack: () => void;
}

type PanelView = 'list' | 'detail' | 'run';

export function WorkflowPanel({ definitions, runs, onStartWorkflow, onCancelRun, onCreateWorkflow, onEditWorkflow, onBack }: WorkflowPanelProps) {
  const [view, setView] = useState<PanelView>('list');
  const [selectedDef, setSelectedDef] = useState<WorkflowDefinition | null>(null);
  const [selectedRun, setSelectedRun] = useState<WorkflowRun | null>(null);
  const [inputValues, setInputValues] = useState<Record<string, string>>({});
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectDef = useCallback((def: WorkflowDefinition) => {
    setSelectedDef(def);
    setError(null);
    // Pre-fill defaults
    const defaults: Record<string, string> = {};
    for (const input of def.inputs) {
      if (input.default !== undefined) {
        defaults[input.name] = String(input.default);
      }
    }
    setInputValues(defaults);
    setView('detail');
  }, []);

  const handleSelectRun = useCallback((run: WorkflowRun) => {
    setSelectedRun(run);
    setView('run');
  }, []);

  const handleStart = useCallback(async () => {
    if (!selectedDef) return;
    setError(null);

    // Validate required inputs
    for (const input of selectedDef.inputs) {
      if (input.required && !inputValues[input.name]?.trim()) {
        setError(`Required input "${input.name}" is missing`);
        return;
      }
    }

    // Coerce types
    const coerced: Record<string, unknown> = {};
    for (const input of selectedDef.inputs) {
      const val = inputValues[input.name];
      if (val === undefined || val === '') continue;
      if (input.type === 'number') coerced[input.name] = Number(val);
      else if (input.type === 'boolean') coerced[input.name] = val === 'true';
      else coerced[input.name] = val;
    }

    setIsStarting(true);
    const run = await onStartWorkflow(selectedDef.id, coerced);
    setIsStarting(false);

    if (run) {
      setSelectedRun(run);
      setView('run');
    } else {
      setError('Failed to start workflow');
    }
  }, [selectedDef, inputValues, onStartWorkflow]);

  // Keep selectedRun in sync with live data
  const liveRun = selectedRun ? runs.find((r) => r.id === selectedRun.id) || selectedRun : null;

  // ─── Run detail view ──────────────────────────────────────────────
  if (view === 'run' && liveRun) {
    const def = definitions.find((d) => d.id === liveRun.workflowId);
    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2">
          <button onClick={() => setView('list')} className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <GitBranch className="h-4 w-4 text-accent" />
          <span className="font-mono text-sm font-bold text-foreground">
            {def?.name || liveRun.workflowId}
          </span>
          <span className={`ml-auto font-mono text-[9px] uppercase tracking-wider px-2 py-0.5 border ${
            liveRun.status === 'running' ? 'border-blue-400/30 text-blue-400' :
            liveRun.status === 'completed' ? 'border-green-400/30 text-green-400' :
            liveRun.status === 'failed' ? 'border-red-400/30 text-red-400' :
            'border-border text-muted-foreground'
          }`}>
            {liveRun.status}
          </span>
        </div>
        <WorkflowRunView
          run={liveRun}
          definition={def}
          onCancel={() => onCancelRun(liveRun.id)}
        />
      </div>
    );
  }

  // ─── Definition detail view ───────────────────────────────────────
  if (view === 'detail' && selectedDef) {
    const defRuns = runs.filter((r) => r.workflowId === selectedDef.id);
    const stepIds = Object.keys(selectedDef.steps);

    return (
      <div className="flex flex-1 flex-col overflow-y-auto">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2">
          <button onClick={() => setView('list')} className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <GitBranch className="h-4 w-4 text-accent" />
          <span className="font-mono text-sm font-bold text-foreground">{selectedDef.name}</span>
          {selectedDef.version && (
            <span className="font-mono text-[9px] text-muted-foreground">v{selectedDef.version}</span>
          )}
          {onEditWorkflow && (
            <button
              onClick={() => onEditWorkflow(selectedDef.id)}
              className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
              title="Edit workflow"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="px-4 py-3 space-y-4">
          {selectedDef.description && (
            <p className="font-mono text-xs text-muted-foreground">{selectedDef.description}</p>
          )}

          {/* Steps overview */}
          <div>
            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-2">
              Steps ({stepIds.length})
            </div>
            <div className="space-y-1">
              {stepIds.map((stepId) => {
                const step = selectedDef.steps[stepId];
                return (
                  <div key={stepId} className="border border-border px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-foreground/80">{stepId}</span>
                      <span className="font-mono text-[9px] text-accent">{step.agent}</span>
                      {step.optional && (
                        <span className="font-mono text-[8px] text-yellow-400 border border-yellow-400/30 px-1">optional</span>
                      )}
                    </div>
                    {step.dependsOn && step.dependsOn.length > 0 && (
                      <div className="font-mono text-[9px] text-muted-foreground mt-0.5">
                        depends on: {step.dependsOn.join(', ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Input form */}
          {selectedDef.inputs.length > 0 && (
            <div>
              <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-2">
                Inputs
              </div>
              <div className="space-y-2">
                {selectedDef.inputs.map((input) => (
                  <div key={input.name}>
                    <label className="flex items-center gap-1 font-mono text-[10px] text-foreground/80 mb-1">
                      {input.name}
                      {input.required && <span className="text-red-400">*</span>}
                      <span className="text-muted-foreground">({input.type})</span>
                    </label>
                    {input.type === 'boolean' ? (
                      <select
                        value={inputValues[input.name] || 'false'}
                        onChange={(e) => setInputValues((prev) => ({ ...prev, [input.name]: e.target.value }))}
                        className="w-full border border-border bg-background px-3 py-1.5 font-mono text-[11px] text-foreground focus:border-accent/50 focus:outline-none"
                      >
                        <option value="true">true</option>
                        <option value="false">false</option>
                      </select>
                    ) : (
                      <input
                        type={input.type === 'number' ? 'number' : 'text'}
                        value={inputValues[input.name] || ''}
                        onChange={(e) => setInputValues((prev) => ({ ...prev, [input.name]: e.target.value }))}
                        placeholder={input.default !== undefined ? String(input.default) : `Enter ${input.name}...`}
                        className="w-full border border-border bg-background px-3 py-1.5 font-mono text-[11px] text-foreground placeholder:text-muted-foreground focus:border-accent/50 focus:outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 border border-red-400/30 bg-red-400/5 px-3 py-2 font-mono text-[11px] text-red-400">
              <AlertCircle className="h-3 w-3 shrink-0" />
              {error}
            </div>
          )}

          <button
            onClick={handleStart}
            disabled={isStarting}
            className="flex items-center gap-2 border border-accent bg-accent/10 px-4 py-2 font-mono text-[11px] text-accent hover:bg-accent/20 transition-colors disabled:opacity-40"
          >
            <Play className="h-3 w-3" />
            {isStarting ? 'Starting...' : 'Run Workflow'}
          </button>

          {/* Recent runs */}
          {defRuns.length > 0 && (
            <div>
              <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-2">
                Recent Runs
              </div>
              <div className="space-y-1">
                {defRuns.slice(0, 10).map((run) => (
                  <button
                    key={run.id}
                    onClick={() => handleSelectRun(run)}
                    className="w-full flex items-center justify-between border border-border px-3 py-1.5 text-left hover:bg-secondary/50 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`inline-block h-1.5 w-1.5 rounded-full ${
                        run.status === 'running' ? 'bg-blue-400 animate-pulse' :
                        run.status === 'completed' ? 'bg-green-400' :
                        run.status === 'failed' ? 'bg-red-400' :
                        'bg-muted-foreground'
                      }`} />
                      <span className="font-mono text-[10px] text-foreground/80">
                        {run.id.slice(0, 8)}...
                      </span>
                    </div>
                    <span className="font-mono text-[9px] text-muted-foreground">
                      {run.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ─── List view ────────────────────────────────────────────────────
  const activeRuns = runs.filter((r) => r.status === 'running' || r.status === 'pending');

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <button onClick={onBack} className="text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <GitBranch className="h-4 w-4 text-accent" />
        <span className="font-mono text-sm font-bold text-foreground">Workflows</span>
        {activeRuns.length > 0 && (
          <span className="font-mono text-[9px] text-blue-400 border border-blue-400/30 px-1.5 py-0.5">
            {activeRuns.length} running
          </span>
        )}
        {onCreateWorkflow && (
          <button
            onClick={onCreateWorkflow}
            className="ml-auto flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-accent transition-colors hover:text-foreground"
            title="Create new workflow"
          >
            <Plus className="h-3 w-3" />
            NEW
          </button>
        )}
      </div>

      <div className="px-4 py-3 space-y-4">
        {/* Active runs */}
        {activeRuns.length > 0 && (
          <div>
            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-2">
              Active Runs
            </div>
            <div className="space-y-1">
              {activeRuns.map((run) => {
                const def = definitions.find((d) => d.id === run.workflowId);
                const completedSteps = Object.values(run.steps).filter((s) => s.status === 'completed').length;
                const totalSteps = Object.keys(run.steps).length;
                return (
                  <button
                    key={run.id}
                    onClick={() => handleSelectRun(run)}
                    className="w-full flex items-center justify-between border border-blue-400/20 bg-blue-400/5 px-3 py-2 text-left hover:bg-blue-400/10 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
                      <span className="font-mono text-[11px] text-foreground/80">{def?.name || run.workflowId}</span>
                    </div>
                    <span className="font-mono text-[9px] text-muted-foreground">
                      {completedSteps}/{totalSteps} steps
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Definitions */}
        <div>
          <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-2">
            Available Workflows
          </div>
          {definitions.length === 0 ? (
            <div className="font-mono text-[10px] text-muted-foreground px-2 py-4 text-center">
              No workflows defined. Add YAML files to the workflows/ directory.
            </div>
          ) : (
            <div className="space-y-1">
              {definitions.map((def) => (
                <button
                  key={def.id}
                  onClick={() => handleSelectDef(def)}
                  className="w-full flex items-center justify-between border border-border px-3 py-2 text-left hover:bg-secondary/50 transition-colors group"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <GitBranch className="h-3 w-3 text-muted-foreground group-hover:text-accent transition-colors" />
                      <span className="font-mono text-[11px] text-foreground/80 group-hover:text-foreground transition-colors">
                        {def.name}
                      </span>
                      {def.version && (
                        <span className="font-mono text-[8px] text-muted-foreground">v{def.version}</span>
                      )}
                    </div>
                    {def.description && (
                      <div className="font-mono text-[9px] text-muted-foreground mt-0.5 pl-5 truncate max-w-sm">
                        {def.description}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-[9px] text-muted-foreground">
                      {Object.keys(def.steps).length} steps
                    </span>
                    <ChevronRight className="h-3 w-3 text-muted-foreground" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Past runs */}
        {runs.filter((r) => r.status !== 'running' && r.status !== 'pending').length > 0 && (
          <div>
            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-2">
              Past Runs
            </div>
            <div className="space-y-1">
              {runs
                .filter((r) => r.status !== 'running' && r.status !== 'pending')
                .slice(0, 20)
                .map((run) => {
                  const def = definitions.find((d) => d.id === run.workflowId);
                  return (
                    <button
                      key={run.id}
                      onClick={() => handleSelectRun(run)}
                      className="w-full flex items-center justify-between border border-border px-3 py-1.5 text-left hover:bg-secondary/50 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`inline-block h-1.5 w-1.5 rounded-full ${
                          run.status === 'completed' ? 'bg-green-400' :
                          run.status === 'failed' ? 'bg-red-400' :
                          'bg-muted-foreground'
                        }`} />
                        <span className="font-mono text-[10px] text-foreground/80">
                          {def?.name || run.workflowId}
                        </span>
                      </div>
                      <span className="font-mono text-[9px] text-muted-foreground">
                        {run.status}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
