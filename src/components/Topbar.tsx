import { useEffect, useState } from 'react';
import { Cpu, Zap } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import type { ConnectionStatus } from '@/lib/types';

interface TopbarProps {
  connectionStatus: ConnectionStatus;
  sessionCount: number;
  activeSession?: string;
  activeSessionTitle?: string;
  activeSessionKey?: string;
  onReconnect: () => void;
}

export function Topbar({ connectionStatus, sessionCount, activeSession, activeSessionTitle, activeSessionKey, onReconnect }: TopbarProps) {
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString());

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="flex h-12 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur-md">
      {/* Logo */}
      <div className="flex items-center gap-3">
        <div className="relative flex items-center gap-2">
          <Cpu className="h-4 w-4 text-accent" />
          <span className="relative font-sans text-sm font-bold tracking-wider text-foreground">
            CYBER
            <span className="text-accent">AGENCY</span>
          </span>
          {/* Glitch layers */}
          <span
            className="pointer-events-none absolute left-7 top-0 font-sans text-sm font-bold tracking-wider text-cyan-400 opacity-0 hover:opacity-70"
            style={{ animation: 'glitch1 2s ease-in-out infinite' }}
            aria-hidden="true"
          >
            PONS
          </span>
        </div>
        <span className="hidden text-[10px] text-muted-foreground sm:inline">
          COMMAND CENTER
        </span>
      </div>

      {/* Center Info */}
      <div className="hidden items-center gap-6 md:flex">
        <StatusBadge status={connectionStatus} />

        <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
          <Zap className="h-3 w-3" />
          <span>SESSIONS: {sessionCount}</span>
        </div>

        {activeSession && (
          <div className="flex items-center gap-3 font-mono text-[10px] text-muted-foreground truncate max-w-96">
            {activeSessionTitle && (
              <span className="text-foreground truncate">{activeSessionTitle}</span>
            )}
            {activeSessionKey && (
              <span className="text-muted-foreground shrink-0">
                <span className="text-muted-foreground/60">CH:</span>{' '}
                <span className="text-accent/80">{activeSessionKey}</span>
              </span>
            )}
            {!activeSessionTitle && !activeSessionKey && (
              <>CH: <span className="text-accent">{activeSession.slice(0, 12)}</span></>
            )}
          </div>
        )}
      </div>

      {/* Right — System Time */}
      <div className="flex items-center gap-4">
        {connectionStatus === 'disconnected' && (
          <button
            onClick={onReconnect}
            className="font-mono text-[10px] uppercase tracking-wider text-accent transition-colors hover:text-foreground"
          >
            RECONNECT
          </button>
        )}
        <div className="font-mono text-[10px] text-muted-foreground">
          <span className="hidden sm:inline">SYS.TIME </span>
          <span className="text-accent">{currentTime}</span>
        </div>
      </div>
    </header>
  );
}
