import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { ConfigFieldMeta } from '@/lib/types';

interface ConfigFieldProps {
  label: string;
  fieldKey: string;
  value: unknown;
  meta?: ConfigFieldMeta;
  onChange: (value: unknown) => void;
}

export function ConfigField({ label, fieldKey, value, meta, onChange }: ConfigFieldProps) {
  const [revealed, setRevealed] = useState(false);

  const type = meta?.type || (typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number' : 'string');
  const isSensitive = meta?.sensitive ?? false;
  const requiresRestart = meta?.requiresRestart ?? false;

  return (
    <div>
      <label className="mb-1 flex items-center gap-1.5 font-mono text-[9px] text-muted-foreground">
        <span className="uppercase">{label}</span>
        {requiresRestart && (
          <span className="px-1 py-0.5 border border-yellow-500/30 bg-yellow-500/10 text-[7px] text-yellow-400 uppercase leading-none">
            restart
          </span>
        )}
      </label>

      {type === 'boolean' ? (
        <button
          type="button"
          onClick={() => onChange(!value)}
          className={`flex items-center gap-2 border px-3 py-1.5 font-mono text-[10px] transition-colors ${
            value
              ? 'border-green-500/30 bg-green-500/10 text-green-400'
              : 'border-border bg-background text-muted-foreground'
          }`}
        >
          <div className={`h-2 w-2 rounded-full ${value ? 'bg-green-400' : 'bg-muted-foreground/30'}`} />
          {value ? 'Enabled' : 'Disabled'}
        </button>
      ) : type === 'select' && meta?.options ? (
        <select
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent appearance-none cursor-pointer"
        >
          {meta.options.map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      ) : type === 'array' ? (
        <input
          type="text"
          value={Array.isArray(value) ? value.join(', ') : String(value ?? '')}
          onChange={(e) => {
            const items = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
            onChange(items);
          }}
          placeholder="comma-separated values"
          className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent placeholder:text-muted-foreground/50"
        />
      ) : isSensitive ? (
        <div className="flex">
          <input
            type={revealed ? 'text' : 'password'}
            value={String(value ?? '')}
            onChange={(e) => onChange(e.target.value)}
            className="flex-1 border border-r-0 border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={() => setRevealed(!revealed)}
            className="border border-border bg-background px-2 text-muted-foreground hover:text-foreground transition-colors"
          >
            {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          </button>
        </div>
      ) : type === 'number' ? (
        <input
          type="number"
          value={value === undefined || value === null ? '' : Number(value)}
          onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
          className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent"
        />
      ) : (
        <input
          type="text"
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className="w-full border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-accent"
        />
      )}

      {meta?.description && (
        <div className="mt-0.5 font-mono text-[8px] text-muted-foreground/60">{meta.description}</div>
      )}
    </div>
  );
}
