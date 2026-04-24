/**
 * Structured request-scoped logger for the Vite dev plugin.
 *
 * Every /api request gets a short id; all log lines for that request share the
 * id so multi-turn flows can be correlated in the terminal. Colors are ANSI so
 * they render cleanly in most terminals; if a terminal doesn't support them
 * they just show the bracket markers.
 */

// ── ANSI codes ────────────────────────────────────────

const C = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
};

// Disable colors if NO_COLOR is set or stdout isn't a TTY
const useColor = !process.env.NO_COLOR && process.stdout.isTTY !== false;
const paint = (color: keyof typeof C, s: string) => (useColor ? `${C[color]}${s}${C.reset}` : s);

// ── Request id ────────────────────────────────────────

export function newRequestId(): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

// ── Timestamp ─────────────────────────────────────────

function ts(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return paint('gray', `[${hh}:${mm}:${ss}.${ms}]`);
}

function idTag(id: string): string {
  return paint('magenta', id);
}

// ── Param formatting ──────────────────────────────────

function formatParams(params: Record<string, any>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    if (v === '') continue;
    parts.push(`${paint('gray', k)}${paint('gray', '=')}${paint('cyan', String(v))}`);
  }
  return parts.join(' ');
}

// ── Public API ────────────────────────────────────────

export interface RequestLogContext {
  id: string;
  path: string;
  start: number;
}

export function logRequestStart(
  method: string,
  path: string,
  params: Record<string, any> = {},
): RequestLogContext {
  const id = newRequestId();
  const start = Date.now();
  const methodStr = paint('bold', paint('blue', method));
  const pathStr = paint('cyan', path);
  const paramStr = formatParams(params);
  console.log(
    `${ts()} ${idTag(id)} ${paint('gray', '→')} ${methodStr} ${pathStr}${paramStr ? '  ' + paramStr : ''}`,
  );
  return { id, path, start };
}

/** Log a progress line during a request (e.g. what the AI returned). */
export function logStep(ctx: RequestLogContext, message: string): void {
  console.log(`${ts()} ${idTag(ctx.id)}   ${paint('gray', message)}`);
}

/** Log a structured info step with label and fields, e.g. AI call stats. */
export function logStats(ctx: RequestLogContext, label: string, stats: Record<string, any>): void {
  const paramStr = formatParams(stats);
  console.log(
    `${ts()} ${idTag(ctx.id)}   ${paint('yellow', label)}  ${paramStr}`,
  );
}

export function logRequestEnd(
  ctx: RequestLogContext,
  status: number,
  detail: Record<string, any> = {},
): void {
  const elapsed = ((Date.now() - ctx.start) / 1000).toFixed(2);
  const ok = status < 400;
  const arrow = ok ? paint('green', '←') : paint('red', '✗');
  const statusStr = ok ? paint('green', String(status)) : paint('red', String(status));
  const paramStr = formatParams({ ...detail, elapsed: `${elapsed}s` });
  console.log(
    `${ts()} ${idTag(ctx.id)} ${arrow} ${statusStr}  ${paramStr}`,
  );
}

export function logRequestError(
  ctx: RequestLogContext,
  err: any,
  extra: Record<string, any> = {},
): void {
  const elapsed = ((Date.now() - ctx.start) / 1000).toFixed(2);
  const msg = err?.message ?? String(err);
  const paramStr = formatParams({ ...extra, elapsed: `${elapsed}s` });
  console.error(
    `${ts()} ${idTag(ctx.id)} ${paint('red', '✗')} ${paint('red', 'ERROR')}  ${paint('red', msg)}${paramStr ? '  ' + paramStr : ''}`,
  );
  if (err?.stack) {
    const indent = ' '.repeat(20);
    const stackLines = String(err.stack).split('\n').slice(0, 5);
    for (const line of stackLines) {
      console.error(`${indent}${paint('gray', line)}`);
    }
  }
}

/** Useful one-liner for things that aren't tied to a request (server startup, plugin init, etc.). */
export function logInfo(label: string, message: string): void {
  console.log(`${ts()} ${paint('blue', '[' + label + ']')} ${message}`);
}
