import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_INPUT_CHARS = 20000;

type ToneId =
  | 'natural'
  | 'professional'
  | 'casual'
  | 'academic'
  | 'concise'
  | 'fluency'
  | 'creative';

type DepthId = 'light' | 'balanced' | 'deep';
type RefinementId = 'none' | 'shorter' | 'simpler' | 'variation';

const VALID_TONES: ReadonlySet<string> = new Set([
  'natural',
  'professional',
  'casual',
  'academic',
  'concise',
  'fluency',
  'creative',
]);

const VALID_DEPTHS: ReadonlySet<string> = new Set(['light', 'balanced', 'deep']);
const VALID_REFINEMENTS: ReadonlySet<string> = new Set([
  'none',
  'shorter',
  'simpler',
  'variation',
]);

const TONE_GUIDANCE: Record<ToneId, string> = {
  natural:
    'Write in a grounded, authentic human voice. Favor everyday, precise words over stiff thesaurus swaps. Mix short, punchy sentences with longer ones that carry the thought forward naturally. Use contractions where they sound right.',
  professional:
    'Write with crisp, confident clarity suitable for a thoughtful colleague or client email, brief, or report. Keep the tone composed and direct—no corporate fluff, buzzwords, or overly formal filler.',
  casual:
    'Write the way a sharp, articulate person actually talks or messages a friend or teammate. Keep it relaxed, warm, and natural with everyday phrasing and contractions, without forcing slang.',
  academic:
    'Write with analytical precision and disciplined scholarly register suitable for a research paper or essay. Use accurate disciplinary phrasing, measured claims, and smooth logical transitions without sounding robotic or inflated.',
  concise:
    'Trim every unnecessary word, hedge, and redundant phrase while keeping the full meaning, nuance, and key facts intact. Aim for tight, effortless readability.',
  fluency:
    'Fix awkward phrasing, choppy rhythm, and grammatical friction so every sentence reads smoothly from start to finish while staying close to the writer’s original voice.',
  creative:
    'Refresh the passage with vivid, expressive phrasing and distinctive rhythm. Keep the underlying meaning accurate, but give the prose texture, energy, and a memorable cadence.',
};

const DEPTH_GUIDANCE: Record<DepthId, string> = {
  light:
    'Make light, targeted edits. Keep the original paragraph and sentence sequence mostly intact, smoothing wording and replacing only stiff or repetitive phrases.',
  balanced:
    'Restructure phrasing and sentence rhythm noticeably where it improves flow and naturalness. Break up formulaic openings and swap predictable connectors for natural transitions while preserving every core idea.',
  deep:
    'Fully re-express the ideas from the ground up with fresh syntax, reordered clauses where logic allows, and distinct sentence cadence. Every fact, figure, quote, name, and logical claim must remain completely faithful.',
};

const REFINEMENT_GUIDANCE: Record<RefinementId, string> = {
  none: '',
  shorter:
    'Additional instruction: Make this revision noticeably shorter and tighter than before while keeping all essential meaning.',
  simpler:
    'Additional instruction: Use simpler, plainer words and shorter sentences so a broad audience can follow effortlessly.',
  variation:
    'Additional instruction: Produce a fresh alternative phrasing that uses noticeably different sentence structures and word choices from an earlier standard rewrite.',
};

function buildSystemInstruction(
  tone: ToneId,
  depth: DepthId,
  refinement: RefinementId,
): string {
  const refinementLine = REFINEMENT_GUIDANCE[refinement];
  return [
    'You are an experienced human editor rewriting text so it sounds genuinely written by a thoughtful person.',
    '',
    `Tone target (${tone}): ${TONE_GUIDANCE[tone]}`,
    `Rewrite depth (${depth}): ${DEPTH_GUIDANCE[depth]}`,
    refinementLine ? refinementLine : null,
    '',
    'Editorial rules to follow strictly:',
    '- Preserve every fact, number, date, name, citation, and technical term accurately.',
    '- Preserve the original paragraph breaks and approximate structure unless merging/splitting sentences clearly improves rhythm.',
    '- Vary sentence length and openings organically so the prose has real human cadence (avoid monotonous subject-verb-object loops or symmetrical list-of-three phrasing).',
    '- Avoid overused formulaic phrases and AI-sounding clichés (such as: "delve into", "tapestry", "testament to", "underscore", "pivot", "pivotal", "foster", "intricate", "realm", "robust", "seamless", "furthermore", "moreover", "additionally", "in conclusion", "it is important to note", "navigating the complexities", "in today\'s fast-paced world", "game-changer", "elevate", "unlock").',
    '- Do not force awkward synonym swaps that distort meaning or sound unnatural; clarity and authentic voice come first.',
    '- Match the original language of the input text.',
    '- Output ONLY the rewritten text. No preamble, no quotes around the whole passage, no explanations, and no markdown headings unless present in the original.',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 502,
      message: 'The server API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'The rewriting service is temporarily rate-limited. Please wait a moment and try again.',
    };
  }
  if (lower.includes('timeout') || lower.includes('deadline')) {
    return {
      status: 504,
      message: 'The rewrite took too long to finish. Try shortening the text or trying again.',
    };
  }
  return {
    status: 502,
    message: 'Could not complete the rewrite right now. Please try again in a moment.',
  };
}

function writeSseEvent(res: Response, payload: Record<string, unknown>): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/paraphrase', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const rawTone = typeof body.tone === 'string' ? body.tone.toLowerCase() : 'natural';
    const rawDepth = typeof body.depth === 'string' ? body.depth.toLowerCase() : 'balanced';
    const rawRefinement =
      typeof body.refinement === 'string' ? body.refinement.toLowerCase() : 'none';

    if (!text) {
      res.status(400).json({ error: 'Please enter some text to rewrite.' });
      return;
    }

    if (text.length > MAX_INPUT_CHARS) {
      res.status(400).json({
        error: `Text is too long. Please keep it under ${MAX_INPUT_CHARS.toLocaleString()} characters.`,
      });
      return;
    }

    const tone: ToneId = VALID_TONES.has(rawTone) ? (rawTone as ToneId) : 'natural';
    const depth: DepthId = VALID_DEPTHS.has(rawDepth) ? (rawDepth as DepthId) : 'balanced';
    const refinement: RefinementId = VALID_REFINEMENTS.has(rawRefinement)
      ? (rawRefinement as RefinementId)
      : 'none';

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'The rewriting service is not configured yet. Please check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      const stream = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: buildSystemInstruction(tone, depth, refinement),
        input: text,
        generation_config: {
          thinking_level: 'low',
        },
        stream: true,
        store: false,
      });

      let emittedAny = false;
      for await (const event of stream) {
        if (clientClosed) {
          break;
        }
        if (
          event.event_type === 'step.delta' &&
          event.delta &&
          event.delta.type === 'text' &&
          typeof event.delta.text === 'string' &&
          event.delta.text.length > 0
        ) {
          emittedAny = true;
          writeSseEvent(res, { type: 'delta', text: event.delta.text });
        }
      }

      if (!clientClosed) {
        if (!emittedAny) {
          writeSseEvent(res, {
            type: 'error',
            message: 'No rewritten text was returned. Please try again.',
          });
        } else {
          writeSseEvent(res, { type: 'done' });
        }
        res.end();
      }
    } catch (err) {
      console.error('[paraphrase] Error:', err);
      if (!clientClosed) {
        const { message } = formatErrorMessage(err);
        writeSseEvent(res, { type: 'error', message });
        res.end();
      }
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Plainphrase server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
