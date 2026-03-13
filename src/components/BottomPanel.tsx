import { useState } from 'react';
import { Bot, Check, Loader, Circle, ListTodo, Users, ShieldCheck, Clock, GitBranch, ChevronDown, ChevronRight } from 'lucide-react';
import type { AgentStatus, PlanStep, HierarchicalPlanData, PlanStepV2Data } from '@/lib/types';

interface BottomPanelProps {
  agentStatus: AgentStatus;
  agentName?: string;
  planSteps?: PlanStep[];
  hierarchicalPlan?: HierarchicalPlanData | null;
}

// ─── Lifecycle Stages ─────────────────────────────────────────

interface Stage {
  key: string;
  label: string;
  completedLabel: string;
}

const STAGES: Stage[] = [
  { key: 'assembling', label: 'ASSEMBLING CONTEXT', completedLabel: 'CONTEXT READY' },
  { key: 'inferring', label: 'THINKING', completedLabel: 'THINKING COMPLETE' },
];

const STATUS_TO_STAGE_INDEX: Record<string, number> = {
  assembling: 0,
  inferring: 1,
};

// ─── Step status helpers ──────────────────────────────────────

function StepStatusIcon({ status }: { status: string }) {
  switch (status) {
    case 'completed':
      return <Check className="h-2.5 w-2.5 text-green-400 shrink-0" />;
    case 'in_progress':
      return <Loader className="h-2.5 w-2.5 text-accent animate-spin shrink-0" />;
    case 'delegated':
      return <Users className="h-2.5 w-2.5 text-blue-400 shrink-0" />;
    case 'awaiting_approval':
      return <ShieldCheck className="h-2.5 w-2.5 text-yellow-400 animate-pulse shrink-0" />;
    case 'failed':
      return <span className="h-2.5 w-2.5 text-red-400 shrink-0 font-mono text-[9px] leading-none flex items-center justify-center">!</span>;
    case 'skipped':
      return <span className="h-2.5 w-2.5 text-muted-foreground/40 shrink-0 font-mono text-[9px] leading-none flex items-center justify-center">-</span>;
    case 'ready':
      return <Circle className="h-2.5 w-2.5 text-accent/60 shrink-0" />;
    default:
      return <Circle className="h-2.5 w-2.5 text-muted-foreground/50 shrink-0" />;
  }
}

function stepOpacity(status: string): string {
  switch (status) {
    case 'in_progress':
    case 'delegated':
    case 'awaiting_approval':
      return 'opacity-100';
    case 'completed':
      return 'opacity-50';
    case 'failed':
      return 'opacity-60';
    case 'skipped':
      return 'opacity-30';
    default:
      return 'opacity-40';
  }
}

