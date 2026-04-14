/**
 * Agent Journal Screen
 * Browse an agent's encounter history and the NPCs they've met.
 * Two tabs: "People" (NPCs met) and "Tales" (encounter log).
 */

import { AgentRecord, EncounterLogEntry } from '../../../engine/types.js';
import {
  span, line, pad, boxTop, boxBottom, boxRow, boxDivider,
  locationHeader, menuOption, prompt,
} from '../ansi-builder.js';

// ── NPC flavor descriptions ─────────────────────────────────────
// Short one-liners shown next to each NPC name in the People tab

const NPC_FLAVOR: Record<string, { icon: string; role: string; color: string }> = {
  'Old Margrave':          { icon: '🍺', role: 'Tavern keeper of the Rusty Flagon',    color: 'bright-yellow' },
  'Kira the Smith':        { icon: '🔨', role: "Blacksmith's daughter, aspiring weaponsmith", color: 'bright-red' },
  'Vex the Rival':         { icon: '⚔',  role: 'Rival adventurer, competitive spirit', color: 'bright-magenta' },
  'Pip and the Town Kids': { icon: '🧒', role: 'Local children who idolize adventurers', color: 'bright-green' },
  'Brother Aldwin':        { icon: '✝',  role: 'Town priest, keeper of old lore',      color: 'bright-cyan' },
  'Mayor Aldric':          { icon: '👑', role: 'Town mayor, always scheming something', color: 'bright-white' },
  'Sable the Merchant':    { icon: '💰', role: 'Traveling merchant with rare wares',    color: 'bright-yellow' },
  'Maren the Healer':      { icon: '💚', role: 'Gentle healer, runs the town clinic',   color: 'bright-green' },
  'Harken the Veteran':    { icon: '🛡',  role: 'Retired adventurer, full of wisdom',   color: 'gray' },
  'The Stray Dog':         { icon: '🐕', role: 'A scrappy mutt that roams the market',  color: 'bright-white' },
  'Ember the Dog':         { icon: '🐕', role: 'A loyal companion, once a stray',       color: 'bright-yellow' },
};

export type JournalTab = 'people' | 'tales';

/**
 * Render the Journal screen — People tab shows all NPCs met,
 * Tales tab shows the encounter log.
 */
export function renderJournal(
  agent: AgentRecord,
  tab: JournalTab,
  talePage: number,
): string[] {
  const lines: string[] = [];
  const W = 66;

  lines.push(...locationHeader(`${agent.name}'s Journal`, '📖'));
  lines.push('');

  // Tab bar
  const peopleTab = tab === 'people'
    ? span(' ▸ PEOPLE ', 'bright-white', true)
    : span('   People ', 'dark');
  const talesTab = tab === 'tales'
    ? span(' ▸ TALES ', 'bright-white', true)
    : span('   Tales ', 'dark');

  lines.push(line(
    ['  [', 'gray'],
    ['1', 'bright-yellow', true],
    [']', 'gray'],
  ) + peopleTab + line(
    ['  [', 'gray'],
    ['2', 'bright-yellow', true],
    [']', 'gray'],
  ) + talesTab);
  lines.push('');

  if (tab === 'people') {
    lines.push(...renderPeopleTab(agent, W));
  } else {
    lines.push(...renderTalesTab(agent, W, talePage));
  }

  lines.push('');
  if (tab === 'tales') {
    const maxPages = Math.max(1, Math.ceil(agent.encounterLog.length / 5));
    if (maxPages > 1) {
      lines.push(menuOption('<  >', 'Page', `Page ${talePage + 1} of ${maxPages}`));
    }
  }
  lines.push(menuOption('1', 'People', 'View NPCs you\'ve met'));
  lines.push(menuOption('2', 'Tales', 'View encounter history'));
  lines.push(menuOption('B', 'Back', 'Return to agent detail'));
  lines.push('');
  lines.push(prompt('Choose a tab...'));

  return lines;
}

// ── PEOPLE TAB ───────────────────────────────────────────────────

