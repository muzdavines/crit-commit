import Anthropic from '@anthropic-ai/sdk';
import { execFile } from 'child_process';

// Default to the current Sonnet. Can be overridden per-call.
const DEFAULT_MODEL = 'claude-sonnet-4-5';
const DEFAULT_MAX_TOKENS = 4000;

// Lazy — constructed on first use so the server still boots cleanly without the key.
let client: Anthropic | null = null;
function getClient(): Anthropic | null {
  if (client) return client;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client = new Anthropic(); // reads ANTHROPIC_API_KEY from env
  return client;
}

export type ConversationRole = 'user' | 'assistant';
export interface ConversationTurn {
  role: ConversationRole;
  content: string;
}

export interface GenerateInput {
  /** Stable content cached across subsequent calls in the same 5-min window. */
  system?: string;
  /**
   * Optional running conversation history. When provided, it is passed verbatim
   * as the prior messages; `user` is appended as the newest user turn.
   */
  messages?: ConversationTurn[];
  /** The new user turn for this call. Required. */
  user: string;
  /** Override model. Defaults to claude-sonnet-4-5. */
  model?: string;
  /** Override max output tokens. Defaults to 4000. */
  maxTokens?: number;
  /** Disable the CLI fallback (useful for tests). */
  apiOnly?: boolean;
}

export interface GenerateResult {
  text: string;
  via: 'api' | 'cli';
  elapsedMs: number;
  /**
   * Updated conversation history after this call — includes the new user turn
   * and the model's assistant reply. Callers should store this and pass it
   * back as `messages` on the next call to maintain context.
   */
  history: ConversationTurn[];
  /** Cache token counts from the API response, if available. */
  cache?: { created?: number; hit?: number };
}

// ── Main entry ────────────────────────────────────────

export async function generate(input: GenerateInput): Promise<GenerateResult> {
  const started = Date.now();
  const a = getClient();

  if (a) {
    try {
      const result = await generateViaApi(a, input);
      return { ...result, elapsedMs: Date.now() - started };
    } catch (err: any) {
      if (input.apiOnly) throw err;
      const useColor = !process.env.NO_COLOR && process.stdout.isTTY !== false;
      const paint = (c: string, s: string) => (useColor ? `${c}${s}\x1b[0m` : s);
      console.warn(
        `${paint('\x1b[33m', '[anthropic]')} API call failed (${err?.status ?? '?'}): ${err?.message}. Falling back to CLI.`,
      );
      // fall through to CLI
    }
  } else if (input.apiOnly) {
    throw new Error('ANTHROPIC_API_KEY not set and apiOnly=true');
  }

  const text = await generateViaCli(input);
  const history = appendToHistory(input, text);
  return { text, via: 'cli', elapsedMs: Date.now() - started, history };
}

function appendToHistory(input: GenerateInput, assistantText: string): ConversationTurn[] {
  const prior = input.messages ?? [];
  return [
    ...prior,
    { role: 'user', content: input.user },
    { role: 'assistant', content: assistantText },
  ];
}

// ── API path (with prompt caching) ────────────────────

async function generateViaApi(
  a: Anthropic,
  input: GenerateInput,
): Promise<Omit<GenerateResult, 'elapsedMs'>> {
  const apiStart = Date.now();
  const model = input.model ?? DEFAULT_MODEL;
  const maxTokens = input.maxTokens ?? DEFAULT_MAX_TOKENS;

  const systemBlocks = input.system
    ? [
        {
          type: 'text' as const,
          text: input.system,
          cache_control: { type: 'ephemeral' as const },
        },
      ]
    : undefined;

  const prior = input.messages ?? [];
  const messages: Anthropic.MessageParam[] = [
    ...prior.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user' as const, content: input.user },
  ];

  const response = await a.messages.create({
    model,
    max_tokens: maxTokens,
    system: systemBlocks,
    messages,
  });

  // Concatenate any text blocks in the response
  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');

  const usage = response.usage;
  const cache = {
    created: (usage as any)?.cache_creation_input_tokens,
    hit: (usage as any)?.cache_read_input_tokens,
  };

  const cacheSummary =
    cache.hit || cache.created
      ? `  cache: +${cache.created ?? 0} new / ${cache.hit ?? 0} hit`
      : '  cache: miss';
  const elapsedSec = ((Date.now() - apiStart) / 1000).toFixed(2);
  const useColor = !process.env.NO_COLOR && process.stdout.isTTY !== false;
  const paint = (c: string, s: string) => (useColor ? `${c}${s}\x1b[0m` : s);
  console.log(
    `${paint('\x1b[34m', '[anthropic]')} ${paint('\x1b[1m', model)}  in=${usage.input_tokens} out=${usage.output_tokens}  turns=${prior.length}${cacheSummary}  (${elapsedSec}s)`,
  );

  const history = appendToHistory(input, text);
  return { text, via: 'api', cache, history };
}

// ── CLI fallback ──────────────────────────────────────

async function generateViaCli(input: GenerateInput): Promise<string> {
  // CLI is single-shot, so we flatten the history into one big prompt. Not ideal
  // (no caching, no native conversation) but keeps fallback functional.
  const history = input.messages ?? [];
  const transcript = history
    .map((m) => (m.role === 'user' ? `USER: ${m.content}` : `ASSISTANT: ${m.content}`))
    .join('\n\n');
  const parts = [
    input.system && `SYSTEM:\n${input.system}`,
    transcript && `PRIOR CONVERSATION:\n${transcript}`,
    `USER:\n${input.user}`,
  ].filter(Boolean);
  const fullPrompt = parts.join('\n\n');

  return new Promise<string>((resolve, reject) => {
    const started = Date.now();
    execFile(
      'claude',
      ['-p', fullPrompt, '--model', 'sonnet'],
      {
        timeout: 300000,
        maxBuffer: 4 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        const elapsed = ((Date.now() - started) / 1000).toFixed(2);
        const useColor = !process.env.NO_COLOR && process.stdout.isTTY !== false;
        const paint = (c: string, s: string) => (useColor ? `${c}${s}\x1b[0m` : s);
        if (error) {
          const kind = (error as any).killed ? 'timed out' : 'failed';
          console.error(`${paint('\x1b[31m', '[claude-cli]')} ${kind} after ${elapsed}s: ${error.message}`);
          if (stderr) console.error(`${paint('\x1b[31m', '[claude-cli]')} stderr: ${stderr.slice(0, 500)}`);
          reject(new Error(`Claude CLI ${kind} after ${elapsed}s: ${error.message}`));
        } else {
          console.log(
            `${paint('\x1b[36m', '[claude-cli]')} generated  chars=${stdout.length}  turns=${history.length}  (${elapsed}s)`,
          );
          resolve(stdout);
        }
      },
    );
  });
}

// ── Back-compat: old flat-string generate ─────────────

/** @deprecated Use generate({ system, user }) for caching benefits. */
export async function generateFlat(prompt: string): Promise<string> {
  const { text } = await generate({ user: prompt });
  return text;
}