function stepTextColor(status: string): string {
  switch (status) {
    case 'in_progress':
      return 'text-foreground';
    case 'completed':
      return 'text-muted-foreground line-through';
    case 'failed':
      return 'text-red-400';
    case 'delegated':
      return 'text-blue-300';
    case 'awaiting_approval':
      return 'text-yellow-300';
    default:
      return 'text-muted-foreground/70';
  }
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

// ─── Hierarchical step (recursive) ────────────────────────────

function HierarchicalStep({ step, allSteps, depth }: { step: PlanStepV2Data; allSteps: Record<string, PlanStepV2Data>; depth: number }) {
  const children = step.children?.map(id => allSteps[id]).filter(Boolean) || [];
  const hasChildren = children.length > 0;

  return (
    <div>
      <div
        className={`flex items-center gap-2 transition-all duration-300 ${stepOpacity(step.status)}`}
        style={{ paddingLeft: `${depth * 12}px` }}
      >
        <StepStatusIcon status={step.status} />
        <span className={`font-mono text-[10px] leading-tight transition-colors duration-300 ${stepTextColor(step.status)}`}>
          {step.label}
        </span>

        {step.delegation && (
          <span className="flex items-center gap-0.5 font-mono text-[8px] text-blue-400/80" title={`Delegated to ${step.delegation.agentId}`}>
            <GitBranch className="h-2 w-2" />
            {step.delegation.agentId}
          </span>
        )}

        {step.approval?.required && step.status === 'awaiting_approval' && (
          <span className="font-mono text-[8px] text-yellow-400/80 border border-yellow-400/30 px-1 py-0">
            APPROVAL
          </span>
        )}

        {step.metrics?.durationMs != null && step.status === 'completed' && (
          <span className="flex items-center gap-0.5 font-mono text-[8px] text-muted-foreground/60">
            <Clock className="h-2 w-2" />
            {formatDuration(step.metrics.durationMs)}
          </span>
        )}
      </div>

      {hasChildren && (
        <div className="space-y-1 mt-1">
          {children.map(child => (
            <HierarchicalStep key={child.id} step={child} allSteps={allSteps} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Compact Plan View ────────────────────────────────────────

function CompactPlanView({ plan }: { plan: HierarchicalPlanData }) {
  const rootSteps = plan.rootStepIds.map(id => plan.steps[id]).filter(Boolean);
  const { stepsCompleted, stepsTotal } = plan.metrics;

  return (
    <>
      <div className="my-2 border-t border-border/50" />
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <ListTodo className="h-3 w-3 text-muted-foreground" />
          <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
            {plan.title || 'Plan'}
          </span>
        </div>
        <span className="font-mono text-[8px] text-muted-foreground/60">
          {stepsCompleted}/{stepsTotal}
        </span>
      </div>
      <div className="space-y-1">
        {rootSteps.map(step => (
          <HierarchicalStep key={step.id} step={step} allSteps={plan.steps} depth={0} />
        ))}
      </div>
      {plan.metrics.totalDurationMs != null && plan.status === 'completed' && (
        <div className="mt-2 pt-1.5 border-t border-border/30 flex items-center gap-3 font-mono text-[8px] text-muted-foreground/50">
          <span className="flex items-center gap-0.5">
            <Clock className="h-2 w-2" />
            {formatDuration(plan.metrics.totalDurationMs)}
          </span>
          {plan.metrics.totalToolCalls > 0 && (
            <span>{plan.metrics.totalToolCalls} tools</span>
          )}
          {plan.metrics.totalCompletionTokens > 0 && (
            <span>{(plan.metrics.totalPromptTokens + plan.metrics.totalCompletionTokens).toLocaleString()} tok</span>
          )}
        </div>
      )}
    </>
  );
}

// ─── Main BottomPanel ─────────────────────────────────────────

export function BottomPanel({ agentStatus, agentName, planSteps, hierarchicalPlan }: BottomPanelProps) {
  const [collapsed, setCollapsed] = useState(true);

  const isThinking = agentStatus === 'assembling' || agentStatus === 'inferring';
  const hasFlatPlan = planSteps && planSteps.length > 0;
  const hasHierarchicalPlan = hierarchicalPlan && Object.keys(hierarchicalPlan.steps).length > 0;
  const planHasActiveSteps = hasHierarchicalPlan
    ? Object.values(hierarchicalPlan.steps).some(s => !['completed', 'failed', 'skipped'].includes(s.status))
    : hasFlatPlan && planSteps.some((s) => s.status !== 'completed');

  // Don't render if nothing to show
  if (!isThinking && !planHasActiveSteps) return null;

  const activeIndex = STATUS_TO_STAGE_INDEX[agentStatus] ?? STAGES.length;

  // Summarize current state for collapsed header
  const currentStage = isThinking
    ? STAGES[activeIndex]?.label || 'THINKING'
    : undefined;

  const completedCount = hasHierarchicalPlan
    ? Object.values(hierarchicalPlan.steps).filter(s => s.status === 'completed').length
    : hasFlatPlan
      ? planSteps.filter(s => s.status === 'completed').length
      : 0;
  const totalCount = hasHierarchicalPlan
    ? Object.keys(hierarchicalPlan.steps).length
    : hasFlatPlan
      ? planSteps.length
      : 0;

  return (
    <div className="border-t border-border bg-card">
      {/* Clickable header — always visible */}
      <button
        onClick={() => setCollapsed(c => !c)}
        className="flex w-full items-center gap-2 px-4 py-2 text-left transition-colors hover:bg-accent/5"
      >
        {collapsed
          ? <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0" />
          : <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />}
        <Bot className="h-3 w-3 text-accent shrink-0" />
        <span className="font-mono text-[9px] uppercase tracking-wider text-accent">
          {agentName || 'Agent'}
        </span>
        {(isThinking || planHasActiveSteps) && (
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-75 animate-ping" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
          </span>
        )}

        {/* Collapsed summary */}
        {collapsed && (
          <span className="ml-auto flex items-center gap-2">
            {currentStage && (
              <span className="flex items-center gap-1 font-mono text-[9px] text-accent">
                <Loader className="h-2.5 w-2.5 animate-spin" />
                {currentStage}
              </span>
            )}
            {totalCount > 0 && (
              <span className="font-mono text-[9px] text-muted-foreground">
                {completedCount}/{totalCount} steps
              </span>
            )}
          </span>
        )}
      </button>

      {/* Collapsible body */}
      {!collapsed && (
        <div className="px-4 pb-3 max-h-64 overflow-y-auto">
          {/* Lifecycle stage list */}
          {isThinking && (
            <div className="space-y-1">
              {STAGES.map((stage, i) => {
                const isCompleted = i < activeIndex;
                const isActive = i === activeIndex;

                return (
                  <div
                    key={stage.key}
                    className={`flex items-center gap-2 transition-all duration-300 ${
                      isActive ? 'opacity-100' : isCompleted ? 'opacity-50' : 'opacity-30'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="h-3 w-3 text-accent shrink-0" />
                    ) : isActive ? (
                      <Loader className="h-3 w-3 text-accent animate-spin shrink-0" />
                    ) : (
                      <Circle className="h-3 w-3 text-muted-foreground/30 shrink-0" />
                    )}
                    <span
                      className={`font-mono text-[10px] uppercase tracking-wider transition-colors duration-300 ${
                        isActive ? 'text-accent' : 'text-muted-foreground'
                      }`}
                    >
                      {isCompleted ? stage.completedLabel : stage.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Hierarchical plan */}
          {hasHierarchicalPlan && (
            <CompactPlanView plan={hierarchicalPlan} />
          )}

          {/* Flat plan fallback */}
          {!hasHierarchicalPlan && hasFlatPlan && (
            <>
              <div className="my-2 border-t border-border/50" />
              <div className="flex items-center gap-1.5 mb-2">
                <ListTodo className="h-3 w-3 text-muted-foreground" />
                <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                  Plan
                </span>
              </div>
              <div className="space-y-1">
                {planSteps.map((step) => (
                  <div
                    key={step.id}
                    className={`flex items-center gap-2 transition-all duration-300 ${
                      step.status === 'in_progress'
                        ? 'opacity-100'
                        : step.status === 'completed'
                          ? 'opacity-50'
                          : step.status === 'failed'
                            ? 'opacity-60'
                            : 'opacity-40'
                    }`}
                  >
                    {step.status === 'completed' && (
                      <Check className="h-2.5 w-2.5 text-green-400 shrink-0" />
                    )}
                    {step.status === 'in_progress' && (
                      <Loader className="h-2.5 w-2.5 text-accent animate-spin shrink-0" />
                    )}
                    {step.status === 'pending' && (
                      <Circle className="h-2.5 w-2.5 text-muted-foreground/50 shrink-0" />
                    )}
                    {step.status === 'failed' && (
                      <span className="h-2.5 w-2.5 text-red-400 shrink-0 font-mono text-[9px] leading-none flex items-center justify-center">!</span>
                    )}
                    <span
                      className={`font-mono text-[10px] leading-tight transition-colors duration-300 ${
                        step.status === 'in_progress'
                          ? 'text-foreground'
                          : step.status === 'completed'
                            ? 'text-muted-foreground line-through'
                            : step.status === 'failed'
                              ? 'text-red-400'
                              : 'text-muted-foreground/70'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
