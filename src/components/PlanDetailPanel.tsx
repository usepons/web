import { useCallback } from 'react';
import {
  ArrowLeft,
  ListTodo,
  Check,
  Loader,
  Circle,
  Users,
  ShieldCheck,
  Clock,
  GitBranch,
  XCircle,
  Cpu,
  Wrench,
  Database,
} from 'lucide-react';
import type { HierarchicalPlanData, PlanStepV2Data } from '@/lib/types';

interface PlanDetailPanelProps {
  plans: HierarchicalPlanData[];
  onCancelPlan: (planId: string) => Promise<void>;
  onBack: () => void;
}

function StepStatusIcon({ status }: { status: string }) {
  switch (status) {
    case 'completed':
      return <Check className="h-3 w-3 text-green-400 shrink-0" />;
    case 'in_progress':
      return <Loader className="h-3 w-3 text-accent animate-spin shrink-0" />;
    case 'delegated':
      return <Users className="h-3 w-3 text-blue-400 shrink-0" />;
    case 'awaiting_approval':
      return <ShieldCheck className="h-3 w-3 text-yellow-400 animate-pulse shrink-0" />;
    case 'failed':
      return <XCircle className="h-3 w-3 text-red-400 shrink-0" />;
    case 'skipped':
      return <span className="h-3 w-3 text-muted-foreground/40 shrink-0 font-mono text-[10px] leading-none flex items-center justify-center">-</span>;
    case 'ready':
      return <Circle className="h-3 w-3 text-accent/60 shrink-0" />;
    default:
      return <Circle className="h-3 w-3 text-muted-foreground/50 shrink-0" />;
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case 'in_progress': return 'In Progress';
    case 'awaiting_approval': return 'Awaiting Approval';
    default: return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

function PlanStatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    pending: 'border-muted-foreground/30 text-muted-foreground',
    running: 'border-accent/50 text-accent',
    completed: 'border-green-400/50 text-green-400',
    failed: 'border-red-400/50 text-red-400',
    cancelled: 'border-muted-foreground/30 text-muted-foreground',
  };

  return (
    <span className={`px-1.5 py-0.5 border font-mono text-[9px] uppercase ${colors[status] || colors.pending}`}>
      {status}
    </span>
  );
}

function StepCard({ step, allSteps, depth }: { step: PlanStepV2Data; allSteps: Record<string, PlanStepV2Data>; depth: number }) {
  const children = step.children?.map(id => allSteps[id]).filter(Boolean) || [];

  return (
    <div style={{ paddingLeft: `${depth * 16}px` }}>
      <div className="border border-border bg-card/50 p-3 mb-1.5">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <StepStatusIcon status={step.status} />
            <span className="font-mono text-xs text-foreground">{step.label}</span>
          </div>
          <span className={`font-mono text-[9px] uppercase ${
            step.status === 'completed' ? 'text-green-400' :
            step.status === 'failed' ? 'text-red-400' :
            step.status === 'in_progress' ? 'text-accent' :
            'text-muted-foreground'
          }`}>
            {statusLabel(step.status)}
          </span>
        </div>

        {step.description && (
          <p className="font-mono text-[10px] text-muted-foreground mb-1.5 pl-5">{step.description}</p>
        )}

        <div className="flex items-center gap-3 pl-5 font-mono text-[9px] text-muted-foreground/60 flex-wrap">
          {/* Delegation info */}
          {step.delegation && (
            <span className="flex items-center gap-1 text-blue-400/70">
              <GitBranch className="h-2.5 w-2.5" />
              {step.delegation.agentId}
            </span>
          )}

          {/* Approval info */}
          {step.approval?.required && (
            <span className="flex items-center gap-1 text-yellow-400/70">
              <ShieldCheck className="h-2.5 w-2.5" />
              {step.approval.reason || 'Requires approval'}
            </span>
          )}

          {/* Dependencies */}
          {step.dependsOn && step.dependsOn.length > 0 && (
            <span className="text-muted-foreground/40">
              depends: {step.dependsOn.map(id => allSteps[id]?.label || id).join(', ')}
            </span>
          )}

          {/* Metrics */}
          {step.metrics?.durationMs != null && (
            <span className="flex items-center gap-0.5">
              <Clock className="h-2.5 w-2.5" />
              {formatDuration(step.metrics.durationMs)}
            </span>
          )}
          {step.metrics?.toolCalls != null && step.metrics.toolCalls > 0 && (
            <span className="flex items-center gap-0.5">
              <Wrench className="h-2.5 w-2.5" />
              {step.metrics.toolCalls} tools
            </span>
          )}
        </div>

        {/* Error */}
        {step.error && (
          <div className="mt-1.5 pl-5 font-mono text-[10px] text-red-400/80 truncate" title={step.error}>
            {step.error}
          </div>
        )}

        {/* Output preview */}
        {step.output && step.status === 'completed' && (
          <div className="mt-1.5 pl-5 font-mono text-[10px] text-muted-foreground/50 truncate" title={step.output}>
            {step.output.slice(0, 120)}{step.output.length > 120 ? '...' : ''}
          </div>
        )}
      </div>

      {/* Children */}
      {children.map(child => (
        <StepCard key={child.id} step={child} allSteps={allSteps} depth={depth + 1} />
      ))}
    </div>
  );
}

