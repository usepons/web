import type { LucideIcon } from 'lucide-react';
import {
  Bot, Code, Pen, Search, Palette, FolderKanban, Wrench,
  Shield, Cpu, Globe, Terminal, FileCode, Github, Layout,
  FileText, BarChart3, Clock, MessageSquare, Zap, Heart,
  Star, Briefcase, BookOpen, Camera, Music, Rocket, Target,
  Users, Database, Settings, Lightbulb, Layers,
} from 'lucide-react';

/** Curated Lucide icon name → component map */
export const LUCIDE_ICON_MAP: Record<string, LucideIcon> = {
  bot: Bot,
  code: Code,
  pen: Pen,
  search: Search,
  palette: Palette,
  'folder-kanban': FolderKanban,
  wrench: Wrench,
  shield: Shield,
  cpu: Cpu,
  globe: Globe,
  terminal: Terminal,
  'file-code': FileCode,
  github: Github,
  layout: Layout,
  'file-text': FileText,
  'bar-chart': BarChart3,
  clock: Clock,
  'message-square': MessageSquare,
  zap: Zap,
  heart: Heart,
  star: Star,
  briefcase: Briefcase,
  'book-open': BookOpen,
  camera: Camera,
  music: Music,
  rocket: Rocket,
  target: Target,
  users: Users,
  database: Database,
  settings: Settings,
  lightbulb: Lightbulb,
  layers: Layers,
};

/** All available Lucide icon names (sorted) */
export const LUCIDE_ICON_NAMES = Object.keys(LUCIDE_ICON_MAP).sort();

const EMOJI_REGEX = /^(\p{Emoji_Presentation}|\p{Extended_Pictographic})(\u200d(\p{Emoji_Presentation}|\p{Extended_Pictographic})|\ufe0f)*$/u;

export function isEmoji(str: string): boolean {
  return EMOJI_REGEX.test(str.trim());
}

const DEFAULT_COLOR = '#a1a1aa';

export interface ResolvedAgentStyle {
  IconComponent: LucideIcon | null;
  emoji: string | null;
  color: string;
}

export function resolveAgentStyle(agent: { icon?: string; color?: string }): ResolvedAgentStyle {
  const color = agent.color || DEFAULT_COLOR;
  const iconStr = agent.icon?.trim();

  if (!iconStr) {
    return { IconComponent: Bot, emoji: null, color };
  }

  if (isEmoji(iconStr)) {
    return { IconComponent: null, emoji: iconStr, color };
  }

  const Icon = LUCIDE_ICON_MAP[iconStr.toLowerCase()];
  return { IconComponent: Icon || Bot, emoji: null, color };
}

/** Convert hex color to rgba string */
export function hexToRgba(hex: string, opacity: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}
