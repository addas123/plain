import type { DepthId, ToneId } from './tones';

export interface HistoryEntry {
  id: string;
  createdAt: number;
  tone: ToneId;
  depth: DepthId;
  original: string;
  rewritten: string;
}

const HISTORY_KEY = 'plainphrase_history_v1';
const HISTORY_ENABLED_KEY = 'plainphrase_history_enabled';
const MAX_HISTORY_ITEMS = 30;

export function loadHistoryEnabled(): boolean {
  try {
    const raw = localStorage.getItem(HISTORY_ENABLED_KEY);
    if (raw === null) {
      return true;
    }
    return raw === 'true';
  } catch {
    return true;
  }
}

export function saveHistoryEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(HISTORY_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is HistoryEntry =>
        item &&
        typeof item.id === 'string' &&
        typeof item.createdAt === 'number' &&
        typeof item.tone === 'string' &&
        typeof item.depth === 'string' &&
        typeof item.original === 'string' &&
        typeof item.rewritten === 'string',
    );
  } catch {
    return [];
  }
}

export function persistHistory(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Ignore quota errors
  }
}

export function createHistoryEntry(
  original: string,
  rewritten: string,
  tone: ToneId,
  depth: DepthId,
): HistoryEntry {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    createdAt: Date.now(),
    tone,
    depth,
    original,
    rewritten,
  };
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) {
    return 'Just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return `${diffHr}h ago`;
  }
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
