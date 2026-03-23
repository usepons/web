import { useState, useRef, useCallback, useEffect, memo } from 'react';
import { createPortal } from 'react-dom';
import { Cpu, Wrench } from 'lucide-react';
import { resolveAgentStyle, hexToRgba } from '@/lib/agent-style';
import { AgentIconRenderer } from './AgentIconRenderer';
import type { AgentInfo } from '@/lib/types';

interface AgentMentionChipProps {
  agentId: string;
  agents?: AgentInfo[];
}

export const AgentMentionChip = memo(function AgentMentionChip({
  agentId,
  agents,
}: AgentMentionChipProps) {
  const [showPopover, setShowPopover] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const chipRef = useRef<HTMLSpanElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const agent = agents?.find((a) => a.id === agentId);
  const { color } = resolveAgentStyle(agent || {});

  const updatePosition = useCallback(() => {
    if (!chipRef.current) return;
    const rect = chipRef.current.getBoundingClientRect();
    setPosition({
      top: rect.top - 8,
      left: rect.left + rect.width / 2,
    });
  }, []);

  const handleMouseEnter = useCallback(() => {
    clearTimeout(leaveTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      updatePosition();
      setShowPopover(true);
    }, 300);
  }, [updatePosition]);

  const handleMouseLeave = useCallback(() => {
    clearTimeout(hoverTimerRef.current);
    leaveTimerRef.current = setTimeout(() => {
      setShowPopover(false);
    }, 200);
  }, []);

  const handlePopoverEnter = useCallback(() => {
    clearTimeout(leaveTimerRef.current);
  }, []);

  const handlePopoverLeave = useCallback(() => {
    leaveTimerRef.current = setTimeout(() => {
      setShowPopover(false);
    }, 200);
  }, []);

  const handleClick = useCallback(() => {
    updatePosition();
    setShowPopover((prev) => !prev);
  }, [updatePosition]);

  // Close on outside click
  useEffect(() => {
    if (!showPopover) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        chipRef.current &&
        !chipRef.current.contains(e.target as Node) &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setShowPopover(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showPopover]);

  // Clean up timers
  useEffect(() => {
    return () => {
      clearTimeout(hoverTimerRef.current);
      clearTimeout(leaveTimerRef.current);
    };
  }, []);

  // Unknown agent — simple muted chip, no popover
  if (!agent) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-sm bg-muted/20 px-1 py-0.5 font-mono text-[11px] text-muted-foreground">
        <span>@</span>
        <span>{agentId}</span>
      </span>
    );
  }

  return (
    <>
      <span
        ref={chipRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        className="inline-flex cursor-pointer items-center gap-0.5 rounded-sm px-1 py-0.5 font-mono text-[11px] transition-colors hover:opacity-80"
        style={{ backgroundColor: hexToRgba(color, 0.1), color }}
      >
        <AgentIconRenderer agent={agent} className="inline h-3 w-3" />
        <span>@{agent.name}</span>
      </span>

      {showPopover &&
        position &&
        createPortal(
          <div
            ref={popoverRef}
            onMouseEnter={handlePopoverEnter}
            onMouseLeave={handlePopoverLeave}
            className="fixed z-[9999] animate-in fade-in slide-in-from-bottom-2 duration-150"
            style={{
              top: position.top,
              left: position.left,
              transform: 'translate(-50%, -100%)',
            }}
          >
            <div className="w-56 border border-border bg-card shadow-xl shadow-black/30">
              {/* Agent header */}
              <div className="flex items-center gap-2.5 border-b border-border px-3 py-2.5" style={{ backgroundColor: hexToRgba(color, 0.1) }}>
                <div className="flex h-8 w-8 items-center justify-center border border-border/50 bg-background/50">
                  <AgentIconRenderer agent={agent} className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-sans text-xs font-semibold text-foreground truncate">
                    {agent.name}
                  </div>
                  <div className="font-mono text-[9px] text-muted-foreground">{agent.id}</div>
                </div>
              </div>

              {/* Agent details */}
              <div className="flex items-center gap-3 px-3 py-2">
                <div className="flex items-center gap-1">
                  <Cpu className="h-2.5 w-2.5 text-muted-foreground" />
                  <span className="font-mono text-[9px] text-muted-foreground">
                    {agent.model?.model ?? (typeof agent.model === 'string' ? agent.model : '—')}
                  </span>
                </div>
                {(agent.skills?.length ?? 0) > 0 && (
                  <div className="flex items-center gap-1">
                    <Wrench className="h-2.5 w-2.5 text-muted-foreground" />
                    <span className="font-mono text-[9px] text-muted-foreground">
                      {(agent.skills?.length ?? 0)} skill{(agent.skills?.length ?? 0) !== 1 ? 's' : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
});
