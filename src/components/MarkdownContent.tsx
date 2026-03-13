import { memo, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Components } from 'react-markdown';
import { AgentMentionChip } from './AgentMentionChip';
import type { AgentInfo } from '@/lib/types';

interface MarkdownContentProps {
  content: string;
  agents?: AgentInfo[];
}

/**
 * Preprocess markdown content to convert @agentId mentions into
 * special markdown links that we intercept in the `a` component.
 *
 * Converts `@agentId` → `[@agentId](mention:agentId)` but only for
 * known agent IDs. Skips mentions inside code blocks/spans.
 */
function preprocessMentions(content: string, agentIds: string[]): string {
  if (agentIds.length === 0) return content;

  // Build a set for fast lookup
  const idSet = new Set(agentIds);

  // Split by code fences and inline code to avoid replacing inside them
  // Pattern: ```...``` or `...`
  const codePattern = /(```[\s\S]*?```|`[^`\n]+`)/g;
  const parts = content.split(codePattern);

  return parts
    .map((part, idx) => {
      // Odd indices are code segments (captured groups) — leave as-is
      if (idx % 2 === 1) return part;

      // Replace @mentions in non-code text
      // Match @agentId preceded by start-of-string or whitespace (avoid matching emails)
      return part.replace(
        /(?<=^|[\s(])@([\w-]+)/g,
        (_match, id: string) => {
          if (idSet.has(id)) {
            return `[@${id}](mention:${id})`;
          }
          return _match;
        },
      );
    })
    .join('');
}

/** Build markdown components map, optionally with mention support */
function buildComponents(agents?: AgentInfo[]): Components {
  return {
    // Code blocks and inline code
    code({ className, children, ...props }) {
      const isBlock = className?.startsWith('language-');
      const language = className?.replace('language-', '') || '';

      if (isBlock) {
        return (
          <div className="my-2 border border-border bg-background">
            {language && (
              <div className="border-b border-border px-3 py-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                {language}
              </div>
            )}
            <pre className="overflow-x-auto p-3">
              <code className="font-mono text-xs leading-relaxed text-foreground/90" {...props}>
                {children}
              </code>
            </pre>
          </div>
        );
      }

      return (
        <code
          className="rounded bg-secondary/80 px-1.5 py-0.5 font-mono text-[11px] text-accent"
          {...props}
        >
          {children}
        </code>
      );
    },

    // Don't wrap in extra pre — handled in code above
    pre({ children }) {
      return <>{children}</>;
    },

    // Links — intercept mention: protocol for agent chips
    a({ href, children, ...props }) {
      if (href?.startsWith('mention:')) {
        const agentId = href.slice('mention:'.length);
        return <AgentMentionChip agentId={agentId} agents={agents} />;
      }

      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent underline underline-offset-2 hover:text-accent/80 transition-colors"
          {...props}
        >
          {children}
        </a>
      );
    },

    // Headings
    h1({ children, ...props }) {
      return <h1 className="mt-4 mb-2 font-mono text-base font-bold text-foreground" {...props}>{children}</h1>;
    },
    h2({ children, ...props }) {
      return <h2 className="mt-3 mb-2 font-mono text-sm font-bold text-foreground" {...props}>{children}</h2>;
    },
    h3({ children, ...props }) {
      return <h3 className="mt-2 mb-1 font-mono text-xs font-bold text-foreground" {...props}>{children}</h3>;
    },

    // Paragraphs
    p({ children, ...props }) {
      return <p className="mb-2 last:mb-0" {...props}>{children}</p>;
    },

    // Lists
    ul({ children, ...props }) {
      return <ul className="mb-2 ml-4 list-disc space-y-0.5" {...props}>{children}</ul>;
    },
    ol({ children, ...props }) {
      return <ol className="mb-2 ml-4 list-decimal space-y-0.5" {...props}>{children}</ol>;
    },
    li({ children, ...props }) {
      return <li className="text-foreground/90" {...props}>{children}</li>;
    },

    // Blockquotes
    blockquote({ children, ...props }) {
      return (
        <blockquote
          className="my-2 border-l-2 border-accent/50 pl-3 text-muted-foreground italic"
          {...props}
        >
          {children}
        </blockquote>
      );
    },

    // Tables
    table({ children, ...props }) {
      return (
        <div className="my-2 overflow-x-auto">
          <table className="w-full border-collapse border border-border font-mono text-xs" {...props}>
            {children}
          </table>
        </div>
      );
    },
    thead({ children, ...props }) {
      return <thead className="bg-secondary/50" {...props}>{children}</thead>;
    },
    th({ children, ...props }) {
      return (
        <th className="border border-border px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-muted-foreground" {...props}>
          {children}
        </th>
      );
    },
    td({ children, ...props }) {
      return (
        <td className="border border-border px-3 py-1.5 text-foreground/90" {...props}>
          {children}
        </td>
      );
    },

    // Horizontal rule
    hr(props) {
      return <hr className="my-3 border-border" {...props} />;
    },

    // Strong & emphasis
    strong({ children, ...props }) {
      return <strong className="font-bold text-foreground" {...props}>{children}</strong>;
    },
    em({ children, ...props }) {
      return <em className="italic text-foreground/80" {...props}>{children}</em>;
    },
  };
}

// Default components for when no agents are passed (no mention support needed)
const defaultComponents = buildComponents();

export const MarkdownContent = memo(function MarkdownContent({ content, agents }: MarkdownContentProps) {
  const agentIds = useMemo(() => agents?.map((a) => a.id) || [], [agents]);

  const processedContent = useMemo(
    () => (agentIds.length > 0 ? preprocessMentions(content, agentIds) : content),
    [content, agentIds],
  );

  const components = useMemo(
    () => (agents && agents.length > 0 ? buildComponents(agents) : defaultComponents),
    [agents],
  );

  return (
    <div className="markdown-content font-mono text-sm leading-relaxed text-foreground/90">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {processedContent}
      </ReactMarkdown>
    </div>
  );
});
