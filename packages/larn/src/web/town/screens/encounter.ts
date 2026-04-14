/**
 * Story Encounter Screen
 * Displays narrative encounters and choice selection for agents.
 * BBS door style, matching the rest of the town UI.
 */

import { TownState, StoryEncounter, EncounterChoice } from '../../../engine/types.js';
import {
  span, line, pad, boxTop, boxBottom, boxRow, boxDivider,
  locationHeader, menuOption, prompt,
} from '../ansi-builder.js';

const APPROACH_ICONS: Record<string, string> = {
  brave: '⚔',
  cautious: '🛡',
  clever: '✨',
  charismatic: '💬',
};

const APPROACH_COLORS: Record<string, string> = {
  brave: 'bright-red',
  cautious: 'bright-green',
  clever: 'bright-cyan',
  charismatic: 'bright-yellow',
};

/**
 * Render the encounter story and choices.
 */
export function renderEncounter(
  state: TownState,
  agentIndex: number,
): string[] {
  const lines: string[] = [];
  const agent = state.agents[agentIndex];
  if (!agent) return [span('  Agent not found.', 'red')];

  const encounter = agent.pendingEncounter;
  if (!encounter) {
    return [
      ...locationHeader(`${agent.name}'s Journal`, '📖'),
      '',
      span('  No tales to tell right now. Send this agent on a run!', 'dark'),
      '',
      menuOption('B', 'Back', 'Return to agent detail'),
      '',
      prompt('...'),
    ];
  }

  const W = 66;

  lines.push(...locationHeader(`${encounter.title}`, '📖'));
  lines.push('');

  // Agent context
  lines.push(line(
    ['  ', 'dark'],
    [agent.name, 'bright-cyan', true],
    [` the ${agent.class}`, 'cyan'],
    [' — Level ', 'gray'],
    [String(agent.level), 'bright-green', true],
  ));
  lines.push('');

  // Story text — word wrap at ~60 chars
  lines.push(boxTop(W, 'double', ' A Tale From the Caves ', 'bright-yellow'));
  const storyWords = encounter.storyText.split(' ');
  let currentLine = '  ';
  for (const word of storyWords) {
    if (currentLine.length + word.length + 1 > W - 4) {
      lines.push(boxRow(span(currentLine, 'white'), W, 'double'));
      currentLine = '  ' + word;
    } else {
      currentLine += (currentLine === '  ' ? '' : ' ') + word;
    }
  }
  if (currentLine.trim()) {
    lines.push(boxRow(span(currentLine, 'white'), W, 'double'));
  }
  lines.push(boxBottom(W, 'double'));
  lines.push('');

  // Choices
  lines.push(span('  What does ' + agent.name + ' do?', 'bright-white'));
  lines.push('');

  encounter.choices.forEach((choice, i) => {
    const icon = APPROACH_ICONS[choice.approach] || '?';
    const color = APPROACH_COLORS[choice.approach] || 'white';
    const checkText = choice.skillCheck
      ? ` [${choice.skillCheck.stat.toUpperCase()} check]`
      : '';

    lines.push(line(
      [`  ${i + 1}) `, 'bright-yellow', true],
      [icon + ' ', color as any],
      [choice.label, 'bright-white', true],
      [checkText, 'dark'],
    ));
    lines.push(line(
      ['     ', 'dark'],
      [`(${choice.approach})`, color as any],
    ));
  });

  lines.push('');
  lines.push(menuOption('1-3', 'Choose', 'Select your path'));
  lines.push(menuOption('B', 'Back', 'Decide later'));
  lines.push('');
  lines.push(prompt('Choose your path...'));

  return lines;
}

/**
 * Render the outcome after a choice is made.
 */
export function renderEncounterOutcome(
  agent: { name: string; class: string },
  outcomeText: string,
  rewards: string[],
): string[] {
  const lines: string[] = [];
  const W = 66;

  lines.push(...locationHeader('Outcome', '📜'));
  lines.push('');

  // Outcome text — word wrap
  lines.push(boxTop(W, 'double', ` ${agent.name}'s Fate `, 'bright-yellow'));
  const words = outcomeText.split(' ');
  let currentLine = '  ';
  for (const word of words) {
    if (currentLine.length + word.length + 1 > W - 4) {
      lines.push(boxRow(span(currentLine, 'bright-white'), W, 'double'));
      currentLine = '  ' + word;
    } else {
      currentLine += (currentLine === '  ' ? '' : ' ') + word;
    }
  }
  if (currentLine.trim()) {
    lines.push(boxRow(span(currentLine, 'bright-white'), W, 'double'));
  }

  if (rewards.length > 0) {
    lines.push(boxDivider(W, 'double'));
    lines.push(boxRow(span('  ── Rewards ──', 'bright-green'), W, 'double'));
    for (const reward of rewards) {
      lines.push(boxRow(line(
        ['  • ', 'bright-green'],
        [reward, 'bright-yellow'],
      ), W, 'double'));
    }
  }

  lines.push(boxBottom(W, 'double'));
  lines.push('');
  lines.push(menuOption('ENTER', 'Continue', 'Return to town'));
  lines.push('');
  lines.push(prompt('Press any key...'));

  return lines;
}
