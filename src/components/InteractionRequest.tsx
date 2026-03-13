import { useState, useEffect, useCallback, useRef, memo } from 'react';
import {
  ShieldAlert,
  MessageCircleQuestion,
  Check,
  X,
  Send,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import type { InteractionRequestData, InteractionResponse } from '@/lib/types';

interface InteractionRequestProps {
  interaction: InteractionRequestData;
  onResolve: (id: string, decision: 'approved' | 'denied' | 'answered' | 'skipped', selectedOptions?: string[], freeText?: string) => void;
}

function formatTimeLeft(expiresAt: string): string {
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return 'Expired';
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return mins > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : `${secs}s`;
}

export const InteractionRequest = memo(function InteractionRequest({ interaction, onResolve }: InteractionRequestProps) {
  const [timeLeft, setTimeLeft] = useState(() => formatTimeLeft(interaction.expiresAt));
  const [selectedOptions, setSelectedOptions] = useState<Set<string>>(new Set());
  const [freeText, setFreeText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const hadFocusRef = useRef(false);

  // Reset state when a new interaction arrives (consecutive asks)
  useEffect(() => {
    setSelectedOptions(new Set());
    setFreeText('');
    hadFocusRef.current = false;
  }, [interaction.id]);

  // Restore focus after parent re-renders (streaming events)
  useEffect(() => {
    if (hadFocusRef.current && inputRef.current && document.activeElement !== inputRef.current) {
      inputRef.current.focus();
    }
  });

  // Update countdown every second
  useEffect(() => {
    if (interaction.status !== 'pending') return;
    const timer = setInterval(() => {
      setTimeLeft(formatTimeLeft(interaction.expiresAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [interaction.expiresAt, interaction.status]);

  const handleOptionToggle = useCallback((optionId: string) => {
    setSelectedOptions(prev => {
      const next = new Set(prev);
      if (interaction.multiSelect) {
        if (next.has(optionId)) next.delete(optionId);
        else next.add(optionId);
      } else {
        next.clear();
        next.add(optionId);
      }
      return next;
    });
  }, [interaction.multiSelect]);

  const handleApprove = useCallback(() => {
    onResolve(interaction.id, 'approved');
  }, [interaction.id, onResolve]);

  const handleDeny = useCallback(() => {
    onResolve(interaction.id, 'denied');
  }, [interaction.id, onResolve]);

  const handleAnswer = useCallback(() => {
    const opts = selectedOptions.size > 0 ? Array.from(selectedOptions) : undefined;
    const text = freeText.trim() || undefined;
    onResolve(interaction.id, 'answered', opts, text);
  }, [interaction.id, selectedOptions, freeText, onResolve]);

  const isApproval = interaction.type === 'approval';
  const isPending = interaction.status === 'pending';
  const isResolved = interaction.status === 'resolved';
  const isExpired = interaction.status === 'expired';

  // ─── Resolved / Expired — collapsed view ──────────────────────────
  if (!isPending) {
    const decision = interaction.response?.decision;
    const icon = isExpired
      ? <AlertTriangle className="h-3 w-3 text-yellow-400" />
      : decision === 'approved'
        ? <CheckCircle2 className="h-3 w-3 text-green-400" />
        : decision === 'denied'
          ? <XCircle className="h-3 w-3 text-red-400" />
          : <CheckCircle2 className="h-3 w-3 text-blue-400" />;

    const borderColor = isExpired
      ? 'border-yellow-400/20 bg-yellow-400/5'
      : decision === 'approved'
        ? 'border-green-400/20 bg-green-400/5'
        : decision === 'denied'
          ? 'border-red-400/20 bg-red-400/5'
          : 'border-blue-400/20 bg-blue-400/5';

    const label = isExpired
      ? 'EXPIRED'
      : decision === 'approved'
        ? 'APPROVED'
        : decision === 'denied'
          ? 'DENIED'
          : 'ANSWERED';

    return (
      <div className={`my-1 border ${borderColor} px-3 py-2`}>
        <div className="flex items-center gap-2">
          {icon}
          <span className="font-mono text-[11px] text-foreground/80">
            {isApproval ? interaction.toolName || 'Tool Approval' : 'Agent Question'}
          </span>
          <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
            {label}
          </span>
          {isResolved && interaction.response?.freeText && (
            <span className="ml-auto font-mono text-[10px] text-foreground/60 truncate max-w-[200px]">
              &ldquo;{interaction.response.freeText}&rdquo;
            </span>
          )}
          {isResolved && interaction.response?.selectedOptions?.length ? (
            <span className="ml-auto font-mono text-[10px] text-foreground/60">
              {interaction.response.selectedOptions
                .map(id => interaction.options?.find(o => o.id === id)?.label || id)
                .join(', ')}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  // ─── Pending — full interactive view ──────────────────────────────

  if (isApproval) {
    const riskColor = interaction.risk === 'high'
      ? 'text-red-400'
      : interaction.risk === 'medium'
        ? 'text-yellow-400'
        : 'text-green-400';

    const riskBg = interaction.risk === 'high'
      ? 'border-red-400/30 bg-red-400/5'
      : interaction.risk === 'medium'
        ? 'border-yellow-400/30 bg-yellow-400/5'
        : 'border-accent/30 bg-accent/5';

    return (
      <div className={`my-2 border ${riskBg}`}>
        {/* Header */}
        <div className="flex items-center gap-2 px-3 py-2 border-b border-border/30">
          <ShieldAlert className={`h-4 w-4 ${riskColor}`} />
          <span className="font-mono text-[11px] font-bold text-foreground/90">
            Approval Required
          </span>
          {interaction.risk && (
            <span className={`font-mono text-[9px] uppercase tracking-wider border px-1.5 py-0.5 ${
              interaction.risk === 'high'
                ? 'border-red-400/30 text-red-400'
                : interaction.risk === 'medium'
                  ? 'border-yellow-400/30 text-yellow-400'
                  : 'border-green-400/30 text-green-400'
            }`}>
              {interaction.risk} risk
            </span>
          )}
          <div className="ml-auto flex items-center gap-1 font-mono text-[9px] text-muted-foreground">
            <Clock className="h-2.5 w-2.5" />
            {timeLeft}
          </div>
        </div>

        {/* Body */}
        <div className="px-3 py-2 space-y-2">
          <div className="font-mono text-xs text-foreground/80">
            {interaction.reason}
          </div>

          {interaction.toolName && (
            <div className="flex items-center gap-2">
              <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Tool:</span>
              <span className="font-mono text-[11px] text-accent">{interaction.toolName}</span>
            </div>
          )}

          {interaction.toolArguments && Object.keys(interaction.toolArguments).length > 0 && (
            <div className="bg-background/50 border border-border/30 px-2 py-1.5">
              {Object.entries(interaction.toolArguments).map(([key, val]) => (
                <div key={key} className="flex gap-2 font-mono text-[10px] leading-relaxed">
                  <span className="text-accent/70 shrink-0">{key}:</span>
                  <span className="text-foreground/70 break-all">
                    {typeof val === 'string' ? val : JSON.stringify(val)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={handleApprove}
              className="flex items-center gap-1.5 border border-green-400/30 bg-green-400/10 px-3 py-1.5 font-mono text-[11px] text-green-400 hover:bg-green-400/20 transition-colors"
            >
              <Check className="h-3 w-3" />
              Approve
            </button>
            <button
              onClick={handleDeny}
              className="flex items-center gap-1.5 border border-red-400/30 bg-red-400/10 px-3 py-1.5 font-mono text-[11px] text-red-400 hover:bg-red-400/20 transition-colors"
            >
              <X className="h-3 w-3" />
              Deny
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── Question type ────────────────────────────────────────────────
  const allowFreeText = interaction.allowFreeText !== false; // default true

  return (
    <div className="my-2 border border-blue-400/30 bg-blue-400/5">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/30">
        <MessageCircleQuestion className="h-4 w-4 text-blue-400" />
        <span className="font-mono text-[11px] font-bold text-foreground/90">
          Agent needs your input
        </span>
        <div className="ml-auto flex items-center gap-1 font-mono text-[9px] text-muted-foreground">
          <Clock className="h-2.5 w-2.5" />
          {timeLeft}
        </div>
      </div>

      {/* Body */}
      <div className="px-3 py-2 space-y-2">
        <div className="font-mono text-xs text-foreground/80">
          {interaction.question || interaction.reason}
        </div>

        {/* Option buttons */}
        {interaction.options && interaction.options.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {interaction.options.map((opt) => {
              const isSelected = selectedOptions.has(opt.id);
              const styleColor = opt.style === 'danger'
                ? 'border-red-400/30 text-red-400'
                : opt.style === 'success'
                  ? 'border-green-400/30 text-green-400'
                  : 'border-border text-foreground/80';

              return (
                <button
                  key={opt.id}
                  onClick={() => handleOptionToggle(opt.id)}
                  className={`border px-3 py-1.5 font-mono text-[11px] transition-colors ${
                    isSelected
                      ? 'border-accent bg-accent/20 text-accent'
                      : `${styleColor} hover:border-accent/50 hover:bg-accent/5`
                  }`}
                  title={opt.description}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Free text input */}
        {allowFreeText && (
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={freeText}
              onChange={(e) => setFreeText(e.target.value)}
              onFocus={() => { hadFocusRef.current = true; }}
              onBlur={() => { hadFocusRef.current = false; }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter' && (freeText.trim() || selectedOptions.size > 0)) {
                  handleAnswer();
                }
              }}
              placeholder="Type your answer..."
              className="flex-1 border border-border bg-background/50 px-3 py-1.5 font-mono text-[11px] text-foreground placeholder:text-muted-foreground focus:border-blue-400/50 focus:outline-none"
            />
            <button
              onClick={handleAnswer}
              disabled={!freeText.trim() && selectedOptions.size === 0}
              className="flex items-center gap-1.5 border border-blue-400/30 bg-blue-400/10 px-3 py-1.5 font-mono text-[11px] text-blue-400 hover:bg-blue-400/20 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Send className="h-3 w-3" />
              Send
            </button>
          </div>
        )}

        {/* Submit options button (when no free text, only options) */}
        {!allowFreeText && selectedOptions.size > 0 && (
          <button
            onClick={handleAnswer}
            className="flex items-center gap-1.5 border border-blue-400/30 bg-blue-400/10 px-3 py-1.5 font-mono text-[11px] text-blue-400 hover:bg-blue-400/20 transition-colors"
          >
            <Send className="h-3 w-3" />
            Submit
          </button>
        )}
      </div>
    </div>
  );
});
