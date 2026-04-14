/**
 * Agent Management Screen
 * View, equip, and deploy agents. BBS door style.
 */

import { TownState, AgentRecord, AgentStatus, ObjectType } from '../../../engine/types.js';
import { getItemName } from '../../../engine/items-engine.js';
import {
  span, line, pad, boxTop, boxBottom, boxRow, boxDivider,
  locationHeader, menuOption, prompt, progressBar,
} from '../ansi-builder.js';

const STATUS_COLORS: Record<AgentStatus, string> = {
  [AgentStatus.IDLE]: 'bright-green',
  [AgentStatus.IN_DUNGEON]: 'bright-yellow',
  [AgentStatus.RECOVERING]: 'bright-red',
  [AgentStatus.DEAD]: 'red',
};

const STATUS_LABELS: Record<AgentStatus, string> = {
  [AgentStatus.IDLE]: '■ IDLE',
  [AgentStatus.IN_DUNGEON]: '▶ IN DUNGEON',
  [AgentStatus.RECOVERING]: '✚ RECOVERING',
  [AgentStatus.DEAD]: '✝ DEAD',
};

export function renderAgentList(state: TownState): string[] {
  const lines: string[] = [];
  const W = 66;

  lines.push(...locationHeader('AGENT BARRACKS', '⚔'));
  lines.push('');
  lines.push(boxTop(W, 'single', ' Your Agents ', 'bright-cyan'));

  // Header row
  lines.push(boxRow(
    line(
      [pad('  #', 4), 'dark'],
      [pad('Name', 14), 'gray'],
      [pad('Class', 10), 'gray'],
      [pad('Lv', 4), 'gray'],
      [pad('Runs', 6), 'gray'],
      [pad('Kills', 7), 'gray'],
      [pad('Gold', 8), 'gray'],
      [pad('Status', 13), 'gray'],
    ), W, 'single',
  ));
  lines.push(boxDivider(W, 'single'));

  state.agents.forEach((agent, i) => {
    const statusColor = STATUS_COLORS[agent.status] as any;
    const statusLabel = STATUS_LABELS[agent.status];

    const hasTale = !!agent.pendingEncounter;
    lines.push(boxRow(
      line(
        [pad(`  ${i + 1}`, 4), 'bright-yellow'],
        [pad(agent.name, 14), 'bright-white', true],
        [pad(agent.class, 10), 'cyan'],
        [pad(String(agent.level), 4), 'bright-green'],
        [pad(String(agent.runsCompleted), 6), 'white'],
        [pad(String(agent.monstersKilled), 7), 'red'],
        [pad(agent.totalGoldEarned.toLocaleString(), 8), 'bright-yellow'],
        [pad(hasTale ? '📖 ' + statusLabel : statusLabel, 13), hasTale ? 'bright-yellow' : statusColor],
      ), W, 'single',
    ));
  });

  lines.push(boxBottom(W, 'single'));
  lines.push('');

  lines.push(menuOption('1-9', 'View Agent', 'See details and equipment'));
  lines.push(menuOption('B', 'Back', 'Return to town'));
  lines.push('');
  lines.push(prompt('Select an agent...'));

  return lines;
}

