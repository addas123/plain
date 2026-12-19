import { useMemo, useState } from 'react';
import { Check, Copy, RotateCcw, Search, Trash2 } from 'lucide-react';
import type { HistoryEntry } from '../lib/history';
import { formatRelativeTime } from '../lib/history';
import { TONE_OPTIONS } from '../lib/tones';
import type { ToneId } from '../lib/tones';
import { getTextStats } from '../lib/textUtils';

interface HistoryViewProps {
  entries: HistoryEntry[];
  historyEnabled: boolean;
  onToggleHistoryEnabled: (enabled: boolean) => void;
  onRestore: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onStartWriting: () => void;
}

const TONE_LABEL_MAP: Record<ToneId, string> = TONE_OPTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<ToneId, string>,
);

export function HistoryView({
  entries,
  historyEnabled,
  onToggleHistoryEnabled,
  onRestore,
  onDelete,
  onClearAll,
  onStartWriting,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [toneFilter, setToneFilter] = useState<'all' | ToneId>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (toneFilter !== 'all' && entry.tone !== toneFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        entry.original.toLowerCase().includes(q) ||
        entry.rewritten.toLowerCase().includes(q)
      );
    });
  }, [entries, query, toneFilter]);

  const handleCopy = async (entry: HistoryEntry) => {
    try {
      await navigator.clipboard.writeText(entry.rewritten);
      setCopiedId(entry.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard API may be unavailable
    }
  };

  return (
    <section className="max-w-[920px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2E5E9] dark:border-[#222730]">
        <div>
          <h1 className="font-display text-[28px] font-semibold tracking-[-0.02em] text-[#111827] dark:text-[#F3F4F6]">
            History
          </h1>
          <p className="mt-1 text-sm text-[#5B6472] dark:text-[#949BA8]">
            Stored only inside this browser. Nothing is kept on any server.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <label className="inline-flex items-center gap-2 text-sm text-[#374151] dark:text-[#CBD2DC] cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={historyEnabled}
              onChange={(e) => onToggleHistoryEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#1D4ED8] dark:accent-[#3B82F6] rounded cursor-pointer"
            />
            Save locally
          </label>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  window.setTimeout(() => setConfirmClear(false), 3500);
                  return;
                }
                setConfirmClear(false);
                onClearAll();
              }}
              className={`text-sm font-medium whitespace-nowrap cursor-pointer transition-colors px-2 py-1 rounded ${
                confirmClear
                  ? 'text-[#DC2626] dark:text-[#F87171] hover:bg-[#FEE2E2]/70 dark:hover:bg-[#7F1D1D]/30'
                  : 'text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
              }`}
            >
              {confirmClear ? 'Confirm clear all' : 'Clear all'}
            </button>
          )}
        </div>
      </div>

      {entries.length > 0 && (
        <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E5E9] dark:border-[#222730]">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-[#6B7280] dark:text-[#949BA8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search past rewrites"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#14171C] border border-[#E2E5E9] dark:border-[#252A33] rounded-lg text-[#111827] dark:text-[#E8EAED] placeholder:text-[#8A93A2] dark:placeholder:text-[#666E7C] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 dark:focus:ring-[#3B82F6]/40"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setToneFilter('all')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                toneFilter === 'all'
                  ? 'bg-[#111827] text-white dark:bg-[#F3F4F6] dark:text-[#0D0F12]'
                  : 'text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
              }`}
            >
              All
            </button>
            {TONE_OPTIONS.map((tone) => (
              <button
                key={tone.id}
                type="button"
                onClick={() => setToneFilter(tone.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  toneFilter === tone.id
                    ? 'bg-[#111827] text-white dark:bg-[#F3F4F6] dark:text-[#0D0F12]'
                    : 'text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6]'
                }`}
              >
                {tone.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-[16px] text-[#374151] dark:text-[#CBD2DC]">
            {historyEnabled
              ? 'No rewrites saved yet.'
              : 'Local history is turned off.'}
          </p>
          <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#8A93A2]">
            {historyEnabled
              ? 'Your recent rewrites will appear here automatically so you can revisit them anytime.'
              : 'Enable "Save locally" above if you want rewrites kept in this browser.'}
          </p>
          <button
            type="button"
            onClick={onStartWriting}
            className="mt-6 inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
          >
            Go to editor
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center text-sm text-[#5B6472] dark:text-[#949BA8]">
          No saved rewrites match your current filter.
        </div>
      ) : (
        <ul className="divide-y divide-[#E2E5E9] dark:divide-[#222730]">
          {filtered.map((entry) => {
            const words = getTextStats(entry.rewritten).words;
            const isCopied = copiedId === entry.id;
            return (
              <li key={entry.id} className="py-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 text-xs text-[#5B6472] dark:text-[#949BA8] tabular-nums">
                    <span className="font-medium text-[#111827] dark:text-[#E8EAED]">
                      {TONE_LABEL_MAP[entry.tone] ?? entry.tone}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{entry.depth} depth</span>
                    <span aria-hidden="true">·</span>
                    <span>{words} words</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(entry.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onRestore(entry)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#374151] dark:text-[#CBD2DC] hover:text-[#111827] dark:hover:text-white hover:bg-[#ECEEF2] dark:hover:bg-[#1B1F27] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(entry)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#374151] dark:text-[#CBD2DC] hover:text-[#111827] dark:hover:text-white hover:bg-[#ECEEF2] dark:hover:bg-[#1B1F27] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(entry.id)}
                      aria-label="Delete saved rewrite"
                      className="inline-flex items-center justify-center p-1.5 text-[#6B7280] dark:text-[#8A93A2] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#ECEEF2] dark:hover:bg-[#1B1F27] rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm leading-relaxed">
                  <div>
                    <p className="text-xs text-[#6B7280] dark:text-[#8A93A2] mb-1">Original</p>
                    <p className="text-[#4B5563] dark:text-[#9CA3AF] line-clamp-3 whitespace-pre-wrap">
                      {entry.original}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6B7280] dark:text-[#8A93A2] mb-1">Rewritten</p>
                    <p className="text-[#111827] dark:text-[#E8EAED] line-clamp-3 whitespace-pre-wrap">
                      {entry.rewritten}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
