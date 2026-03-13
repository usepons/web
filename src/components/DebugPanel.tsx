import { useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api';
import {
  Bug,
  X,
  ShieldAlert,
  MessageCircleQuestion,
  Play,
  GitBranch,
  ChevronDown,
  ChevronRight,
  Send,
} from 'lucide-react';

interface DebugPanelProps {
  activeChannelId: string;
  activeSessionId?: string;
  onOpenWorkflows?: () => void;
}

type Tab = 'interactions' | 'workflows';

export function DebugPanel({ activeChannelId, activeSessionId, onOpenWorkflows }: DebugPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [tab, setTab] = useState<Tab>('interactions');
  const [log, setLog] = useState<string[]>([]);

  // Interaction form state
  const [interactionType, setInteractionType] = useState<'approval' | 'question'>('question');
  const [toolName, setToolName] = useState('git_push');
  const [toolArgs, setToolArgs] = useState('{"repo": "myrepo", "branch": "main"}');
  const [risk, setRisk] = useState<'low' | 'medium' | 'high'>('high');
  const [question, setQuestion] = useState('Which database should we use for this project?');
  const [options, setOptions] = useState('[{"id":"pg","label":"PostgreSQL"},{"id":"mysql","label":"MySQL"},{"id":"sqlite","label":"SQLite"}]');
  const [allowFreeText, setAllowFreeText] = useState(true);
  const [multiSelect, setMultiSelect] = useState(false);

  // Workflow form state
  const [workflowId, setWorkflowId] = useState('content-pipeline');
  const [workflowInputs, setWorkflowInputs] = useState('{"topic": "AI in Healthcare"}');

  const addLog = useCallback((msg: string) => {
    setLog((prev) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 50));
  }, []);

  const triggerInteraction = useCallback(async () => {
    try {
      let parsedArgs: Record<string, unknown> | undefined;
      let parsedOptions: { id: string; label: string; description?: string }[] | undefined;

      if (interactionType === 'approval' && toolArgs.trim()) {
        try { parsedArgs = JSON.parse(toolArgs); } catch { parsedArgs = undefined; }
      }
      if (interactionType === 'question' && options.trim()) {
        try { parsedOptions = JSON.parse(options); } catch { parsedOptions = undefined; }
      }

      const body: Record<string, unknown> = {
        type: interactionType,
        channelId: activeChannelId,
        sessionId: activeSessionId || 'debug-session',
      };

      if (interactionType === 'approval') {
        body.toolName = toolName;
        body.toolArguments = parsedArgs;
        body.risk = risk;
      } else {
        body.question = question;
        body.options = parsedOptions;
        body.allowFreeText = allowFreeText;
        body.multiSelect = multiSelect;
      }

      const res = await apiFetch('/api/debug/interaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        addLog(`Triggered ${interactionType} interaction → channel: ${activeChannelId}`);
      } else {
        const err = await res.json();
        addLog(`ERROR: ${err.error || res.statusText}`);
      }
    } catch (e) {
      addLog(`ERROR: ${String(e)}`);
    }
  }, [interactionType, toolName, toolArgs, risk, question, options, allowFreeText, multiSelect, activeChannelId, activeSessionId, addLog]);

  const triggerWorkflow = useCallback(async () => {
    try {
      let parsedInputs: Record<string, unknown> = {};
      try { parsedInputs = JSON.parse(workflowInputs); } catch { /* ignore */ }

      const res = await apiFetch(`/api/workflows/${workflowId}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inputs: parsedInputs }),
      });

      if (res.ok) {
        const run = await res.json();
        addLog(`Started workflow "${workflowId}" → run: ${run.id?.slice(0, 8)}...`);
      } else {
        const err = await res.json();
        addLog(`ERROR: ${err.error || res.statusText}`);
      }
    } catch (e) {
      addLog(`ERROR: ${String(e)}`);
    }
  }, [workflowId, workflowInputs, addLog]);

  // ─── Floating toggle button ───────────────────────────────────
  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-4 right-4 z-50 flex h-10 w-10 items-center justify-center border border-yellow-400/30 bg-yellow-400/10 text-yellow-400 hover:bg-yellow-400/20 transition-colors shadow-lg"
        title="Open Debug Panel"
      >
        <Bug className="h-5 w-5" />
      </button>
    );
  }

  // ─── Floating panel ───────────────────────────────────────────
  return (
    <div className={`fixed bottom-4 right-4 z-50 border border-yellow-400/30 bg-card shadow-xl ${isMinimized ? 'w-64' : 'w-96'}`}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-yellow-400/20 bg-yellow-400/5 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <Bug className="h-3.5 w-3.5 text-yellow-400" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-yellow-400">
            Debug Panel
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsMinimized(!isMinimized)}
            className="text-muted-foreground hover:text-foreground transition-colors p-0.5"
          >
            {isMinimized ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          <button
            onClick={() => setIsOpen(false)}
            className="text-muted-foreground hover:text-red-400 transition-colors p-0.5"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          {/* Context info */}
          <div className="px-3 py-1.5 border-b border-border/30 bg-background/50">
            <div className="font-mono text-[9px] text-muted-foreground">
              channel: <span className="text-foreground/70">{activeChannelId}</span>
            </div>
            {activeSessionId && (
              <div className="font-mono text-[9px] text-muted-foreground">
                session: <span className="text-foreground/70">{activeSessionId.slice(0, 12)}...</span>
              </div>
            )}
          </div>

          {/* Tabs */}
          <div className="flex border-b border-border/30">
            <button
              onClick={() => setTab('interactions')}
              className={`flex-1 px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider transition-colors ${
                tab === 'interactions' ? 'text-yellow-400 border-b-2 border-yellow-400' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Interactions
            </button>
            <button
              onClick={() => setTab('workflows')}
              className={`flex-1 px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider transition-colors ${
                tab === 'workflows' ? 'text-yellow-400 border-b-2 border-yellow-400' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Workflows
            </button>
          </div>

          {/* Tab content */}
          <div className="max-h-80 overflow-y-auto px-3 py-2 space-y-2">
            {tab === 'interactions' && (
              <>
                {/* Type toggle */}
                <div className="flex gap-1">
                  <button
                    onClick={() => setInteractionType('question')}
                    className={`flex items-center gap-1 px-2 py-1 font-mono text-[10px] border transition-colors ${
                      interactionType === 'question'
                        ? 'border-blue-400/30 bg-blue-400/10 text-blue-400'
                        : 'border-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <MessageCircleQuestion className="h-3 w-3" />
                    Question
                  </button>
                  <button
                    onClick={() => setInteractionType('approval')}
                    className={`flex items-center gap-1 px-2 py-1 font-mono text-[10px] border transition-colors ${
                      interactionType === 'approval'
                        ? 'border-red-400/30 bg-red-400/10 text-red-400'
                        : 'border-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <ShieldAlert className="h-3 w-3" />
                    Approval
                  </button>
                </div>

                {interactionType === 'approval' ? (
                  <>
                    <Field label="Tool name" value={toolName} onChange={setToolName} />
                    <Field label="Tool args (JSON)" value={toolArgs} onChange={setToolArgs} multiline />
                    <div>
                      <label className="font-mono text-[9px] text-muted-foreground">Risk</label>
                      <div className="flex gap-1 mt-0.5">
                        {(['low', 'medium', 'high'] as const).map((r) => (
                          <button
                            key={r}
                            onClick={() => setRisk(r)}
                            className={`px-2 py-0.5 font-mono text-[9px] border transition-colors ${
                              risk === r
                                ? r === 'high' ? 'border-red-400/30 bg-red-400/10 text-red-400'
                                  : r === 'medium' ? 'border-yellow-400/30 bg-yellow-400/10 text-yellow-400'
                                  : 'border-green-400/30 bg-green-400/10 text-green-400'
                                : 'border-border text-muted-foreground'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <Field label="Question" value={question} onChange={setQuestion} />
                    <Field label="Options (JSON array)" value={options} onChange={setOptions} multiline />
                    <div className="flex gap-3">
                      <Toggle label="Free text" value={allowFreeText} onChange={setAllowFreeText} />
                      <Toggle label="Multi-select" value={multiSelect} onChange={setMultiSelect} />
                    </div>
                  </>
                )}

                <button
                  onClick={triggerInteraction}
                  className="w-full flex items-center justify-center gap-1.5 border border-yellow-400/30 bg-yellow-400/10 px-3 py-1.5 font-mono text-[10px] text-yellow-400 hover:bg-yellow-400/20 transition-colors"
                >
                  <Send className="h-3 w-3" />
                  Trigger {interactionType === 'approval' ? 'Approval' : 'Question'}
                </button>
              </>
            )}

            {tab === 'workflows' && (
              <>
                <Field label="Workflow ID" value={workflowId} onChange={setWorkflowId} />
                <Field label="Inputs (JSON)" value={workflowInputs} onChange={setWorkflowInputs} multiline />
                <button
                  onClick={triggerWorkflow}
                  className="w-full flex items-center justify-center gap-1.5 border border-yellow-400/30 bg-yellow-400/10 px-3 py-1.5 font-mono text-[10px] text-yellow-400 hover:bg-yellow-400/20 transition-colors"
                >
                  <Play className="h-3 w-3" />
                  Start Workflow
                </button>
                <button
                  onClick={() => { if (onOpenWorkflows) onOpenWorkflows(); }}
                  className="w-full flex items-center justify-center gap-1.5 border border-border px-3 py-1 font-mono text-[9px] text-muted-foreground hover:text-foreground transition-colors"
                >
                  <GitBranch className="h-2.5 w-2.5" />
                  Open Workflow Panel (sidebar)
                </button>
              </>
            )}
          </div>

          {/* Log */}
          {log.length > 0 && (
            <div className="border-t border-border/30 px-3 py-1.5 max-h-24 overflow-y-auto bg-background/50">
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-[8px] uppercase tracking-wider text-muted-foreground">Log</span>
                <button
                  onClick={() => setLog([])}
                  className="font-mono text-[8px] text-muted-foreground hover:text-foreground transition-colors"
                >
                  clear
                </button>
              </div>
              {log.map((entry, i) => (
                <div key={i} className="font-mono text-[9px] text-foreground/60 leading-relaxed">
                  {entry}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── Small form helpers ───────────────────────────────────────

function Field({ label, value, onChange, multiline }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean }) {
  return (
    <div>
      <label className="font-mono text-[9px] text-muted-foreground">{label}</label>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={2}
          className="mt-0.5 w-full border border-border bg-background px-2 py-1 font-mono text-[10px] text-foreground placeholder:text-muted-foreground focus:border-yellow-400/50 focus:outline-none resize-none"
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="mt-0.5 w-full border border-border bg-background px-2 py-1 font-mono text-[10px] text-foreground placeholder:text-muted-foreground focus:border-yellow-400/50 focus:outline-none"
        />
      )}
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className="flex items-center gap-1.5 font-mono text-[9px]"
    >
      <span className={`inline-block h-3 w-5 border transition-colors ${
        value ? 'border-yellow-400/50 bg-yellow-400/20' : 'border-border bg-background'
      }`}>
        <span className={`block h-full w-1/2 transition-transform ${
          value ? 'translate-x-full bg-yellow-400' : 'bg-muted-foreground/30'
        }`} />
      </span>
      <span className={value ? 'text-foreground' : 'text-muted-foreground'}>{label}</span>
    </button>
  );
}
