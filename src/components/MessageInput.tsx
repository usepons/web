import { useState, useRef, useCallback, useMemo } from 'react';
import { Send, Loader2, Paperclip, X, FileText, Upload, Square } from 'lucide-react';
import { CommandPalette } from './CommandPalette';
import type { WsAttachment, SlashCommandDefinition, AgentInfo, WorkflowDefinition } from '@/lib/types';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

const ACCEPT = [
  'image/*',
  '.pdf', '.txt', '.md', '.ts', '.tsx', '.js', '.jsx', '.py',
  '.json', '.csv', '.html', '.css', '.yaml', '.yml', '.xml',
  '.rs', '.go', '.java', '.sh', '.sql', '.vue', '.svelte',
].join(',');

function classifyType(mimeType: string): WsAttachment['type'] {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('text/') || mimeType === 'application/pdf' || mimeType === 'application/json') return 'document';
  return 'other';
}

/** Read a File object into a WsAttachment via FileReader */
function readFileAsAttachment(file: File): Promise<WsAttachment | null> {
  return new Promise((resolve) => {
    if (file.size > 20 * 1024 * 1024) {
      console.warn(`File too large: ${file.name} (${file.size} bytes)`);
      resolve(null);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1];
      if (!base64) { resolve(null); return; }

      resolve({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: classifyType(file.type),
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        data: base64,
        previewUrl: IMAGE_TYPES.includes(file.type) ? dataUrl : undefined,
      });
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

/** Parse a slash command from input text. Returns null if not a command. */
function parseCommand(text: string): { name: string; args: string[] } | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('/')) return null;
  const parts = trimmed.slice(1).split(/\s+/);
  const name = parts[0];
  if (!name) return null;
  return { name: name.toLowerCase(), args: parts.slice(1) };
}

interface MentionableAgent {
  id: string;
  name: string;
}

interface MessageInputProps {
  onSend: (content: string, attachments?: WsAttachment[]) => void;
  onCommand?: (commandName: string, args: string[]) => void;
  onStop?: () => void;
  disabled?: boolean;
  isStreaming?: boolean;
  commands?: SlashCommandDefinition[];
  agents?: AgentInfo[];
  workflows?: WorkflowDefinition[];
  mentionableAgents?: MentionableAgent[];
}

export function MessageInput({
  onSend,
  onCommand,
  onStop,
  disabled,
  isStreaming,
  commands = [],
  agents = [],
  workflows = [],
  mentionableAgents = [],
}: MessageInputProps) {
  const [value, setValue] = useState('');
  const [attachments, setAttachments] = useState<WsAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeCommand, setActiveCommand] = useState<SlashCommandDefinition | null>(null);
  const [mentionFilter, setMentionFilter] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const dragCounterRef = useRef(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ─── Command palette state ─────────────────────────────────
  const showPalette = value.startsWith('/') && !activeCommand;

  const commandFilter = useMemo(() => {
    if (!showPalette) return '';
    // Extract the part after "/" before any space
    const spaceIdx = value.indexOf(' ');
    return spaceIdx >= 0 ? value.slice(1, spaceIdx) : value.slice(1);
  }, [showPalette, value]);

  const argFilter = useMemo(() => {
    if (!activeCommand) return '';
    const spaceIdx = value.indexOf(' ');
    return spaceIdx >= 0 ? value.slice(spaceIdx + 1) : '';
  }, [activeCommand, value]);

  const filteredCommands = useMemo(() => {
    if (!showPalette) return [];
    return commandFilter
      ? commands.filter((c) => c.name.startsWith(commandFilter.toLowerCase()))
      : commands;
  }, [showPalette, commandFilter, commands]);

  // ─── Mention autocomplete state ──────────────────────────────
  const showMentions = mentionFilter !== null && mentionableAgents.length > 0;

  const filteredMentions = useMemo(() => {
    if (mentionFilter === null) return [];
    const lower = mentionFilter.toLowerCase();
    return mentionableAgents.filter(
      (a) => a.id.toLowerCase().includes(lower) || a.name.toLowerCase().includes(lower),
    );
  }, [mentionFilter, mentionableAgents]);

  // Check if user typed a full command name followed by space (enter arg mode)
  const checkArgMode = useCallback(
    (newValue: string) => {
      if (!newValue.startsWith('/')) {
        setActiveCommand(null);
        return;
      }
      const spaceIdx = newValue.indexOf(' ');
      if (spaceIdx < 0) {
        setActiveCommand(null);
        return;
      }
      const cmdName = newValue.slice(1, spaceIdx).toLowerCase();
      const match = commands.find((c) => c.name === cmdName);
      if (match && match.args && match.args.length > 0) {
        setActiveCommand(match);
      } else {
        setActiveCommand(null);
      }
    },
    [commands],
  );

  // Count of visible items for keyboard navigation
  const visibleCount = activeCommand
    ? Infinity // let CommandPalette handle filtering
    : filteredCommands.length;

  /** Process an array of File objects and add them as attachments */
  const addFiles = useCallback(async (files: File[]) => {
    const results = await Promise.all(files.map(readFileAsAttachment));
    const valid = results.filter((r): r is WsAttachment => r !== null);
    if (valid.length > 0) {
      setAttachments((prev) => [...prev, ...valid]);
    }
  }, []);

  const resetInput = useCallback(() => {
    setValue('');
    setAttachments([]);
    setActiveCommand(null);
    setSelectedIndex(0);
    setMentionFilter(null);
    setMentionIndex(0);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, []);

  const handleSend = useCallback(() => {
    const trimmed = value.trim();
    if ((!trimmed && attachments.length === 0) || disabled) return;

    // If streaming and user sends a message, interrupt then send (queue enrichment)
    if (isStreaming && trimmed) {
      onStop?.();
      // Small delay to let cancellation propagate before sending new message
      setTimeout(() => {
        onSend(trimmed, attachments.length > 0 ? attachments : undefined);
      }, 150);
      resetInput();
      return;
    }

    // Check for slash command
    if (trimmed.startsWith('/') && onCommand) {
      const parsed = parseCommand(trimmed);
      if (parsed) {
        const match = commands.find((c) => c.name === parsed.name);
        if (match) {
          onCommand(parsed.name, parsed.args);
          resetInput();
          return;
        }
      }
    }

    onSend(trimmed, attachments.length > 0 ? attachments : undefined);
    resetInput();
  }, [value, disabled, isStreaming, onSend, onStop, onCommand, attachments, commands, resetInput]);

  const handleCommandSelect = useCallback(
    (cmd: SlashCommandDefinition) => {
      if (cmd.args && cmd.args.length > 0) {
        // Enter argument mode
        setValue(`/${cmd.name} `);
        setActiveCommand(cmd);
        setSelectedIndex(0);
        textareaRef.current?.focus();
      } else {
        // Execute immediately
        if (onCommand) {
          onCommand(cmd.name, []);
        }
        resetInput();
      }
    },
    [onCommand, resetInput],
  );

  const handleArgSelect = useCallback(
    (argValue: string) => {
      if (!activeCommand || !onCommand) return;
      onCommand(activeCommand.name, [argValue]);
      resetInput();
    },
    [activeCommand, onCommand, resetInput],
  );

  const handleDismiss = useCallback(() => {
    setActiveCommand(null);
    setSelectedIndex(0);
  }, []);

  const insertMention = useCallback((agent: MentionableAgent) => {
    if (!textareaRef.current) return;
    const ta = textareaRef.current;
    const cursorPos = ta.selectionStart;
    const text = ta.value;
    // Find the @ that started this mention
    let atPos = cursorPos - 1;
    while (atPos >= 0 && text[atPos] !== '@') atPos--;
    if (atPos < 0) return;
    const before = text.slice(0, atPos);
    const after = text.slice(cursorPos);
    const newValue = `${before}@${agent.id} ${after}`;
    setValue(newValue);
    setMentionFilter(null);
    setMentionIndex(0);
    // Set cursor after the inserted mention
    requestAnimationFrame(() => {
      const newPos = before.length + 1 + agent.id.length + 1;
      ta.selectionStart = newPos;
      ta.selectionEnd = newPos;
      ta.focus();
    });
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // Handle mention autocomplete
      if (showMentions && filteredMentions.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setMentionIndex((prev) => Math.min(prev + 1, filteredMentions.length - 1));
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setMentionIndex((prev) => Math.max(prev - 1, 0));
          return;
        }
        if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
          e.preventDefault();
          const selected = filteredMentions[mentionIndex];
          if (selected) insertMention(selected);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setMentionFilter(null);
          return;
        }
      }

      const paletteVisible = showPalette || !!activeCommand;

      if (paletteVisible) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelectedIndex((prev) => {
            const max = activeCommand ? 999 : filteredCommands.length - 1;
            return Math.min(prev + 1, max);
          });
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelectedIndex((prev) => Math.max(prev - 1, 0));
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          handleDismiss();
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          if (!activeCommand && filteredCommands.length > 0) {
            const cmd = filteredCommands[selectedIndex];
            if (cmd) {
              handleCommandSelect(cmd);
            }
          }
          return;
        }
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          if (!activeCommand && filteredCommands.length > 0) {
            const cmd = filteredCommands[selectedIndex];
            if (cmd) {
              handleCommandSelect(cmd);
              return;
            }
          }
          // In arg mode or no matching command — send as-is
          handleSend();
          return;
        }
      }

      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [showMentions, filteredMentions, mentionIndex, insertMention, showPalette, activeCommand, filteredCommands, selectedIndex, handleSend, handleCommandSelect, handleDismiss],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newValue = e.target.value;
      setValue(newValue);
      setSelectedIndex(0);
      checkArgMode(newValue);

      // Detect @mention
      if (mentionableAgents.length > 0) {
        const cursorPos = e.target.selectionStart;
        const textBeforeCursor = newValue.slice(0, cursorPos);
        const atMatch = textBeforeCursor.match(/@([\w-]*)$/);
        if (atMatch) {
          setMentionFilter(atMatch[1]);
          setMentionIndex(0);
        } else {
          setMentionFilter(null);
        }
      }
    },
    [checkArgMode, mentionableAgents.length],
  );

  const handleInput = useCallback(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    void addFiles(Array.from(files));
    e.target.value = '';
  }, [addFiles]);

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  // ─── Drag & Drop ──────────────────────────────────────────────

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      void addFiles(files);
    }
  }, [addFiles]);

  // ─── Paste ────────────────────────────────────────────────────

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    const files: File[] = [];

    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          files.push(file);
        }
      }
    }

    if (files.length > 0) {
      // Prevent the default paste if we're handling files
      // (only images typically come through as files from clipboard)
      e.preventDefault();
      void addFiles(files);
    }
    // If no files, let the default text paste happen
  }, [addFiles]);

  return (
    <div
      className="relative border-t border-border bg-card p-3"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Drop overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-20 flex items-center justify-center border-2 border-dashed border-accent bg-accent/10 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2">
            <Upload className="h-8 w-8 text-accent" />
            <span className="font-mono text-sm text-accent">Drop files to attach</span>
          </div>
        </div>
      )}

      {/* Attachment previews */}
      {attachments.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="group relative flex items-center gap-1.5 border border-border bg-background px-2 py-1.5"
            >
              {att.previewUrl ? (
                <img
                  src={att.previewUrl}
                  alt={att.filename}
                  className="h-8 w-8 object-cover"
                />
              ) : (
                <FileText className="h-4 w-4 text-muted-foreground" />
              )}
              <span className="max-w-[120px] truncate font-mono text-[10px] text-foreground/80">
                {att.filename}
              </span>
              <span className="font-mono text-[9px] text-muted-foreground">
                {att.size < 1024
                  ? `${att.size}B`
                  : att.size < 1024 * 1024
                    ? `${Math.round(att.size / 1024)}KB`
                    : `${(att.size / (1024 * 1024)).toFixed(1)}MB`}
              </span>
              <button
                onClick={() => removeAttachment(att.id)}
                className="ml-1 text-muted-foreground hover:text-destructive transition-colors"
                title="Remove"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        {/* Attachment button */}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled}
          className="flex h-10 w-10 items-center justify-center border border-border bg-card text-muted-foreground transition-colors hover:text-foreground hover:bg-accent/10 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Attach files"
        >
          <Paperclip className="h-4 w-4" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPT}
          onChange={handleFileSelect}
          className="hidden"
        />

        <div className="relative flex-1">
          {/* Command Palette */}
          {(showPalette || activeCommand) && (
            <CommandPalette
              commands={filteredCommands}
              filter={commandFilter}
              agents={agents}
              workflows={workflows}
              selectedIndex={selectedIndex}
              activeCommand={activeCommand}
              argFilter={argFilter}
              onSelect={handleCommandSelect}
              onSelectArg={handleArgSelect}
              onDismiss={handleDismiss}
            />
          )}

          {/* Mention autocomplete dropdown */}
          {showMentions && filteredMentions.length > 0 && (
            <div className="absolute bottom-full left-0 z-30 mb-1 w-56 border border-border bg-card shadow-lg">
              <div className="px-2 py-1 border-b border-border">
                <span className="font-mono text-[9px] uppercase text-muted-foreground">Mention agent</span>
              </div>
              {filteredMentions.map((agent, idx) => (
                <button
                  key={agent.id}
                  onMouseDown={(e) => { e.preventDefault(); insertMention(agent); }}
                  className={`flex w-full items-center gap-2 px-2 py-1.5 text-left font-mono text-[11px] transition-colors ${
                    idx === mentionIndex ? 'bg-accent/10 text-foreground' : 'text-secondary-foreground hover:bg-secondary/50'
                  }`}
                >
                  <span className="text-accent">@</span>
                  <span className="truncate">{agent.name}</span>
                  <span className="ml-auto text-[9px] text-muted-foreground">{agent.id}</span>
                </button>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            onPaste={handlePaste}
            placeholder={attachments.length > 0 ? 'Add a message or send attachments...' : 'Type / for commands...'}
            disabled={disabled}
            rows={1}
            className="w-full resize-none border border-border bg-input px-3 py-2.5 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none disabled:opacity-50"
          />
          {isStreaming && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
            </div>
          )}
        </div>
        <button
          onClick={isStreaming && !value.trim() ? onStop : handleSend}
          disabled={disabled || (!isStreaming && !value.trim() && attachments.length === 0)}
          className={`flex h-10 w-10 items-center justify-center border border-border transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
            isStreaming && !value.trim()
              ? 'bg-destructive text-destructive-foreground hover:bg-destructive/80'
              : 'bg-accent text-accent-foreground hover:bg-accent/80'
          }`}
          title={isStreaming && !value.trim() ? 'Stop generation' : value.trim() && isStreaming ? 'Interrupt and send' : 'Send message'}
        >
          {isStreaming && !value.trim() ? <Square className="h-4 w-4" /> : <Send className="h-4 w-4" />}
        </button>
      </div>
      <div className="mt-1.5 flex items-center justify-between">
        <span className="font-mono text-[9px] text-muted-foreground">
          ENTER to send · SHIFT+ENTER for new line · Type / for commands
          {attachments.length > 0 && ` · ${attachments.length} file${attachments.length > 1 ? 's' : ''} attached`}
        </span>
        {isStreaming && (
          <span className="flex items-center gap-1 font-mono text-[9px] text-accent">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-75 animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
            </span>
            STREAMING
          </span>
        )}
      </div>
    </div>
  );
}
