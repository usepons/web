import { memo } from 'react';
import { resolveAgentStyle } from '@/lib/agent-style';

interface AgentIconRendererProps {
  agent: { icon?: string; color?: string };
  className?: string;
  /** Override color (e.g. for selected state) */
  colorOverride?: string;
}

export const AgentIconRenderer = memo(function AgentIconRenderer({
  agent,
  className = 'h-4 w-4',
  colorOverride,
}: AgentIconRendererProps) {
  const { IconComponent, emoji, color } = resolveAgentStyle(agent);
  const finalColor = colorOverride || color;

  if (emoji) {
    return (
      <span className={`inline-flex items-center justify-center ${className}`} style={{ color: finalColor }}>
        {emoji}
      </span>
    );
  }

  if (IconComponent) {
    return <IconComponent className={className} style={{ color: finalColor }} />;
  }

  return null;
});
