import {
  CheckCircle2,
  XCircle,
  Loader2,
  Clock,
  ArrowDown,
  StopCircle,
  AlertTriangle,
} from 'lucide-react';
import type { WorkflowRun, WorkflowDefinition, WorkflowStepStatus } from '@/lib/types';

interface WorkflowRunViewProps {
  run: WorkflowRun;
  definition?: WorkflowDefinition;
  onCancel: () => void;
}

const STATUS_STYLE: Record<WorkflowStepStatus, { icon: typeof Clock; color: string; bg: string; label: string }> = {
  pending: { icon: Clock, color: 'text-muted-foreground', bg: 'border-border bg-card', label: 'PENDING' },
  running: { icon: Loader2, color: 'text-blue-400', bg: 'border-blue-400/30 bg-blue-400/5', label: 'RUNNING' },
  completed: { icon: CheckCircle2, color: 'text-green-400', bg: 'border-green-400/30 bg-green-400/5', label: 'DONE' },
  failed: { icon: XCircle, color: 'text-red-400', bg: 'border-red-400/30 bg-red-400/5', label: 'FAILED' },
  skipped: { icon: AlertTriangle, color: 'text-yellow-400', bg: 'border-yellow-400/20 bg-yellow-400/5', label: 'SKIPPED' },
};

function formatDuration(startedAt?: string, completedAt?: string): string {
  if (!startedAt) return '';
  const start = new Date(startedAt).getTime();
  const end = completedAt ? new Date(completedAt).getTime() : Date.now();
  const ms = end - start;
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

export function WorkflowRunView({ run, definition, onCancel }: WorkflowRunViewProps) {
  const stepIds = Object.keys(run.steps);

  // Build dependency info from definition
  const deps = new Map<string, string[]>();
  if (definition) {
    for (const [id, step] of Object.entries(definition.steps)) {
      deps.set(id, step.dependsOn || []);
    }
  }

  // Find layers (topological sort for visual grouping)
  const layers: string[][] = [];
  const placed = new Set<string>();

  while (placed.size < stepIds.length) {
    const layer: string[] = [];
    for (const id of stepIds) {
      if (placed.has(id)) continue;
      const stepDeps = deps.get(id) || [];
      if (stepDeps.every((d) => placed.has(d))) {
        layer.push(id);
      }
    }
    if (layer.length === 0) {
      // Remaining steps have unsatisfied deps — add them anyway
      for (const id of stepIds) {
        if (!placed.has(id)) layer.push(id);
      }
    }
    for (const id of layer) placed.add(id);
    layers.push(layer);
  }

  const canCancel = run.status === 'running' || run.status === 'pending';

  return (
    <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
      {/* Run summary */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="font-mono text-[9px] text-muted-foreground">
          ID: {run.id.slice(0, 12)}...
        </span>
        {run.triggeredBy && (
          <span className="font-mono text-[9px] text-muted-foreground">
            by: {run.triggeredBy}
          </span>
        )}
        <span className="font-mono text-[9px] text-muted-foreground">
          started: {new Date(run.startedAt).toLocaleTimeString()}
        </span>
        {run.completedAt && (
          <span className="font-mono text-[9px] text-muted-foreground">
            duration: {formatDuration(run.startedAt, run.completedAt)}
          </span>
        )}
        {canCancel && (
          <button
            onClick={onCancel}
            className="flex items-center gap-1 border border-red-400/30 bg-red-400/10 px-2 py-0.5 font-mono text-[9px] text-red-400 hover:bg-red-400/20 transition-colors"
          >
            <StopCircle className="h-2.5 w-2.5" />
            Cancel
          </button>
        )}
      </div>

      {/* Error banner */}
      {run.error && (
        <div className="flex items-start gap-2 border border-red-400/30 bg-red-400/5 px-3 py-2">
          <XCircle className="h-3.5 w-3.5 text-red-400 shrink-0 mt-0.5" />
          <pre className="font-mono text-[10px] text-red-300/80 whitespace-pre-wrap">{run.error}</pre>
        </div>
      )}

      {/* DAG visualization */}
      <div className="space-y-2">
        {layers.map((layer, layerIdx) => (
          <div key={layerIdx}>
            {/* Arrow from previous layer */}
            {layerIdx > 0 && (
              <div className="flex justify-center py-1">
                <ArrowDown className="h-3 w-3 text-muted-foreground/40" />
              </div>
            )}

            {/* Layer: parallel steps side by side */}
            <div className={`flex gap-2 ${layer.length > 1 ? 'justify-center' : ''}`}>
              {layer.map((stepId) => {
                const state = run.steps[stepId];
                if (!state) return null;
                const style = STATUS_STYLE[state.status];
                const Icon = style.icon;
                const defStep = definition?.steps[stepId];

                return (
                  <div
                    key={stepId}
                    className={`border ${style.bg} flex-1 max-w-sm`}
                  >
                    {/* Step header */}
                    <div className="flex items-center gap-2 px-3 py-2">
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${style.color} ${state.status === 'running' ? 'animate-spin' : ''}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-foreground/80 font-bold">{stepId}</span>
                          <span className={`font-mono text-[8px] uppercase tracking-wider ${style.color}`}>
                            {style.label}
                          </span>
                        </div>
                        {defStep && (
                          <div className="font-mono text-[9px] text-accent mt-0.5">
                            agent: {defStep.agent}
                          </div>
                        )}
                      </div>
                      {state.startedAt && (
                        <span className="font-mono text-[8px] text-muted-foreground shrink-0">
                          {formatDuration(state.startedAt, state.completedAt)}
                        </span>
                      )}
                    </div>

                    {/* Step output / error */}
                    {(state.output || state.error) && (
                      <div className="border-t border-border/30 px-3 py-1.5">
                        {state.error && (
                          <pre className="font-mono text-[9px] text-red-300/80 whitespace-pre-wrap max-h-20 overflow-y-auto">
                            {state.error}
                          </pre>
                        )}
                        {state.output && !state.error && (
                          <pre className="font-mono text-[9px] text-foreground/60 whitespace-pre-wrap max-h-20 overflow-y-auto">
                            {state.output.length > 300 ? state.output.slice(0, 300) + '...' : state.output}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Inputs used */}
      {Object.keys(run.inputs).length > 0 && (
        <div>
          <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">
            Inputs
          </div>
          <div className="bg-background/50 border border-border/30 px-2 py-1.5">
            {Object.entries(run.inputs).map(([key, val]) => (
              <div key={key} className="flex gap-2 font-mono text-[10px] leading-relaxed">
                <span className="text-accent/70 shrink-0">{key}:</span>
                <span className="text-foreground/70 break-all">{String(val)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
