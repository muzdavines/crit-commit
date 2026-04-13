/**
 * Tavern Screen
 * Quest board, rumors, flavor text. BBS door style.
 */

import { TownState, TavernQuest, AgentStatus } from '../../../engine/types.js';
import {
  span, line, pad, boxTop, boxBottom, boxRow, boxDivider,
  locationHeader, menuOption, prompt,
} from '../ansi-builder.js';

const QUEST_ICONS: Record<string, string> = {
  kill: '⚔',
  collect: '◆',
  explore: '🗺',
  boss: '💀',
};

const RUMORS: string[] = [
  '"They say the volcano levels hold treasures beyond imagining..."',
  '"A dragon sleeps on floor 10. Bring fire resistance or perish."',
  '"The leprechauns will steal your gold if you\'re not careful!"',
  '"Old Grimshaw once reached floor 8. Nobody believed him."',
  '"The sunsword glows brighter the deeper you go..."',
  '"Beware the Vorpal Blade — it cuts both ways in the wrong hands."',
  '"The Device of Antitheft? That\'s just a legend... isn\'t it?"',
  '"I heard the Eye of Larn is on the final floor. Good luck."',
  '"The nymphs on floor 3 will steal your armor clean off."',
  '"Potions of giant strength? Worth every gold piece, friend."',
];

export function renderTavern(state: TownState): string[] {
  const lines: string[] = [];
  const W = 66;

  lines.push(...locationHeader('THE RUSTY FLAGON TAVERN', '🍺'));
  lines.push('');

  // Flavor text / rumors
  const rumor = RUMORS[Math.floor(Date.now() / 60000) % RUMORS.length];
  lines.push(line(
    ['  The barkeep leans in and whispers:', 'gray'],
  ));
  lines.push(line(
    ['  ', 'dark'],
    [rumor, 'bright-cyan'],
  ));
  lines.push('');

  // Quest board
  lines.push(boxTop(W, 'double', ' QUEST BOARD ', 'bright-yellow'));

  const activeQuests = state.quests.filter(q => !q.completed);
  const completedQuests = state.quests.filter(q => q.completed);

  if (activeQuests.length === 0) {
    lines.push(boxRow(span('  No quests available. Check back later!', 'dark'), W, 'double'));
  } else {
    // Header
    lines.push(boxRow(line(
      [pad('  #', 5), 'dark'],
      [pad('Quest', 30), 'gray'],
      [pad('Floor', 7), 'gray'],
      [pad('Reward', 8), 'gray'],
      [pad('Status', 12), 'gray'],
    ), W, 'double'));
    lines.push(boxDivider(W, 'double'));

    activeQuests.forEach((quest, i) => {
      const icon = QUEST_ICONS[quest.type] || '?';
      const assigned = quest.assignedAgent
        ? state.agents.find(a => a.id === quest.assignedAgent)?.name || '???'
        : '';
      const statusText = quest.assignedAgent ? `→ ${assigned}` : 'OPEN';
      const statusColor = quest.assignedAgent ? 'bright-yellow' : 'bright-green';

      lines.push(boxRow(line(
        [pad(`  ${i + 1}`, 5), 'bright-yellow'],
        [pad(`${icon} ${quest.title}`, 30), 'bright-white', true],
        [pad(`Fl.${quest.requiredFloor}`, 7), 'cyan'],
        [pad(`${quest.reward}g`, 8), 'bright-yellow'],
        [pad(statusText, 12), statusColor as any],
      ), W, 'double'));

      lines.push(boxRow(line(
        ['     ', 'dark'],
        [quest.description, 'gray'],
      ), W, 'double'));
    });
  }

  // Completed quests summary
  if (completedQuests.length > 0) {
    lines.push(boxDivider(W, 'double'));
    lines.push(boxRow(line(
      ['  Completed: ', 'gray'],
      [String(completedQuests.length), 'bright-green', true],
      [` quest${completedQuests.length !== 1 ? 's' : ''}`, 'green'],
    ), W, 'double'));
  }

  lines.push(boxBottom(W, 'double'));
  lines.push('');

  const hasIdleAgent = state.agents.some(a => a.status === AgentStatus.IDLE);
  const hasOpenQuest = activeQuests.some(q => !q.assignedAgent);

  lines.push(menuOption('1-9', 'Assign Quest', 'Send an agent on a quest', hasIdleAgent && hasOpenQuest));
  lines.push(menuOption('B', 'Back', 'Return to town'));
  lines.push('');
  lines.push(prompt('Choose a quest to assign...'));

  return lines;
}
