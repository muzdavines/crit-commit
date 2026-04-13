/**
 * Hall of Records Screen
 * Leaderboards, run history, death log, achievements.
 */

import { TownState } from '../../../engine/types.js';
import {
  span, line, pad, boxTop, boxBottom, boxRow, boxDivider,
  locationHeader, menuOption, prompt, progressBar,
} from '../ansi-builder.js';

type RecordsTab = 'leaderboards' | 'history' | 'deaths';

export function renderHallOfRecords(state: TownState, tab: RecordsTab = 'leaderboards'): string[] {
  const lines: string[] = [];
  const W = 66;

  lines.push(...locationHeader('HALL OF RECORDS', '📜'));
  lines.push('');

  // Tabs
  const tabs: { key: string; label: string; t: RecordsTab }[] = [
    { key: '1', label: 'Leaderboards', t: 'leaderboards' },
    { key: '2', label: 'Run History', t: 'history' },
    { key: '3', label: 'Death Log', t: 'deaths' },
  ];

  const tabLine = tabs.map(t => {
    const active = t.t === tab;
    return line(
      ['[', 'gray'],
      [t.key, active ? 'bright-yellow' : 'dark', active],
      [']', 'gray'],
      [t.label, active ? 'bright-white' : 'dark', active],
    );
  }).join(span('  ', 'dark'));
  lines.push('  ' + tabLine);
  lines.push('');

  // Global stats
  lines.push(boxTop(W, 'single', ' All-Time Stats ', 'bright-cyan'));
  lines.push(boxRow(line(
    ['  Total Runs: ', 'gray'],
    [String(state.hallOfRecords.totalRuns), 'white', true],
    ['    Total Kills: ', 'gray'],
    [String(state.hallOfRecords.totalKills), 'red', true],
    ['    Total Gold: ', 'gray'],
    [state.hallOfRecords.totalGold.toLocaleString(), 'bright-yellow', true],
  ), W, 'single'));
  lines.push(boxBottom(W, 'single'));
  lines.push('');

  switch (tab) {
    case 'leaderboards':
      lines.push(...renderLeaderboards(state, W));
      break;
    case 'history':
      lines.push(...renderRunHistory(state, W));
      break;
    case 'deaths':
      lines.push(...renderDeathLog(state, W));
      break;
  }

  lines.push('');
  lines.push(menuOption('B', 'Back', 'Return to town'));
  lines.push('');
  lines.push(prompt('Select a tab...'));

  return lines;
}

function renderLeaderboards(state: TownState, W: number): string[] {
  const lines: string[] = [];

  // Sort agents by different criteria
  const byGold = [...state.agents].sort((a, b) => b.totalGoldEarned - a.totalGoldEarned);
  const byKills = [...state.agents].sort((a, b) => b.monstersKilled - a.monstersKilled);
  const byDepth = [...state.agents].sort((a, b) => b.deepestFloor - a.deepestFloor);

  // Gold leaderboard
  lines.push(boxTop(W, 'single', ' Most Gold Earned ', 'bright-yellow'));
  byGold.forEach((agent, i) => {
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '  ';
    lines.push(boxRow(line(
      [`  ${medal} `, 'white'],
      [pad(agent.name, 16), 'bright-white', i === 0],
      [agent.totalGoldEarned.toLocaleString() + ' gold', 'bright-yellow'],
    ), W, 'single'));
  });
  lines.push(boxBottom(W, 'single'));
  lines.push('');

  // Kills leaderboard
  lines.push(boxTop(W, 'single', ' Most Monsters Killed ', 'bright-red'));
  byKills.forEach((agent, i) => {
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '  ';
    lines.push(boxRow(line(
      [`  ${medal} `, 'white'],
      [pad(agent.name, 16), 'bright-white', i === 0],
      [agent.monstersKilled + ' kills', 'red'],
    ), W, 'single'));
  });
  lines.push(boxBottom(W, 'single'));
  lines.push('');

  // Depth leaderboard
  lines.push(boxTop(W, 'single', ' Deepest Descent ', 'bright-cyan'));
  byDepth.forEach((agent, i) => {
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '  ';
    lines.push(boxRow(line(
      [`  ${medal} `, 'white'],
      [pad(agent.name, 16), 'bright-white', i === 0],
      ['Floor ' + agent.deepestFloor, 'cyan'],
    ), W, 'single'));
  });
  lines.push(boxBottom(W, 'single'));

  return lines;
}

function renderRunHistory(state: TownState, W: number): string[] {
  const lines: string[] = [];

  // Collect all runs across all agents, sorted by time
  const allRuns = state.agents.flatMap(agent =>
    agent.runHistory.map(run => ({ ...run, agentName: agent.name }))
  ).sort((a, b) => b.timestamp - a.timestamp).slice(0, 15);

  if (allRuns.length === 0) {
    lines.push(span('  No runs recorded yet. Send an agent into the dungeon!', 'dark'));
    return lines;
  }

  lines.push(boxTop(W, 'single', ' Recent Runs ', 'bright-cyan'));
  lines.push(boxRow(line(
    [pad('  Agent', 14), 'gray'],
    [pad('Floor', 7), 'gray'],
    [pad('Turns', 7), 'gray'],
    [pad('Kills', 7), 'gray'],
    [pad('Gold', 8), 'gray'],
    [pad('Result', 16), 'gray'],
  ), W, 'single'));
  lines.push(boxDivider(W, 'single'));

  for (const run of allRuns) {
    const victory = run.causeOfDeath === 'victory';
    lines.push(boxRow(line(
      [pad(`  ${run.agentName}`, 14), 'bright-white'],
      [pad(String(run.floorsReached), 7), 'cyan'],
      [pad(String(run.turnsElapsed), 7), 'white'],
      [pad(String(run.monstersKilled), 7), 'red'],
      [pad(run.goldCollected + 'g', 8), 'bright-yellow'],
      [pad(victory ? 'VICTORY!' : run.causeOfDeath, 16), victory ? 'bright-green' : 'bright-red'],
    ), W, 'single'));
  }

  lines.push(boxBottom(W, 'single'));

  return lines;
}

function renderDeathLog(state: TownState, W: number): string[] {
  const lines: string[] = [];

  const deaths = state.hallOfRecords.deathLog.slice(-15).reverse();

  if (deaths.length === 0) {
    lines.push(span('  No deaths yet. Your agents are immortal... so far.', 'dark'));
    return lines;
  }

  lines.push(boxTop(W, 'single', ' ✝ In Memoriam ✝ ', 'bright-red'));

  for (const death of deaths) {
    const date = new Date(death.timestamp).toLocaleDateString();
    lines.push(boxRow(line(
      [`  ${date}  `, 'dark'],
      [pad(death.agentName, 14), 'bright-white'],
      ['died on Floor ', 'gray'],
      [String(death.floor), 'cyan'],
      [': ', 'gray'],
      [death.cause, 'bright-red'],
    ), W, 'single'));
  }

  lines.push(boxBottom(W, 'single'));

  return lines;
}
