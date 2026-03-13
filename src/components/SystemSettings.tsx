import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, Save, X, AlertTriangle, RotateCcw } from 'lucide-react';
import { ConfigField } from './ConfigField';
import { GatewaySettings } from './GatewaySettings';
import type { ConfigSchema, ConfigUpdateResult } from '@/lib/types';

interface SystemSettingsProps {
  config: Record<string, unknown> | null;
  schema: ConfigSchema | null;
  onSave: (patch: Record<string, unknown>) => Promise<ConfigUpdateResult | null>;
  restartRequired: string[];
  onDismissRestart: () => void;
  onBack: () => void;
  loading?: boolean;
}

// Deep clone helper
function clone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

// Get nested value by dot-path
function getPath(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

// Set nested value by dot-path
function setPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let current: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (current[parts[i]] === undefined || current[parts[i]] === null || typeof current[parts[i]] !== 'object') {
      current[parts[i]] = {};
    }
    current = current[parts[i]] as Record<string, unknown>;
  }
  current[parts[parts.length - 1]] = value;
}

// Compute diff between original and modified config
function computeDiff(original: Record<string, unknown>, modified: Record<string, unknown>): Record<string, unknown> {
  const diff: Record<string, unknown> = {};
  for (const key of Object.keys(modified)) {
    const orig = original[key];
    const mod = modified[key];
    if (JSON.stringify(orig) !== JSON.stringify(mod)) {
      if (typeof mod === 'object' && mod !== null && !Array.isArray(mod) && typeof orig === 'object' && orig !== null && !Array.isArray(orig)) {
        const nested = computeDiff(orig as Record<string, unknown>, mod as Record<string, unknown>);
        if (Object.keys(nested).length > 0) diff[key] = nested;
      } else {
        diff[key] = mod;
      }
    }
  }
  return diff;
}

// Section config for display
const SECTIONS = [
  { key: 'gateway', label: 'Gateway', description: 'Server, authentication, sessions, and lane configuration' },
  { key: 'models', label: 'Models', description: 'LLM providers, default models, planning, and embedding' },
  { key: 'limits', label: 'Limits', description: 'Per-agent, per-session, and global resource constraints' },
  { key: 'memory', label: 'Memory', description: 'Semantic search weights and indexing' },
  { key: 'scheduler', label: 'Scheduler', description: 'Task scheduling and morning briefings' },
  { key: 'interactions', label: 'Interactions', description: 'Approval and question system settings' },
  { key: 'plans', label: 'Plans', description: 'Hierarchical plan execution settings' },
  { key: 'sessionPolicy', label: 'Session Policy', description: 'Session reset rules and DM scoping' },
  { key: 'presence', label: 'Presence', description: 'Real-time client tracking thresholds' },
  { key: 'sandbox', label: 'Sandbox', description: 'Docker-based tool isolation' },
  { key: 'failover', label: 'Failover', description: 'Model failover and auth profile rotation' },
] as const;

export function SystemSettings({
  config: originalConfig,
  schema,
  onSave,
  restartRequired,
  onDismissRestart,
  onBack,
  loading,
}: SystemSettingsProps) {
  const [formState, setFormState] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Deep-copy config into form state when it loads
  useEffect(() => {
    if (originalConfig) {
      setFormState(clone(originalConfig));
    }
  }, [originalConfig]);

  const handleFieldChange = useCallback((sectionKey: string, fieldPath: string, value: unknown) => {
    setFormState((prev) => {
      if (!prev) return prev;
      const next = clone(prev);
      const section = (next[sectionKey] || {}) as Record<string, unknown>;
      setPath(section, fieldPath, value);
      next[sectionKey] = section;
      return next;
    });
    setSaved(false);
  }, []);

  const handleSave = useCallback(async () => {
    if (!originalConfig || !formState) return;
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    const diff = computeDiff(originalConfig, formState);
    if (Object.keys(diff).length === 0) {
      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      return;
    }
    const result = await onSave(diff);
    setSaving(false);
    if (result) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } else {
      setSaveError('Failed to save settings');
    }
  }, [originalConfig, formState, onSave]);

  const handleReset = useCallback(() => {
    if (originalConfig) {
      setFormState(clone(originalConfig));
      setSaved(false);
      setSaveError(null);
    }
  }, [originalConfig]);

  if (loading || !formState || !schema) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <div className="h-4 w-4 animate-spin border-2 border-accent border-t-transparent rounded-full" />
          Loading settings...
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-border bg-card px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="text-muted-foreground transition-colors hover:text-foreground">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div>
              <h2 className="font-mono text-sm font-bold text-foreground">System Settings</h2>
              <div className="font-mono text-[10px] text-muted-foreground">Gateway configuration</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 border border-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:bg-secondary/50"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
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

        {/* Restart banner */}
        {restartRequired.length > 0 && (
          <div className="mt-3 flex items-center gap-3 border border-yellow-500/30 bg-yellow-500/10 px-4 py-2">
            <AlertTriangle className="h-3.5 w-3.5 text-yellow-400 shrink-0" />
            <span className="flex-1 font-mono text-[10px] text-yellow-400">
              Some changes require a gateway restart: {restartRequired.join(', ')}
            </span>
            <button
              onClick={onDismissRestart}
              className="font-mono text-[9px] text-yellow-400/60 hover:text-yellow-400 transition-colors"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Save error */}
        {saveError && (
          <div className="mt-3 border border-red-500/30 bg-red-500/10 px-4 py-2 font-mono text-[10px] text-red-400">
            {saveError}
          </div>
        )}
      </div>

      {/* Settings sections */}
      <div className="flex-1 px-6 py-4 space-y-6">
        {/* Gateway connection (frontend-only, localStorage) */}
        <div className="border border-border bg-card p-4">
          <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Connection
          </div>
          <div className="mb-3 font-mono text-[8px] text-muted-foreground/60">
            Override the gateway URL when not using a proxy. Saved in browser localStorage.
          </div>
          <GatewaySettings />
        </div>

        {SECTIONS.map(({ key: sectionKey, label, description }) => {
          const sectionSchema = schema[sectionKey];
          const sectionData = (formState[sectionKey] || {}) as Record<string, unknown>;

          if (!sectionSchema) return null;

          return (
            <div key={sectionKey} className="border border-border bg-card p-4">
              <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {label}
              </div>
              <div className="mb-3 font-mono text-[8px] text-muted-foreground/60">
                {description}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {Object.entries(sectionSchema).map(([fieldPath, meta]) => {
                  const value = getPath(sectionData, fieldPath);
                  const displayLabel = fieldPath.split('.').pop() || fieldPath;

                  return (
                    <ConfigField
                      key={fieldPath}
                      label={displayLabel}
                      fieldKey={fieldPath}
                      value={value ?? meta.default}
                      meta={meta}
                      onChange={(newValue) => handleFieldChange(sectionKey, fieldPath, newValue)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
