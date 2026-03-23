import { memo } from 'react';
import {
  Cpu,
  Zap,
  Clock,
  Database,
  Gauge,
  Wrench,
} from 'lucide-react';
import { ToolEvent } from './ToolEvent';
import { MarkdownContent } from './MarkdownContent';
import { AskUserSegment } from './AskUserSegment';
import { resolveAgentStyle, hexToRgba } from '@/lib/agent-style';
import { AgentIconRenderer } from './AgentIconRenderer';
import type { ChatMessage, AgentInfo } from '@/lib/types';

interface AssistantMessageProps {
  message: ChatMessage;
  agentName?: string;
  agentId?: string;
  isGroupSession?: boolean;
  agents?: AgentInfo[];
  onInteractionResolve?: (id: string, decision: 'approved' | 'denied' | 'answered' | 'skipped', selectedOptions?: string[], freeText?: string) => void;
}

export const AssistantMessage = memo(function AssistantMessage({ message, agentName, agentId, isGroupSession, agents, onInteractionResolve }: AssistantMessageProps) {
  const segments = message.segments;
  const hasSegments = segments && segments.length > 0;

  const agentObj = isGroupSession && agentId && agents ? agents.find(a => a.id === agentId) : undefined;
  const { color: agentColor } = resolveAgentStyle(agentObj || {});
  const borderStyle = isGroupSession && agentObj ? { borderColor: hexToRgba(agentColor, 0.3) } : undefined;

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] border border-border bg-card px-4 py-3" style={borderStyle}>
        {/* Header */}
        <div className="mb-1 flex items-center gap-2">
          <AgentIconRenderer agent={agentObj || {}} className="h-3 w-3" />
          <span className="font-mono text-[9px] uppercase tracking-wider" style={{ color: agentColor }}>
            {agentName || 'Agent'}
          </span>
          {message.isStreaming && (
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-75 animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
            </span>
          )}
        </div>

        {/* Segments */}
        <div className="prose-invert">
          {hasSegments ? (
            segments.map((seg, idx) => {
              if (seg.type === 'text') {
                const isLast = idx === segments.length - 1;
                // Skip empty text segments
                if (!seg.content.trim() && !isLast) return null;
                return (
                  <div key={`text-${idx}`}>
                    <MarkdownContent content={seg.content} agents={agents} />
                    {message.isStreaming && isLast && (
                      <span className="inline-block w-1.5 h-4 ml-0.5 bg-accent animate-pulse" />
                    )}
                  </div>
                );
              }
              if (seg.type === 'tool') {
                return (
                  <ToolEvent
                    key={seg.tool.callId}
                    toolName={seg.tool.name}
                    status={seg.tool.status}
                    duration={seg.tool.duration}
                    error={seg.tool.error}
                    args={seg.tool.args}
                    result={seg.tool.result}
                  />
                );
              }
              if (seg.type === 'interaction') {
                return (
                  <AskUserSegment
                    key={`interaction-${seg.interaction.id}`}
                    interaction={seg.interaction}
                    onResolve={onInteractionResolve || (() => {})}
                  />
                );
              }
              return null;
            })
          ) : (
            // Fallback for messages without segments (legacy)
            <>
              <MarkdownContent content={message.content} agents={agents} />
              {message.isStreaming && (
                <span className="inline-block w-1.5 h-4 ml-0.5 bg-accent animate-pulse" />
              )}
            </>
          )}
        </div>

        {/* Stats bar */}
        {message.stats && (
          <div className={`mt-1.5 flex items-center gap-3 flex-wrap font-mono text-[9px] text-muted-foreground ${message.isStreaming ? 'opacity-60' : ''}`}>
            {!message.isStreaming && (
              <span>{message.timestamp.toLocaleTimeString()}</span>
            )}
            <span className="flex items-center gap-1" title={`${message.stats.provider}/${typeof message.stats.model === 'object' ? message.stats.model?.model : message.stats.model}`}>
              <Cpu className="h-2.5 w-2.5" />
              {typeof message.stats.model === 'object' ? message.stats.model?.model : message.stats.model}
            </span>
            <span className="flex items-center gap-1" title={`Prompt: ${message.stats.promptTokens} | Completion: ${message.stats.completionTokens}`}>
              <Database className="h-2.5 w-2.5" />
              {message.stats.totalTokens.toLocaleString()} tok
            </span>
            {message.stats.contextWindow > 0 && message.stats.promptTokens > 0 && (
              <span className="flex items-center gap-1" title={`Context used: ${message.stats.promptTokens.toLocaleString()} / ${message.stats.contextWindow.toLocaleString()}`}>
                <Gauge className="h-2.5 w-2.5" />
                {((message.stats.promptTokens / message.stats.contextWindow) * 100).toFixed(1)}% ctx
              </span>
            )}
            {message.stats.tokensPerSecond > 0 && (
              <span className="flex items-center gap-1" title="Tokens per second">
                <Zap className="h-2.5 w-2.5" />
                {message.stats.tokensPerSecond} tok/s
              </span>
            )}
            <span className="flex items-center gap-1" title="Total run duration">
              <Clock className="h-2.5 w-2.5" />
              {message.stats.durationMs < 1000
                ? `${message.stats.durationMs}ms`
                : `${(message.stats.durationMs / 1000).toFixed(1)}s`}
            </span>
            {message.stats.toolCalls > 0 && (
              <span className="flex items-center gap-1" title="Tool calls made">
                <Wrench className="h-2.5 w-2.5" />
                {message.stats.toolCalls} tools
              </span>
            )}
          </div>
        )}
        {/* Timestamp fallback when no stats available */}
        {!message.stats && !message.isStreaming && (
          <div className="mt-1 font-mono text-[9px] text-muted-foreground">
            {message.timestamp.toLocaleTimeString()}
          </div>
        )}
      </div>
    </div>
  );
});
