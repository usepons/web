import { useState, useRef, useEffect, useCallback } from 'react';
import { Pencil, Check, X, Users } from 'lucide-react';

interface SessionHeaderProps {
  title?: string;
  agentId?: string;
  agentName?: string;
  isGroupSession?: boolean;
  groupAgentNames?: Record<string, string>;
  onUpdateTitle: (title: string) => void;
}

export function SessionHeader({ title, agentId, agentName, isGroupSession, groupAgentNames, onUpdateTitle }: SessionHeaderProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(title || '');
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync draft when title changes externally (e.g. via WebSocket)
  useEffect(() => {
    if (!isEditing) setDraft(title || '');
  }, [title, isEditing]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const commit = useCallback(() => {
    const trimmed = draft.trim();
    onUpdateTitle(trimmed);
    setIsEditing(false);
  }, [draft, onUpdateTitle]);

  const cancel = useCallback(() => {
    setDraft(title || '');
    setIsEditing(false);
  }, [title]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') commit();
      if (e.key === 'Escape') cancel();
    },
    [commit, cancel],
  );

  return (
    <div className="flex items-center gap-2 border-b border-border bg-card/50 px-4 py-1.5 min-h-[32px]">
      {isEditing ? (
        <div className="flex flex-1 items-center gap-1.5">
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={commit}
            placeholder="Session title..."
            className="flex-1 bg-transparent font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground/50"
            maxLength={120}
          />
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={commit}
            className="text-green-400 hover:text-green-300 transition-colors"
            title="Save"
          >
            <Check className="h-3 w-3" />
          </button>
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={cancel}
            className="text-muted-foreground hover:text-red-400 transition-colors"
            title="Cancel"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <div className="group flex flex-1 items-center gap-2 min-w-0">
          <button
            onClick={() => setIsEditing(true)}
            className="flex items-center gap-2 min-w-0 text-left"
          >
            <span className="font-mono text-xs text-foreground truncate">
              {title || <span className="text-muted-foreground/50 italic">Untitled session</span>}
            </span>
            <Pencil className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
          {isGroupSession && groupAgentNames ? (
            <span className="flex items-center gap-1.5 shrink-0 ml-auto">
              <Users className="h-3 w-3 text-accent" />
              <span className="font-mono text-[9px] text-muted-foreground">
                {Object.values(groupAgentNames).join(', ')}
              </span>
            </span>
          ) : agentName ? (
            <span className="font-mono text-[9px] text-muted-foreground shrink-0 ml-auto">
              {agentName}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
