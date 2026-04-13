/**
 * ANSI / BBS-style text builder for the town screen.
 * Generates styled HTML that looks like a BBS door game.
 *
 * Uses box-drawing characters (─│┌┐└┘├┤┬┴┼) and
 * double-line variants (═║╔╗╚╝╠╣╦╩╬) for headers.
 */

// CSS color class shortcuts
export type Color =
  | 'white' | 'gray' | 'dark' | 'red' | 'green' | 'blue'
  | 'cyan' | 'yellow' | 'magenta' | 'bright-white' | 'bright-cyan'
  | 'bright-yellow' | 'bright-green' | 'bright-red' | 'bright-magenta';

interface StyledSpan {
  text: string;
  color: Color;
  bold?: boolean;
}

type StyledLine = StyledSpan[];

/**
 * Low-level: wrap text in a <span> with a CSS class.
 */
export function span(text: string, color: Color, bold = false): string {
  const cls = bold ? `ansi-${color} ansi-bold` : `ansi-${color}`;
  return `<span class="${cls}">${escapeHtml(text)}</span>`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Sentinel color value meaning "this segment is already HTML — pass through as-is."
 */
export const RAW = '__raw__' as unknown as Color;

/**
 * Build a styled line from mixed segments.
 * Use RAW as the color to pass pre-built HTML through without escaping.
 */
export function line(...segments: [string, Color, boolean?][]): string {
  return segments.map(([text, color, bold]) =>
    color === (RAW as any) ? text : span(text, color, bold)
  ).join('');
}

/**
 * Pad or truncate a string to a fixed width.
 */
export function pad(s: string, width: number, align: 'left' | 'right' | 'center' = 'left'): string {
  if (s.length >= width) return s.slice(0, width);
  const diff = width - s.length;
  if (align === 'right') return ' '.repeat(diff) + s;
  if (align === 'center') {
    const left = Math.floor(diff / 2);
    return ' '.repeat(left) + s + ' '.repeat(diff - left);
  }
  return s + ' '.repeat(diff);
}

// ============================================================================
// BOX DRAWING
// ============================================================================

const BOX_SINGLE = {
  tl: '┌', tr: '┐', bl: '└', br: '┘',
  h: '─', v: '│',
  lt: '├', rt: '┤', tt: '┬', bt: '┴', cross: '┼',
};

const BOX_DOUBLE = {
  tl: '╔', tr: '╗', bl: '╚', br: '╝',
  h: '═', v: '║',
  lt: '╠', rt: '╣', tt: '╦', bt: '╩', cross: '╬',
};

type BoxStyle = 'single' | 'double';

function getBox(style: BoxStyle) {
  return style === 'double' ? BOX_DOUBLE : BOX_SINGLE;
}

/**
 * Draw the top border of a box.
 */
export function boxTop(width: number, style: BoxStyle = 'single', title?: string, titleColor: Color = 'bright-cyan'): string {
  const b = getBox(style);
  if (title) {
    const titleStr = ` ${title} `;
    const innerWidth = width - 2;
    const titleLen = titleStr.length;
    const leftPad = Math.floor((innerWidth - titleLen) / 2);
    const rightPad = innerWidth - titleLen - leftPad;
    return span(b.tl + b.h.repeat(leftPad), 'gray')
      + span(titleStr, titleColor, true)
      + span(b.h.repeat(rightPad) + b.tr, 'gray');
  }
  return span(b.tl + b.h.repeat(width - 2) + b.tr, 'gray');
}

/**
 * Draw the bottom border of a box.
 */
export function boxBottom(width: number, style: BoxStyle = 'single'): string {
  const b = getBox(style);
  return span(b.bl + b.h.repeat(width - 2) + b.br, 'gray');
}

/**
 * Draw a horizontal divider inside a box.
 */
export function boxDivider(width: number, style: BoxStyle = 'single'): string {
  const b = getBox(style);
  return span(b.lt + b.h.repeat(width - 2) + b.rt, 'gray');
}

/**
 * Wrap content inside box borders (single line).
 */
export function boxRow(content: string, width: number, style: BoxStyle = 'single'): string {
  const b = getBox(style);
  // Content is already HTML, so we need to calculate visible text length
  const visLen = visibleLength(content);
  const padding = Math.max(0, width - 2 - visLen);
  return span(b.v, 'gray') + content + ' '.repeat(padding) + span(b.v, 'gray');
}

/**
 * Get the visible character length of an HTML string (strip tags).
 */
function visibleLength(html: string): number {
  return html.replace(/<[^>]*>/g, '').length;
}

/**
 * Build a complete box with title and content lines.
 */
export function buildBox(
  width: number,
  title: string,
  contentLines: string[],
  style: BoxStyle = 'double',
  titleColor: Color = 'bright-cyan'
): string[] {
  const lines: string[] = [];
  lines.push(boxTop(width, style, title, titleColor));
  for (const content of contentLines) {
    lines.push(boxRow(content, width, style));
  }
  lines.push(boxBottom(width, style));
  return lines;
}

// ============================================================================
// ASCII ART BANNERS
// ============================================================================

/**
 * The main town title banner — full ANSI art style.
 */
export function townBanner(): string[] {
  return [
    span('', 'dark'),
    span('  ╔═══════════════════════════════════════════════════════════════╗', 'bright-cyan'),
    span('  ║', 'bright-cyan') + span('     ▄▄▄▄▄▄▄ ▄▄▄▄▄▄▄ ▄     ▄ ▄▄    ▄    ▄▄▄▄▄▄▄ ▄▄▄▄▄▄▄     ', 'bright-yellow', true) + span('║', 'bright-cyan'),
    span('  ║', 'bright-cyan') + span('       █    █   █   █ █   █ █  █  █ █  █   █   █   █       ', 'yellow') + span('║', 'bright-cyan'),
    span('  ║', 'bright-cyan') + span('       █    █   █   █ █ █ █ █   █▄█ █  █   █   █▄▄▄       ', 'yellow') + span('║', 'bright-cyan'),
    span('  ║', 'bright-cyan') + span('       █    █   █   █ █ █ █ █       █  █   █   █▄▄▄       ', 'bright-yellow', true) + span('║', 'bright-cyan'),
    span('  ║', 'bright-cyan') + span('       █    █   █   █ ▀█ █▀ █  ▄   █  █   █   █          ', 'yellow') + span('║', 'bright-cyan'),
    span('  ║', 'bright-cyan') + span('       █    █▄▄▄█   █▄▄▀ ▀▄▄█▄█ █▄▄█  █▄▄▄█   █          ', 'dark') + span('║', 'bright-cyan'),
    span('  ║', 'bright-cyan') + span('                     o f   L a r n                         ', 'bright-green', true) + span('║', 'bright-cyan'),
    span('  ╠═══════════════════════════════════════════════════════════════╣', 'bright-cyan'),
    span('  ║', 'bright-cyan') + span('   "The fires burn low in the tavern hearth tonight..."    ', 'gray') + span('║', 'bright-cyan'),
    span('  ╚═══════════════════════════════════════════════════════════════╝', 'bright-cyan'),
    span('', 'dark'),
  ];
}

/**
 * Small location header art for sub-screens.
 */
export function locationHeader(name: string, icon: string): string[] {
  const w = 50;
  return [
    span('  ┌' + '─'.repeat(w) + '┐', 'gray'),
    span('  │', 'gray') + span(pad(`  ${icon}  ${name}`, w, 'left'), 'bright-cyan', true) + span('│', 'gray'),
    span('  └' + '─'.repeat(w) + '┘', 'gray'),
  ];
}

/**
 * Status bar showing treasury, agents, town level.
 */
export function statusBar(treasury: number, agentCount: number, townLevel: number): string {
  return line(
    ['  ┤ ', 'gray'],
    ['Treasury: ', 'gray'],
    [treasury.toLocaleString() + ' gold', 'bright-yellow', true],
    [' │ ', 'gray'],
    ['Agents: ', 'gray'],
    [String(agentCount), 'bright-green', true],
    [' │ ', 'gray'],
    ['Town Lv: ', 'gray'],
    [String(townLevel), 'bright-cyan', true],
    [' ├', 'gray'],
  );
}

/**
 * Build a menu option line.
 */
export function menuOption(key: string, label: string, description: string, enabled = true): string {
  if (!enabled) {
    return line(
      ['    [', 'dark'],
      [key, 'dark'],
      ['] ', 'dark'],
      [pad(label, 20), 'dark'],
      [description, 'dark'],
    );
  }
  return line(
    ['    [', 'gray'],
    [key, 'bright-yellow', true],
    ['] ', 'gray'],
    [pad(label, 20), 'bright-white', true],
    [description, 'gray'],
  );
}

/**
 * Render a horizontal bar (HP bar, progress bar, etc.)
 */
export function progressBar(current: number, max: number, width: number, fillColor: Color = 'bright-green', emptyColor: Color = 'dark'): string {
  const filled = Math.round((current / max) * width);
  const empty = width - filled;
  return span('█'.repeat(filled), fillColor) + span('░'.repeat(empty), emptyColor);
}

/**
 * A prompt line at the bottom.
 */
export function prompt(text: string): string {
  return line(
    ['  ', 'dark'],
    ['► ', 'bright-green', true],
    [text, 'bright-white'],
  );
}
