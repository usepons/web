import { useState, useEffect, useCallback, useRef, memo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  MessageCircleQuestion,
  ArrowRight,
  CheckCircle2,
  MinusCircle,
  AlertTriangle,
  Send,
  X,
} from 'lucide-react';
import type { InteractionRequestData } from '@/lib/types';

interface AskUserSegmentProps {
  interaction: InteractionRequestData;
  onResolve: (id: string, decision: 'approved' | 'denied' | 'answered' | 'skipped', selectedOptions?: string[], freeText?: string) => void;
}

export const AskUserSegment = memo(function AskUserSegment({ interaction, onResolve }: AskUserSegmentProps) {
  const isPending = interaction.status === 'pending';
  const isResolved = interaction.status === 'resolved';
  const isSkipped = isResolved && interaction.response?.decision === 'skipped';
  const isAnswered = isResolved && !isSkipped;
  const isExpired = interaction.status === 'expired';

  const [isExpanded, setIsExpanded] = useState(isPending || isSkipped || isExpired);
  const [selectedOptions, setSelectedOptions] = useState<Set<string>>(new Set());
  const [freeText, setFreeText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const hadFocusRef = useRef(false);

  const allowFreeText = interaction.allowFreeText !== false;

  // Reset state when a new interaction arrives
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

  // Collapse when resolved
  useEffect(() => {
    if (!isPending) setIsExpanded(false);
  }, [isPending]);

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

  const handleAnswer = useCallback(() => {
    const opts = selectedOptions.size > 0 ? Array.from(selectedOptions) : undefined;
    const text = freeText.trim() || undefined;
    onResolve(interaction.id, 'answered', opts, text);
  }, [interaction.id, selectedOptions, freeText, onResolve]);

  const handleSkip = useCallback(() => {
    onResolve(interaction.id, 'skipped');
  }, [interaction.id, onResolve]);

  // Build answer text for resolved display
  const answerText = (() => {
    if (!interaction.response) return '';
    if (isSkipped) return 'User chose not to respond';
    const parts: string[] = [];
    if (interaction.response.selectedOptions?.length) {
      const labels = interaction.response.selectedOptions
        .map(id => interaction.options?.find(o => o.id === id)?.label || id);
      parts.push(labels.join(', '));
    }
    if (interaction.response.freeText) {
      parts.push(interaction.response.freeText);
    }
    return parts.join(' — ') || 'No response';
  })();

  // ─── Status styling ─────────────────────────────────────────
  const statusConfig = isPending
    ? { color: 'border-blue-400/30 bg-blue-400/5', label: 'WAITING', labelColor: 'text-blue-400' }
    : isSkipped
      ? { color: 'border-yellow-400/20 bg-yellow-400/5', label: 'SKIPPED', labelColor: 'text-yellow-400' }
      : isExpired
        ? { color: 'border-yellow-400/20 bg-yellow-400/5', label: 'EXPIRED', labelColor: 'text-yellow-400' }
        : { color: 'border-green-400/20 bg-green-400/5', label: 'ANSWERED', labelColor: 'text-green-400' };

  const statusIcon = isPending
    ? (
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-50" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-400" />
      </span>
    )
    : isSkipped
      ? <MinusCircle className="h-3 w-3 text-yellow-400" />
      : isExpired
        ? <AlertTriangle className="h-3 w-3 text-yellow-400" />
        : <CheckCircle2 className="h-3 w-3 text-green-400" />;

  const hasDetails = true; // always expandable

  return (
    <div className={`my-1 border ${statusConfig.color}`}>
      {/* ─── Header bar (matches ToolEvent layout) ────────────── */}
      <button
        onClick={() => !isPending && setIsExpanded(!isExpanded)}
        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left ${isPending ? 'cursor-default' : ''}`}
      >
        {isPending ? (
          <span className="w-3" />
        ) : hasDetails ? (
          isExpanded ? (
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3 w-3 text-muted-foreground" />
          )
        ) : (
          <span className="w-3" />
        )}
        <MessageCircleQuestion className="h-3 w-3 text-muted-foreground" />
        <span className="font-mono text-[11px] text-foreground/80">ask_user</span>
        <ArrowRight className="h-2.5 w-2.5 text-muted-foreground/50" />
        <span className={`font-mono text-[9px] uppercase tracking-wider ${statusConfig.labelColor}`}>
          {statusConfig.label}
        </span>

        {/* Right side: answer preview (collapsed) or status icon */}
        <div className="ml-auto flex items-center gap-2">
          {!isPending && !isExpanded && answerText && (
            <span className="font-mono text-[10px] text-muted-foreground truncate max-w-[200px]">
              {answerText}
            </span>
          )}
          {statusIcon}
        </div>
      </button>

      {/* ─── Body ─────────────────────────────────────────────── */}
      {(isPending || isExpanded) && (
        <div className="border-t border-border/50 px-3 py-2 space-y-2">
          {/* Question */}
          <div>
            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">
              Question
            </div>
            <div className="font-mono text-xs text-foreground/80">
              {interaction.question || interaction.reason}
            </div>
          </div>

          {isPending ? (
            <>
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
                        className={`border px-2.5 py-1 font-mono text-[10px] transition-colors ${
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

              {/* Free text input + Send */}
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
                    className="flex-1 border border-border bg-background/50 px-2.5 py-1 font-mono text-[10px] text-foreground placeholder:text-muted-foreground focus:border-blue-400/50 focus:outline-none"
                  />
                  <button
                    onClick={handleAnswer}
                    disabled={!freeText.trim() && selectedOptions.size === 0}
                    className="flex items-center gap-1 border border-blue-400/30 bg-blue-400/10 px-2.5 py-1 font-mono text-[10px] text-blue-400 hover:bg-blue-400/20 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Send className="h-2.5 w-2.5" />
                    Send
                  </button>
                </div>
              )}

              {/* Submit options button (when no free text, only options) */}
              {!allowFreeText && selectedOptions.size > 0 && (
                <button
                  onClick={handleAnswer}
                  className="flex items-center gap-1 border border-blue-400/30 bg-blue-400/10 px-2.5 py-1 font-mono text-[10px] text-blue-400 hover:bg-blue-400/20 transition-colors"
                >
                  <Send className="h-2.5 w-2.5" />
                  Submit
                </button>
              )}

              {/* Skip button */}
              <div className="flex justify-end">
                <button
                  onClick={handleSkip}
                  className="flex items-center gap-1 border border-yellow-400/30 px-2.5 py-1 font-mono text-[10px] text-yellow-400/80 hover:bg-yellow-400/10 transition-colors"
                >
                  <X className="h-2.5 w-2.5" />
                  Skip
                </button>
              </div>
            </>
          ) : (
            /* ─── Resolved / Skipped / Expired — answer display ─── */
            <div>
              <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">
                Answer
              </div>
              <div className={`font-mono text-xs ${isSkipped || isExpired ? 'text-yellow-400/70 italic' : 'text-foreground/70'}`}>
                {isExpired ? 'No response (expired)' : answerText}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
