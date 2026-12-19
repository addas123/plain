export interface TextStats {
  words: number;
  chars: number;
  sentences: number;
  readingTime: string;
}

export function getTextStats(text: string): TextStats {
  const trimmed = text.trim();
  if (!trimmed) {
    return { words: 0, chars: 0, sentences: 0, readingTime: '0 min read' };
  }

  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const chars = text.length;
  const sentenceMatches = trimmed.match(/[^.!?]+(?:[.!?]+|$)/g);
  const sentences = sentenceMatches
    ? sentenceMatches.filter((s) => s.trim().length > 0).length
    : 0;

  const minutes = Math.max(1, Math.round(words / 220));
  const readingTime = words < 35 ? '<1 min read' : `${minutes} min read`;

  return { words, chars, sentences, readingTime };
}

export function formatLengthDelta(originalWords: number, rewrittenWords: number): string | null {
  if (originalWords === 0 || rewrittenWords === 0) {
    return null;
  }
  const diffPct = Math.round(((rewrittenWords - originalWords) / originalWords) * 100);
  if (diffPct === 0) {
    return 'Same length';
  }
  return diffPct > 0 ? `+${diffPct}% length` : `${diffPct}% length`;
}

export type DiffSegment =
  | { type: 'same'; value: string }
  | { type: 'added'; value: string }
  | { type: 'removed'; value: string };

function tokenize(text: string): string[] {
  return text.match(/\S+|\s+/g) ?? [];
}

/**
 * Computes a lightweight word-level diff (whitespace-preserving).
 * For very large passages, falls back to sentence-level comparison so the UI stays instant.
 */
export function computeWordDiff(original: string, rewritten: string): DiffSegment[] {
  const aTokens = tokenize(original);
  const bTokens = tokenize(rewritten);

  const aWords = aTokens.filter((t) => !/^\s+$/.test(t));
  const bWords = bTokens.filter((t) => !/^\s+$/.test(t));

  // Protect browser main thread on very large inputs
  if (aWords.length * bWords.length > 220000) {
    const aSentences = original.match(/[^.!?\n]+[.!?\n]*/g) ?? [original];
    const bSentences = rewritten.match(/[^.!?\n]+[.!?\n]*/g) ?? [rewritten];
    const aSet = new Set(aSentences.map((s) => s.trim().toLowerCase()));
    const result: DiffSegment[] = [];
    for (const seg of bSentences) {
      if (aSet.has(seg.trim().toLowerCase())) {
        result.push({ type: 'same', value: seg });
      } else {
        result.push({ type: 'added', value: seg });
      }
    }
    return result;
  }

  const m = aWords.length;
  const n = bWords.length;

  // Build LCS DP table on normalized words
  const normA = aWords.map((w) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));
  const normB = bWords.map((w) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));

  const cols = n + 1;
  const dp = new Uint16Array((m + 1) * cols);

  for (let i = m - 1; i >= 0; i--) {
    const rowOffset = i * cols;
    const nextRowOffset = (i + 1) * cols;
    const aw = normA[i];
    for (let j = n - 1; j >= 0; j--) {
      if (aw === normB[j]) {
        dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
      } else {
        const down = dp[nextRowOffset + j];
        const right = dp[rowOffset + j + 1];
        dp[rowOffset + j] = down >= right ? down : right;
      }
    }
  }

  // Track which rewritten words are unchanged
  const keptB = new Uint8Array(n);
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (normA[i] === normB[j]) {
      keptB[j] = 1;
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  const segments: DiffSegment[] = [];
  let wordIdx = 0;
  for (const token of bTokens) {
    if (/^\s+$/.test(token)) {
      const prev = segments[segments.length - 1];
      if (prev) {
        prev.value += token;
      } else {
        segments.push({ type: 'same', value: token });
      }
      continue;
    }

    const segType: DiffSegment['type'] = keptB[wordIdx] === 1 ? 'same' : 'added';
    wordIdx++;
    const prev = segments[segments.length - 1];
    if (prev && prev.type === segType) {
      prev.value += token;
    } else {
      segments.push({ type: segType, value: token });
    }
  }

  return segments;
}

export function downloadTextFile(content: string, tone: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `plainphrase-${tone}-${stamp}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