export function renderAgentDetail(state: TownState, agentIndex: number): string[] {
  const lines: string[] = [];
  const agent = state.agents[agentIndex];
  if (!agent) return [span('  Agent not found.', 'red')];

  const W = 66;
  const statusColor = STATUS_COLORS[agent.status] as any;

  lines.push(...locationHeader(`${agent.name} — ${agent.class}`, '⚔'));
  lines.push('');

  // Stats box
  lines.push(boxTop(W, 'double', ` ${agent.name} `, 'bright-yellow'));

  lines.push(boxRow(line(
    ['  Status: ', 'gray'],
    [STATUS_LABELS[agent.status], statusColor, true],
    ['     Level: ', 'gray'],
    [String(agent.level), 'bright-green', true],
    ['     XP: ', 'gray'],
    [String(agent.experience), 'cyan'],
  ), W, 'double'));

  lines.push(boxRow(line(
    ['  Runs: ', 'gray'],
    [String(agent.runsCompleted), 'white'],
    ['   Kills: ', 'gray'],
    [String(agent.monstersKilled), 'red'],
    ['   Gold Earned: ', 'gray'],
    [agent.totalGoldEarned.toLocaleString(), 'bright-yellow', true],
  ), W, 'double'));

  lines.push(boxRow(line(
    ['  Deepest Floor: ', 'gray'],
    [String(agent.deepestFloor), 'bright-cyan', true],
  ), W, 'double'));

  lines.push(boxDivider(W, 'double'));

  // Equipment
  lines.push(boxRow(span('  ── Equipment ──', 'bright-cyan'), W, 'double'));
  const weaponName = agent.equipment.weapon
    ? getItemName(agent.equipment.weapon.type, agent.equipment.weapon.enchantment)
    + (agent.equipment.weapon.enchantment ? ` +${agent.equipment.weapon.enchantment}` : '')
    : '(none)';
  const armorName = agent.equipment.armor
    ? getItemName(agent.equipment.armor.type, agent.equipment.armor.enchantment)
    + (agent.equipment.armor.enchantment ? ` +${agent.equipment.armor.enchantment}` : '')
    : '(none)';
  const shieldName = agent.equipment.shield
    ? getItemName(agent.equipment.shield.type, agent.equipment.shield.enchantment)
    : '(none)';
  const ringName = agent.equipment.ring
    ? getItemName(agent.equipment.ring.type, agent.equipment.ring.enchantment)
    + (agent.equipment.ring.enchantment ? ` +${agent.equipment.ring.enchantment}` : '')
    : '(none)';

  lines.push(boxRow(line(
    ['  Weapon: ', 'gray'],
    [weaponName, agent.equipment.weapon ? 'bright-white' : 'dark', !!agent.equipment.weapon],
  ), W, 'double'));
  lines.push(boxRow(line(
    ['  Armor:  ', 'gray'],
    [armorName, agent.equipment.armor ? 'bright-white' : 'dark', !!agent.equipment.armor],
  ), W, 'double'));
  lines.push(boxRow(line(
    ['  Shield: ', 'gray'],
    [shieldName, agent.equipment.shield ? 'bright-white' : 'dark', !!agent.equipment.shield],
  ), W, 'double'));
  lines.push(boxRow(line(
    ['  Ring:   ', 'gray'],
    [ringName, agent.equipment.ring ? 'bright-magenta' : 'dark', !!agent.equipment.ring],
  ), W, 'double'));

  // Inventory
  lines.push(boxDivider(W, 'double'));
  lines.push(boxRow(span('  ── Inventory ──', 'bright-cyan'), W, 'double'));

  const items = agent.inventory.filter(Boolean);
  if (items.length === 0) {
    lines.push(boxRow(span('  (empty)', 'dark'), W, 'double'));
  } else {
    items.forEach((item, idx) => {
      if (!item) return;
      const name = getItemName(item.type, item.enchantment);
      const showBonus = item.enchantment && item.type !== ObjectType.OPOTION && item.type !== ObjectType.OSCROLL;
      lines.push(boxRow(line(
        [`  ${String.fromCharCode(97 + idx)}) `, 'gray'],
        [name, 'white'],
        [showBonus ? ` +${item.enchantment}` : '', 'bright-green'],
      ), W, 'double'));
    });
  }

  // Recent runs
  if (agent.runHistory.length > 0) {
    lines.push(boxDivider(W, 'double'));
    lines.push(boxRow(span('  ── Recent Runs ──', 'bright-cyan'), W, 'double'));
    const recent = agent.runHistory.slice(-3).reverse();
    for (const run of recent) {
      const date = new Date(run.timestamp).toLocaleDateString();
      lines.push(boxRow(line(
        [`  ${date}  `, 'dark'],
        [`Floor ${run.floorsReached}`, 'cyan'],
        ['  ', 'dark'],
        [`${run.monstersKilled} kills`, 'red'],
        ['  ', 'dark'],
        [`${run.goldCollected}g`, 'bright-yellow'],
        ['  ', 'dark'],
        [run.causeOfDeath === 'victory' ? 'VICTORY' : run.causeOfDeath, run.causeOfDeath === 'victory' ? 'bright-green' : 'bright-red'],
      ), W, 'double'));
    }
  }

  lines.push(boxBottom(W, 'double'));
  lines.push('');

  // Pending encounter notification
  if (agent.pendingEncounter) {
    lines.push(line(
      ['  📖 ', 'bright-yellow'],
      [agent.name, 'bright-cyan', true],
      [' has a tale to tell!', 'bright-yellow'],
    ));
    lines.push('');
  }

  const hasInventoryItems = items.length > 0;
  if (hasInventoryItems) {
    lines.push(menuOption('a-z', 'Equip Item', 'Equip an inventory item (press its letter)'));
  }
  lines.push(menuOption('T', 'Tale', 'Hear this agent\'s story', !!agent.pendingEncounter));
  lines.push(menuOption('J', 'Journal', 'Browse encounters & people met'));
  lines.push(menuOption('E', 'Shop', 'Open shop for this agent'));
  lines.push(menuOption('S', 'Send to Dungeon', 'Deploy on a run', agent.status === AgentStatus.IDLE));
  lines.push(menuOption('B', 'Back', 'Return to agent list'));
  lines.push('');
  lines.push(prompt('Choose an action...'));

  return lines;
}