function PlanView({ plan, onCancel }: { plan: HierarchicalPlanData; onCancel: () => void }) {
  const rootSteps = plan.rootStepIds.map(id => plan.steps[id]).filter(Boolean);
  const m = plan.metrics;
  const isRunning = plan.status === 'running' || plan.status === 'pending';

  return (
    <div>
      {/* Plan header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-mono text-sm font-bold text-foreground">{plan.title}</h3>
          <p className="font-mono text-[10px] text-muted-foreground mt-0.5">{plan.userRequest}</p>
        </div>
        <div className="flex items-center gap-2">
          <PlanStatusBadge status={plan.status} />
          {isRunning && (
            <button
              onClick={onCancel}
              className="px-2 py-1 border border-red-400/30 font-mono text-[9px] text-red-400 hover:bg-red-400/10 transition-colors"
            >
              CANCEL
            </button>
          )}
        </div>
      </div>

      {/* Metrics summary */}
      <div className="flex items-center gap-4 mb-4 flex-wrap font-mono text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <ListTodo className="h-3 w-3" />
          {m.stepsCompleted}/{m.stepsTotal} steps
        </span>
        {m.stepsFailed > 0 && (
          <span className="flex items-center gap-1 text-red-400">
            <XCircle className="h-3 w-3" />
            {m.stepsFailed} failed
          </span>
        )}
        {m.totalDurationMs != null && (
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {formatDuration(m.totalDurationMs)}
          </span>
        )}
        {m.totalToolCalls > 0 && (
          <span className="flex items-center gap-1">
            <Wrench className="h-3 w-3" />
            {m.totalToolCalls} tools
          </span>
        )}
        {(m.totalPromptTokens + m.totalCompletionTokens) > 0 && (
          <span className="flex items-center gap-1">
            <Database className="h-3 w-3" />
            {(m.totalPromptTokens + m.totalCompletionTokens).toLocaleString()} tok
          </span>
        )}
        <span className="flex items-center gap-1">
          <Cpu className="h-3 w-3" />
          {plan.agentId}
        </span>
      </div>

      {/* Steps */}
      <div>
        {rootSteps.map(step => (
          <StepCard key={step.id} step={step} allSteps={plan.steps} depth={0} />
        ))}
      </div>
    </div>
  );
}

export function PlanDetailPanel({ plans, onCancelPlan, onBack }: PlanDetailPanelProps) {
  const handleCancel = useCallback((planId: string) => {
    onCancelPlan(planId);
  }, [onCancelPlan]);

  // Sort plans: running first, then by most recent
  const sortedPlans = [...plans].sort((a, b) => {
    const statusOrder: Record<string, number> = { running: 0, pending: 1, completed: 2, failed: 3, cancelled: 4 };
    const aDiff = (statusOrder[a.status] ?? 5) - (statusOrder[b.status] ?? 5);
    if (aDiff !== 0) return aDiff;
    return new Date(b.metrics.createdAt).getTime() - new Date(a.metrics.createdAt).getTime();
  });

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <ListTodo className="h-4 w-4 text-accent" />
            <h2 className="font-mono text-sm font-bold text-foreground">Plans</h2>
            {plans.length > 0 && (
              <span className="font-mono text-[10px] text-muted-foreground">({plans.length})</span>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {sortedPlans.length === 0 ? (
          <div className="text-center py-12">
            <ListTodo className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
            <p className="font-mono text-xs text-muted-foreground">No plans yet</p>
            <p className="font-mono text-[10px] text-muted-foreground/60 mt-1">
              Plans are created automatically when agents decompose complex tasks.
            </p>
          </div>
        ) : (
          <div className="space-y-6 max-w-3xl mx-auto">
            {sortedPlans.map(plan => (
              <PlanView
                key={plan.id}
                plan={plan}
                onCancel={() => handleCancel(plan.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
