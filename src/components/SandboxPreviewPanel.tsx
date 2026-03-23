import { useState, memo, useRef, useCallback } from 'react';
import {
  RefreshCw,
  ExternalLink,
  FolderTree,
  Terminal,
  X,
  ChevronDown,
  ChevronRight,
  FileCode,
} from 'lucide-react';
import type { ConsoleEntry } from '@/hooks/useSandbox';

interface SandboxPreviewPanelProps {
  previewUrl: string;
  files: string[];
  consoleOutput: ConsoleEntry[];
  sandboxId: string;
  onClose: () => void;
  onClearConsole: () => void;
}

export const SandboxPreviewPanel = memo(function SandboxPreviewPanel({
  previewUrl,
  files,
  consoleOutput,
  sandboxId,
  onClose,
  onClearConsole,
}: SandboxPreviewPanelProps) {
  const [showFiles, setShowFiles] = useState(false);
  const [showConsole, setShowConsole] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const handleRefresh = useCallback(() => {
    if (iframeRef.current) {
      iframeRef.current.src = iframeRef.current.src;
    }
  }, []);

  const handleOpenExternal = useCallback(() => {
    window.open(previewUrl, '_blank');
  }, [previewUrl]);

  // Build file tree structure
  const fileTree = buildFileTree(files);

  return (
    <div className="flex h-full flex-col border-l border-border bg-background">
      {/* Toolbar */}
      <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        <span className="font-mono text-[10px] text-muted-foreground truncate flex-1">
          sandbox:{sandboxId.slice(0, 8)}
        </span>
        <button
          onClick={handleRefresh}
          className="p-1 hover:bg-muted rounded"
          title="Refresh preview"
        >
          <RefreshCw className="h-3 w-3 text-muted-foreground" />
        </button>
        <button
          onClick={handleOpenExternal}
          className="p-1 hover:bg-muted rounded"
          title="Open in new tab"
        >
          <ExternalLink className="h-3 w-3 text-muted-foreground" />
        </button>
        <button
          onClick={() => setShowFiles(!showFiles)}
          className={`p-1 hover:bg-muted rounded ${showFiles ? 'bg-muted' : ''}`}
          title="Toggle file browser"
        >
          <FolderTree className="h-3 w-3 text-muted-foreground" />
        </button>
        <button
          onClick={() => setShowConsole(!showConsole)}
          className={`p-1 hover:bg-muted rounded ${showConsole ? 'bg-muted' : ''}`}
          title="Toggle console"
        >
          <Terminal className="h-3 w-3 text-muted-foreground" />
        </button>
        <button
          onClick={onClose}
          className="p-1 hover:bg-muted rounded"
          title="Close preview"
        >
          <X className="h-3 w-3 text-muted-foreground" />
        </button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* File browser sidebar */}
        {showFiles && (
          <div className="w-48 border-r border-border overflow-y-auto p-2">
            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-2">
              Files
            </div>
            <FileTreeView tree={fileTree} />
          </div>
        )}

        {/* Main content area */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* iframe preview */}
          <div className="flex-1 overflow-hidden">
            <iframe
              ref={iframeRef}
              src={previewUrl}
              className="h-full w-full border-0"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              title="Sandbox Preview"
            />
          </div>

          {/* Console output area */}
          {showConsole && (
            <div className="h-40 border-t border-border overflow-y-auto bg-black/50">
              <div className="flex items-center justify-between px-2 py-1 border-b border-border/50">
                <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                  Console
                </span>
                <button
                  onClick={onClearConsole}
                  className="font-mono text-[9px] text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              </div>
              <div className="px-2 py-1">
                {consoleOutput.length === 0 ? (
                  <div className="font-mono text-[10px] text-muted-foreground/50 italic">
                    No output yet
                  </div>
                ) : (
                  consoleOutput.map((entry, i) => (
                    <div
                      key={i}
                      className={`font-mono text-[10px] leading-relaxed whitespace-pre-wrap ${
                        entry.stream === 'stderr'
                          ? 'text-red-400'
                          : 'text-green-400'
                      }`}
                    >
                      {entry.data}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

// ─── File tree helpers ──────────────────────────────────────────

interface TreeNode {
  name: string;
  path: string;
  children: TreeNode[];
  isFile: boolean;
}

function buildFileTree(files: string[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const file of files.sort()) {
    const parts = file.split('/');
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isFile = i === parts.length - 1;
      const existing = current.find((n) => n.name === part);

      if (existing) {
        current = existing.children;
      } else {
        const node: TreeNode = {
          name: part,
          path: parts.slice(0, i + 1).join('/'),
          children: [],
          isFile,
        };
        current.push(node);
        current = node.children;
      }
    }
  }

  return root;
}

function FileTreeView({ tree, depth = 0 }: { tree: TreeNode[]; depth?: number }) {
  return (
    <>
      {tree.map((node) => (
        <FileTreeNode key={node.path} node={node} depth={depth} />
      ))}
    </>
  );
}

function FileTreeNode({ node, depth }: { node: TreeNode; depth: number }) {
  const [expanded, setExpanded] = useState(depth < 2);

  return (
    <div>
      <div
        className="flex items-center gap-1 py-0.5 px-1 hover:bg-muted/50 rounded cursor-default"
        style={{ paddingLeft: `${depth * 12 + 4}px` }}
        onClick={() => !node.isFile && setExpanded(!expanded)}
      >
        {node.isFile ? (
          <FileCode className="h-3 w-3 text-muted-foreground shrink-0" />
        ) : expanded ? (
          <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0" />
        )}
        <span className="font-mono text-[10px] text-foreground/80 truncate">
          {node.name}
        </span>
      </div>
      {!node.isFile && expanded && (
        <FileTreeView tree={node.children} depth={depth + 1} />
      )}
    </div>
  );
}