function renderPeopleTab(agent: AgentRecord, W: number): string[] {
  const lines: string[] = [];

  // Collect unique NPCs from encounter log
  const metNpcs = new Set<string>();
  for (const entry of agent.encounterLog) {
    for (const npc of entry.npcsIntroduced) {
      metNpcs.add(npc);
    }
  }

  lines.push(boxTop(W, 'single', ' People Met ', 'bright-cyan'));

  if (metNpcs.size === 0) {
    lines.push(boxRow(span('  No one yet. Send this agent on runs to meet the townsfolk!', 'dark'), W, 'single'));
    lines.push(boxBottom(W, 'single'));
    return lines;
  }

  // Count encounters with each NPC
  const npcCounts = new Map<string, number>();
  for (const entry of agent.encounterLog) {
    for (const npc of entry.npcsIntroduced) {
      npcCounts.set(npc, (npcCounts.get(npc) || 0) + 1);
    }
  }

  // Sort by most recent (reverse encounter log order)
  const sortedNpcs = Array.from(metNpcs);
  sortedNpcs.sort((a, b) => {
    // Find last encounter index for each
    const lastA = [...agent.encounterLog].reverse().findIndex(e => e.npcsIntroduced.includes(a));
    const lastB = [...agent.encounterLog].reverse().findIndex(e => e.npcsIntroduced.includes(b));
    return lastA - lastB;
  });

  for (const npcName of sortedNpcs) {
    const flavor = NPC_FLAVOR[npcName];
    const count = npcCounts.get(npcName) || 1;
    const icon = flavor?.icon || '👤';
    const color = (flavor?.color || 'white') as any;
    const role = flavor?.role || 'A mysterious figure';

    // NPC name line
    lines.push(boxRow(line(
      [`  ${icon} `, color],
      [npcName, color, true],
      ['  ', 'dark'],
      [count > 1 ? `(${count} encounters)` : '(1 encounter)', 'dark'],
    ), W, 'single'));

    // Role line
    lines.push(boxRow(line(
      ['     ', 'dark'],
      [role, 'gray'],
    ), W, 'single'));

    // Find last interaction summary
    const lastEntry = [...agent.encounterLog].reverse().find(e => e.npcsIntroduced.includes(npcName));
    if (lastEntry) {
      const date = new Date(lastEntry.timestamp).toLocaleDateString();
      lines.push(boxRow(line(
        ['     Last: ', 'dark'],
        [date, 'gray'],
        [' — ', 'dark'],
        [lastEntry.title, 'cyan'],
      ), W, 'single'));
    }

    lines.push(boxDivider(W, 'single'));
  }

  // Remove trailing divider and add bottom
  lines.pop();
  lines.push(boxBottom(W, 'single'));

  // Summary
  lines.push('');
  lines.push(line(
    ['  Acquaintances: ', 'gray'],
    [String(metNpcs.size), 'bright-cyan', true],
    ['  Total interactions: ', 'gray'],
    [String(agent.encounterLog.length), 'bright-yellow', true],
  ));

  return lines;
}

// ── TALES TAB ────────────────────────────────────────────────────

function renderTalesTab(agent: AgentRecord, W: number, page: number): string[] {
  const lines: string[] = [];
  const TALES_PER_PAGE = 5;
  const log = [...agent.encounterLog].reverse(); // newest first
  const totalPages = Math.max(1, Math.ceil(log.length / TALES_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);

  lines.push(boxTop(W, 'single', ' Encounter History ', 'bright-cyan'));

  if (log.length === 0) {
    lines.push(boxRow(span('  No tales yet. Complete dungeon runs to generate encounters!', 'dark'), W, 'single'));
    lines.push(boxBottom(W, 'single'));
    return lines;
  }

  const start = safePage * TALES_PER_PAGE;
  const pageEntries = log.slice(start, start + TALES_PER_PAGE);

  const APPROACH_ICONS: Record<string, string> = {
    brave: '⚔', cautious: '🛡', clever: '✨', charismatic: '💬',
  };
  const APPROACH_COLORS: Record<string, string> = {
    brave: 'bright-red', cautious: 'bright-green', clever: 'bright-cyan', charismatic: 'bright-yellow',
  };

  for (let i = 0; i < pageEntries.length; i++) {
    const entry = pageEntries[i];
    const date = new Date(entry.timestamp).toLocaleDateString();
    const icon = APPROACH_ICONS[entry.choiceApproach] || '?';
    const color = (APPROACH_COLORS[entry.choiceApproach] || 'white') as any;

    // Title + date
    lines.push(boxRow(line(
      [`  ${icon} `, color],
      [entry.title, 'bright-white', true],
      ['  ', 'dark'],
      [date, 'dark'],
    ), W, 'single'));

    // Summary (truncated)
    const summary = entry.summary.length > 58
      ? entry.summary.slice(0, 55) + '...'
      : entry.summary;
    lines.push(boxRow(line(
      ['    ', 'dark'],
      [summary, 'gray'],
    ), W, 'single'));

    // NPCs and modifiers
    const extras: string[] = [];
    if (entry.npcsIntroduced.length > 0) {
      extras.push(`Met: ${entry.npcsIntroduced.join(', ')}`);
    }
    if (entry.runModifier) {
      const modIcon = entry.runModifier.type === 'blessing' ? '✨' : '💀';
      extras.push(`${modIcon} ${entry.runModifier.name}`);
    }
    if (extras.length > 0) {
      lines.push(boxRow(line(
        ['    ', 'dark'],
        [extras.join('  •  '), color],
      ), W, 'single'));
    }

    if (i < pageEntries.length - 1) {
      lines.push(boxDivider(W, 'single'));
    }
  }

  lines.push(boxBottom(W, 'single'));

  // Page indicator
  if (totalPages > 1) {
    lines.push('');
    lines.push(line(
      ['  Page ', 'gray'],
      [String(safePage + 1), 'bright-yellow', true],
      [' of ', 'gray'],
      [String(totalPages), 'bright-yellow', true],
    ));
  }

  return lines;
}
