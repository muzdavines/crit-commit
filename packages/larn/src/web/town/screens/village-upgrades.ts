/**
 * Village Upgrades Screen
 * Invest dungeon resources into upgrading your settlement.
 */

import { TownState, UpgradeId } from '../../../engine/types.js';
import {
  span, line, pad, boxTop, boxBottom, boxRow, boxDivider,
  locationHeader, menuOption, prompt, progressBar, RAW,
} from '../ansi-builder.js';

export function renderVillageUpgrades(state: TownState): string[] {
  const lines: string[] = [];
  const W = 66;

  lines.push(...locationHeader('VILLAGE UPGRADES', '🏗'));
  lines.push('');
  lines.push(line(
    ['  Treasury: ', 'gray'],
    [state.treasury.toLocaleString(), 'bright-yellow', true],
    [' gold', 'yellow'],
    ['     Town Level: ', 'gray'],
    [String(state.townLevel), 'bright-cyan', true],
  ));
  lines.push('');

  lines.push(boxTop(W, 'double', ' Buildings & Improvements ', 'bright-green'));

  state.upgrades.forEach((upgrade, i) => {
    const cost = upgrade.baseCost * (upgrade.currentLevel + 1);
    const maxed = upgrade.currentLevel >= upgrade.maxLevel;
    const affordable = state.treasury >= cost;

    // Upgrade name and level
    lines.push(boxRow(line(
      [pad(`  ${i + 1}`, 5), maxed ? 'dark' : 'bright-yellow'],
      [pad(upgrade.name, 22), maxed ? 'gray' : 'bright-white', !maxed],
      ['Lv ', 'gray'],
      [String(upgrade.currentLevel), 'bright-green', true],
      ['/', 'gray'],
      [String(upgrade.maxLevel), 'gray'],
      ['  ', 'dark'],
      [progressBar(upgrade.currentLevel, upgrade.maxLevel, 10, 'bright-green', 'dark'), RAW],
      ['  ', 'dark'],
      [maxed ? 'MAXED' : `${cost}g`, maxed ? 'bright-green' : (affordable ? 'bright-yellow' : 'bright-red')],
    ), W, 'double'));

    // Description
    lines.push(boxRow(line(
      ['     ', 'dark'],
      [upgrade.description, 'gray'],
    ), W, 'double'));

    // Benefit
    lines.push(boxRow(line(
      ['     ', 'dark'],
      ['→ ', 'green'],
      [upgrade.benefit, 'bright-green'],
    ), W, 'double'));

    if (i < state.upgrades.length - 1) {
      lines.push(boxDivider(W, 'double'));
    }
  });

  lines.push(boxBottom(W, 'double'));
  lines.push('');

  lines.push(menuOption('1-8', 'Purchase Upgrade', 'Spend gold to level up a building'));
  lines.push(menuOption('B', 'Back', 'Return to town'));
  lines.push('');
  lines.push(prompt('Select an upgrade...'));

  return lines;
}
