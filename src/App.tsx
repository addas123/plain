import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  ArrowLeftRight,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import { Header } from './components/Header';
import type { ViewId } from './components/Header';
import { DiffView } from './components/DiffView';
import { HistoryView } from './components/HistoryView';
import { AboutView } from './components/AboutView';
import {
  DEPTH_OPTIONS,
  MAX_INPUT_CHARS,
  SAMPLE_PASSAGES,
  TONE_OPTIONS,
} from './lib/tones';
import type { DepthId, RefinementId, ToneId } from './lib/tones';
import {
  downloadTextFile,
  formatLengthDelta,
  getTextStats,
} from './lib/textUtils';
import {
  createHistoryEntry,
  loadHistory,
  loadHistoryEnabled,
  persistHistory,
  saveHistoryEnabled,
} from './lib/history';
import type { HistoryEntry } from './lib/history';

const THEME_KEY = 'plainphrase_theme';

function getInitialDarkMode(): boolean {
  if (typeof document !== 'undefined') {
    return document.documentElement.classList.contains('dark');
  }
  return false;
}

export default function App() {
  const [view, setView] = useState<ViewId>('rewrite');
  const [isDark, setIsDark] = useState<boolean>(getInitialDarkMode);

  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [lastOriginalForOutput, setLastOriginalForOutput] = useState('');
  const [tone, setTone] = useState<ToneId>('natural');
  const [depth, setDepth] = useState<DepthId>('balanced');

  const [isRewriting, setIsRewriting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const [historyEnabled, setHistoryEnabled] = useState<boolean>(loadHistoryEnabled);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);

  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const inputStats = useMemo(() => getTextStats(inputText), [inputText]);
  const outputStats = useMemo(() => getTextStats(outputText), [outputText]);
  const lengthDelta = useMemo(
    () =>
      outputText && lastOriginalForOutput
        ? formatLengthDelta(getTextStats(lastOriginalForOutput).words, outputStats.words)
        : null,
    [outputText, lastOriginalForOutput, outputStats.words],
  );

  const activeToneMeta = useMemo(
    () => TONE_OPTIONS.find((item) => item.id === tone) ?? TONE_OPTIONS[0],
    [tone],
  );

  const pushHistory = useCallback(
    (orig: string, rewritten: string, usedTone: ToneId, usedDepth: DepthId) => {
      if (!historyEnabled || !orig.trim() || !rewritten.trim()) {
        return;
      }
      setHistory((prev) => {
        const next = [createHistoryEntry(orig, rewritten, usedTone, usedDepth), ...prev].slice(
          0,
          30,
        );
        persistHistory(next);
        return next;
      });
    },
    [historyEnabled],
  );

  const handleToggleHistoryEnabled = useCallback((enabled: boolean) => {
    setHistoryEnabled(enabled);
    saveHistoryEnabled(enabled);
  }, []);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsRewriting(false);
  }, []);

  const runRewrite = useCallback(
    async (
      sourceOverride?: string,
      toneOverride?: ToneId,
      depthOverride?: DepthId,
      refinement: RefinementId = 'none',
    ) => {
      const textToRewrite = (sourceOverride ?? inputText).trim();
      const chosenTone = toneOverride ?? tone;
      const chosenDepth = depthOverride ?? depth;

      if (!textToRewrite) {
        setErrorMessage('Enter or paste some text on the left to rewrite.');
        inputRef.current?.focus();
        return;
      }

      if (textToRewrite.length > MAX_INPUT_CHARS) {
        setErrorMessage(
          `Text exceeds ${MAX_INPUT_CHARS.toLocaleString()} characters. Please shorten it first.`,
        );
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setErrorMessage(null);
      setIsRewriting(true);
      setShowCompare(false);
      setCopied(false);
      setOutputText('');
      setLastOriginalForOutput(textToRewrite);

      let accumulated = '';
      let receivedError = false;

      try {
        const response = await fetch('/api/paraphrase', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: textToRewrite,
            tone: chosenTone,
            depth: chosenDepth,
            refinement,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let errText = 'Could not rewrite text right now. Please try again.';
          try {
            const data = (await response.json()) as { error?: string };
            if (data && typeof data.error === 'string' && data.error.trim()) {
              errText = data.error;
            }
          } catch {
            // Keep default message
          }
          setErrorMessage(errText);
          receivedError = true;
          return;
        }

        if (!response.body) {
          setErrorMessage('Streaming response was unavailable. Please try again.');
          receivedError = true;
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() ?? '';

          for (const part of parts) {
            const line = part
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!line) {
              continue;
            }
            const rawJson = line.slice(6).trim();
            if (!rawJson) {
              continue;
            }
            try {
              const event = JSON.parse(rawJson) as {
                type: string;
                text?: string;
                message?: string;
              };
              if (event.type === 'delta' && typeof event.text === 'string') {
                accumulated += event.text;
                setOutputText(accumulated);
              } else if (event.type === 'error') {
                receivedError = true;
                setErrorMessage(
                  event.message || 'Could not complete the rewrite. Please try again.',
                );
              }
            } catch {
              // Ignore malformed partial SSE chunk
            }
          }
        }

        if (!receivedError && accumulated.trim()) {
          pushHistory(textToRewrite, accumulated.trim(), chosenTone, chosenDepth);
        } else if (!receivedError && !accumulated.trim()) {
          setErrorMessage('No rewritten text was returned. Please try again.');
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          if (accumulated.trim()) {
            pushHistory(textToRewrite, accumulated.trim(), chosenTone, chosenDepth);
          }
          return;
        }
        setErrorMessage('Network error while connecting to the server. Please try again.');
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsRewriting(false);
        }
      }
    },
    [inputText, tone, depth, pushHistory],
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isRewriting) {
        void runRewrite();
      }
    }
  };

  const handlePaste = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText) {
        setInputText(clipText.slice(0, MAX_INPUT_CHARS));
        setErrorMessage(null);
        setPasteNotice('Pasted');
        window.setTimeout(() => setPasteNotice(null), 1500);
        inputRef.current?.focus();
      }
    } catch {
      setPasteNotice('Press Ctrl/⌘+V');
      window.setTimeout(() => setPasteNotice(null), 2000);
      inputRef.current?.focus();
    }
  };

  const handleCopyOutput = async () => {
    if (!outputText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(outputText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSwap = () => {
    if (!outputText || isRewriting) {
      return;
    }
    setInputText(outputText);
    setOutputText('');
    setLastOriginalForOutput('');
    setShowCompare(false);
    setErrorMessage(null);
    inputRef.current?.focus();
  };

  const handleClear = () => {
    if (isRewriting) {
      handleStop();
    }
    setInputText('');
    setOutputText('');
    setLastOriginalForOutput('');
    setShowCompare(false);
    setErrorMessage(null);
    inputRef.current?.focus();
  };

  const handleLoadSample = (sampleText: string, sampleTone: ToneId) => {
    setInputText(sampleText);
    setTone(sampleTone);
    setErrorMessage(null);
    setShowCompare(false);
    setOutputText('');
    inputRef.current?.focus();
  };

  const handleRestoreEntry = (entry: HistoryEntry) => {
    setInputText(entry.original);
    setOutputText(entry.rewritten);
    setLastOriginalForOutput(entry.original);
    setTone(entry.tone);
    setDepth(entry.depth);
    setShowCompare(false);
    setErrorMessage(null);
    setView('rewrite');
  };

  const handleDeleteEntry = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persistHistory(next);
      return next;
    });
  };

  const handleClearHistory = () => {
    setHistory([]);
    persistHistory([]);
  };

  const isOverLimit = inputText.length > MAX_INPUT_CHARS;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#111827] dark:bg-[#0D0F12] dark:text-[#E8EAED] transition-colors duration-200">
      <Header
        activeView={view}
        onNavigate={setView}
        historyCount={history.length}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
      />

      <main className="flex-1 flex flex-col">
        {view === 'rewrite' && (
          <div className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-12 sm:pt-9">
            {/* Compact Workspace Title */}
            <div className="mb-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <h1 className="font-display text-[26px] sm:text-[30px] font-semibold tracking-[-0.02em] text-[#111827] dark:text-[#F3F4F6] text-balance">
                Rewrite in a natural human voice
              </h1>
              <p className="text-sm text-[#5B6472] dark:text-[#949BA8] whitespace-nowrap">
                {activeToneMeta.description}
              </p>
            </div>

            {/* Tone & Depth Control Bar */}
            <div className="mb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Writing tone"
                className="flex items-center gap-1 p-1 bg-[#ECEEF2] dark:bg-[#171A21] rounded-lg overflow-x-auto no-scrollbar max-w-full"
              >
                {TONE_OPTIONS.map((item) => {
                  const selected = tone === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setTone(item.id)}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] dark:focus-visible:ring-[#3B82F6] ${
                        selected
                          ? 'bg-white text-[#111827] shadow-xs dark:bg-[#252A34] dark:text-[#F3F4F6]'
                          : 'text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#E8EAED]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 self-start lg:self-auto shrink-0">
                <span className="text-xs font-medium text-[#5B6472] dark:text-[#949BA8] whitespace-nowrap">
                  Depth
                </span>
                <div
                  role="radiogroup"
                  aria-label="Rewrite depth"
                  className="flex items-center gap-1 p-1 bg-[#ECEEF2] dark:bg-[#171A21] rounded-lg"
                >
                  {DEPTH_OPTIONS.map((opt) => {
                    const selected = depth === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        title={opt.description}
                        onClick={() => setDepth(opt.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] dark:focus-visible:ring-[#3B82F6] ${
                          selected
                            ? 'bg-white text-[#111827] shadow-xs dark:bg-[#252A34] dark:text-[#F3F4F6]'
                            : 'text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#E8EAED]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Unified Two-Pane Editor Sheet (Single Elevation) */}
            <div className="bg-white dark:bg-[#14171C] border border-[#E2E5E9] dark:border-[#242933] rounded-xl overflow-hidden transition-colors duration-200">
              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E5E9] dark:divide-[#242933]">
                {/* Left Pane: Original */}
                <div className="flex flex-col min-h-[340px] lg:min-h-[430px]">
                  <div className="px-5 h-12 flex items-center justify-between gap-2 border-b border-[#EEF0F3] dark:border-[#1E222B]">
                    <label
                      htmlFor="original-text"
                      className="text-xs font-semibold text-[#5B6472] dark:text-[#949BA8] whitespace-nowrap"
                    >
                      Original
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handlePaste}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1E222B] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{pasteNotice ?? 'Paste'}</span>
                      </button>
                      {inputText && (
                        <button
                          type="button"
                          onClick={handleClear}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#F3F4F6] dark:hover:bg-[#1E222B] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Clear</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="relative flex-1 flex flex-col">
                    <textarea
                      id="original-text"
                      ref={inputRef}
                      value={inputText}
                      onChange={(e) => {
                        setInputText(e.target.value);
                        if (errorMessage) {
                          setErrorMessage(null);
                        }
                      }}
                      onKeyDown={handleKeyDown}
                      placeholder="Type or paste the text you want to rewrite…"
                      spellCheck
                      className="flex-1 w-full resize-none bg-transparent px-5 py-5 text-[16px] leading-[1.72] text-[#111827] dark:text-[#E8EAED] placeholder:text-[#8A93A2] dark:placeholder:text-[#666E7C] focus:outline-none min-h-[240px]"
                    />

                    {!inputText && (
                      <div className="px-5 pb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6B7280] dark:text-[#8A93A2]">
                        <span>Try a sample:</span>
                        {SAMPLE_PASSAGES.map((sample, idx) => (
                          <span key={sample.label} className="inline-flex items-center gap-2">
                            {idx > 0 && <span aria-hidden="true">·</span>}
                            <button
                              type="button"
                              onClick={() => handleLoadSample(sample.text, sample.tone)}
                              className="text-[#1D4ED8] dark:text-[#60A5FA] hover:underline underline-offset-2 cursor-pointer whitespace-nowrap"
                            >
                              {sample.label}
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="px-5 h-11 flex items-center justify-between gap-3 border-t border-[#EEF0F3] dark:border-[#1E222B] text-xs text-[#5B6472] dark:text-[#8A93A2] tabular-nums">
                    <div className="flex items-center gap-2 truncate">
                      <span>{inputStats.words} words</span>
                      <span aria-hidden="true">·</span>
                      <span className={isOverLimit ? 'text-[#DC2626] dark:text-[#F87171] font-medium' : ''}>
                        {inputStats.chars.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()} chars
                      </span>
                      {inputStats.words > 0 && (
                        <>
                          <span aria-hidden="true" className="hidden sm:inline">·</span>
                          <span className="hidden sm:inline">{inputStats.readingTime}</span>
                        </>
                      )}
                    </div>
                    <span className="hidden sm:inline font-mono text-[11px] text-[#8A93A2] dark:text-[#666E7C] whitespace-nowrap">
                      Ctrl/⌘ + Enter
                    </span>
                  </div>
                </div>

                {/* Right Pane: Rewritten */}
                <div className="flex flex-col min-h-[340px] lg:min-h-[430px] bg-[#FAFBFD] dark:bg-[#111419]">
                  <div className="px-5 h-12 flex items-center justify-between gap-2 border-b border-[#EEF0F3] dark:border-[#1E222B]">
                    <span className="text-xs font-semibold text-[#5B6472] dark:text-[#949BA8] whitespace-nowrap">
                      Rewritten
                    </span>
                    <div className="flex items-center gap-1">
                      {outputText && !isRewriting && (
                        <>
                          <button
                            type="button"
                            onClick={() => setShowCompare((c) => !c)}
                            aria-pressed={showCompare}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                              showCompare
                                ? 'bg-[#DBEAFE] text-[#1E3A8A] dark:bg-[#1E3A8A]/45 dark:text-[#DBEAFE]'
                                : 'text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#ECEEF2] dark:hover:bg-[#1E222B]'
                            }`}
                          >
                            Compare
                          </button>
                          <button
                            type="button"
                            onClick={handleSwap}
                            title="Move rewritten text into Original for another pass"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#ECEEF2] dark:hover:bg-[#1E222B] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Swap</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadTextFile(outputText, tone)}
                            title="Download as text file"
                            aria-label="Download rewritten text"
                            className="inline-flex items-center justify-center p-1.5 text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#ECEEF2] dark:hover:bg-[#1E222B] rounded-md transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={handleCopyOutput}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#ECEEF2] dark:hover:bg-[#1E222B] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {copied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 px-5 py-5 overflow-y-auto editor-scroll min-h-[240px]">
                    {errorMessage ? (
                      <div className="h-full flex flex-col items-start justify-center max-w-md">
                        <p className="text-sm font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
                          {errorMessage}
                        </p>
                        {inputText.trim() && (
                          <button
                            type="button"
                            onClick={() => void runRewrite()}
                            className="mt-3 px-3 py-1.5 text-xs font-medium text-[#111827] dark:text-[#F3F4F6] bg-white dark:bg-[#1D222B] border border-[#D1D5DB] dark:border-[#323946] hover:bg-[#F3F4F6] dark:hover:bg-[#252A34] rounded-md transition-colors cursor-pointer"
                          >
                            Try again
                          </button>
                        )}
                      </div>
                    ) : outputText ? (
                      showCompare && !isRewriting ? (
                        <div>
                          <DiffView original={lastOriginalForOutput} rewritten={outputText} />
                          <p className="mt-4 text-xs text-[#6B7280] dark:text-[#8A93A2]">
                            Highlighted phrases show updated wording compared to your original draft.
                          </p>
                        </div>
                      ) : (
                        <div className="whitespace-pre-wrap break-words text-[16px] leading-[1.72] text-[#111827] dark:text-[#E8EAED]">
                          {outputText}
                          {isRewriting && <span className="streaming-caret" aria-hidden="true" />}
                        </div>
                      )
                    ) : isRewriting ? (
                      <div className="text-[15px] text-[#6B7280] dark:text-[#8A93A2]">
                        Rewriting in a {tone} tone…
                      </div>
                    ) : (
                      <div className="h-full flex flex-col justify-center">
                        <p className="text-[15px] text-[#6B7280] dark:text-[#7D8696]">
                          Your rewritten text will appear here.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="px-5 h-11 flex items-center justify-between gap-2 border-t border-[#EEF0F3] dark:border-[#1E222B] text-xs text-[#5B6472] dark:text-[#8A93A2] tabular-nums">
                    <div className="flex items-center gap-2 truncate">
                      {outputStats.words > 0 ? (
                        <>
                          <span>{outputStats.words} words</span>
                          {lengthDelta && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{lengthDelta}</span>
                            </>
                          )}
                        </>
                      ) : (
                        <span>Ready</span>
                      )}
                    </div>

                    {outputText && !isRewriting && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void runRewrite(lastOriginalForOutput || inputText, tone, depth, 'shorter')}
                          className="px-2 py-1 text-xs font-medium text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#ECEEF2] dark:hover:bg-[#1E222B] rounded transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Shorter
                        </button>
                        <button
                          type="button"
                          onClick={() => void runRewrite(lastOriginalForOutput || inputText, tone, depth, 'simpler')}
                          className="px-2 py-1 text-xs font-medium text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#ECEEF2] dark:hover:bg-[#1E222B] rounded transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Simpler
                        </button>
                        <button
                          type="button"
                          onClick={() => void runRewrite(lastOriginalForOutput || inputText, tone, depth, 'variation')}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#5B6472] dark:text-[#949BA8] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-[#ECEEF2] dark:hover:bg-[#1E222B] rounded transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Single Primary Action Row */}
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-xs text-[#6B7280] dark:text-[#8A93A2]">
                Free to use with no API key required · Text is not stored on the server
              </p>

              <div className="flex items-center gap-3 self-end sm:self-auto">
                {isRewriting ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-[#111827] dark:text-[#F3F4F6] bg-white dark:bg-[#1B1F27] border border-[#D1D5DB] dark:border-[#323946] hover:bg-[#F3F4F6] dark:hover:bg-[#252A34] rounded-lg transition-colors duration-150 cursor-pointer whitespace-nowrap min-h-[42px]"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void runRewrite()}
                    disabled={!inputText.trim() || isOverLimit}
                    className="inline-flex items-center justify-center px-6 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-45 disabled:hover:bg-[#1D4ED8] dark:disabled:hover:bg-[#2563EB] disabled:cursor-not-allowed rounded-lg transition-colors duration-150 cursor-pointer whitespace-nowrap min-h-[42px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1D4ED8] dark:focus-visible:ring-offset-[#0D0F12]"
                  >
                    Rewrite in {activeToneMeta.label}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {view === 'history' && (
          <HistoryView
            entries={history}
            historyEnabled={historyEnabled}
            onToggleHistoryEnabled={handleToggleHistoryEnabled}
            onRestore={handleRestoreEntry}
            onDelete={handleDeleteEntry}
            onClearAll={handleClearHistory}
            onStartWriting={() => setView('rewrite')}
          />
        )}

        {view === 'about' && <AboutView onStartWriting={() => setView('rewrite')} />}
      </main>

      <footer className="w-full border-t border-[#E2E5E9] dark:border-[#222730] bg-[#F7F8FA] dark:bg-[#0D0F12] transition-colors duration-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-5 text-center text-sm text-[#5B6472] dark:text-[#949BA8]">
          Made by{' '}
          <span className="font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
            Anup Das
          </span>{' '}
          for his friend{' '}
          <span className="font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
            Pabithra Das
          </span>
          .
        </div>
      </footer>
    </div>
  );
}
