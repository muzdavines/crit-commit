/**
 * Town Hub — the main menu screen.
 * BBS door game style with ASCII art banner.
 */

import { TownState, AgentStatus } from '../../../engine/types.js';
import {
  townBanner, statusBar, menuOption, span, line, pad, prompt,
} from '../ansi-builder.js';

export function renderTownHub(state: TownState): string[] {
  const lines: string[] = [];

  // ASCII Art Banner
  lines.push(...townBanner());

  // Status bar
  const idleAgents = state.agents.filter(a => a.status === AgentStatus.IDLE).length;
  const dungeonAgents = state.agents.filter(a => a.status === AgentStatus.IN_DUNGEON).length;
  lines.push(statusBar(state.treasury, state.agents.length, state.townLevel));
  lines.push('');

  // Agent status summary
  const talesWaiting = state.agents.filter(a => !!a.pendingEncounter).length;
  lines.push(line(
    ['    Agents: ', 'gray'],
    [String(idleAgents), 'bright-green', true],
    [' idle', 'green'],
    ['  ', 'dark'],
    [String(dungeonAgents), 'bright-yellow', true],
    [' in dungeon', 'yellow'],
  ));
  if (talesWaiting > 0) {
    lines.push(line(
      ['    📖 ', 'bright-yellow'],
      [String(talesWaiting), 'bright-yellow', true],
      [` agent${talesWaiting > 1 ? 's have' : ' has'} a tale to tell!`, 'bright-yellow'],
    ));
  }
  lines.push('');

  // Main menu
  lines.push(span('    ─── What would you like to do? ───', 'gray'));
  lines.push('');
  lines.push(menuOption('1', 'Manage Agents', 'View, equip, and deploy your agents'));
  lines.push(menuOption('2', 'General Store', 'Buy weapons, armor, and supplies'));
  lines.push(menuOption('3', 'Tavern', 'Quest board, rumors, and ale'));
  lines.push(menuOption('4', 'Hall of Records', 'Leaderboards, history, and deaths'));
  lines.push(menuOption('5', 'Village Upgrades', 'Invest in your settlement'));
  lines.push('');
  lines.push(menuOption('D', 'Enter Dungeon', 'Send an agent into the Caverns', idleAgents > 0));
  lines.push(menuOption('R', 'Reset Town', 'Start fresh (deletes all progress)'));
  lines.push('');
  lines.push(prompt('Choose an option...'));

  return lines;
}
