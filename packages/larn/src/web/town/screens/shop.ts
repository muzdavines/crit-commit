/**
 * General Store Screen
 * Buy weapons, armor, potions, and scrolls.
 */

import { TownState, ObjectType } from '../../../engine/types.js';
import { getItemName } from '../../../engine/items-engine.js';
import {
  span, line, pad, boxTop, boxBottom, boxRow, boxDivider,
  locationHeader, menuOption, prompt,
} from '../ansi-builder.js';

export type ShopCategory = 'weapons' | 'armor' | 'potions' | 'scrolls' | 'rings' | 'misc';

export function categorize(type: ObjectType): ShopCategory {
  const weapons = [ObjectType.ODAGGER, ObjectType.OSPEAR, ObjectType.OBATTLEAXE,
    ObjectType.OLONGSWORD, ObjectType.O2SWORD, ObjectType.OSWORD,
    ObjectType.OSWORDofSLASHING, ObjectType.OHAMMER, ObjectType.OLANCE];
  const armor = [ObjectType.OLEATHER, ObjectType.OSTUDLEATHER, ObjectType.ORING,
    ObjectType.OCHAIN, ObjectType.OSPLINT, ObjectType.OPLATE,
    ObjectType.OPLATEARMOR, ObjectType.OSSPLATE, ObjectType.OSHIELD, ObjectType.OELVENCHAIN];
  const rings = [ObjectType.OPROTRING, ObjectType.OSTRRING, ObjectType.ODEXRING,
    ObjectType.OCLEVERRING, ObjectType.OENERGYRING, ObjectType.ODAMRING,
    ObjectType.OREGENRING, ObjectType.ORINGOFEXTRA];

  if (weapons.includes(type)) return 'weapons';
  if (armor.includes(type)) return 'armor';
  if (rings.includes(type)) return 'rings';
  if (type === ObjectType.OPOTION) return 'potions';
  if (type === ObjectType.OSCROLL) return 'scrolls';
  return 'misc';
}

export function renderShop(state: TownState, category: ShopCategory = 'weapons', agentIndex: number = 0): string[] {
  const lines: string[] = [];
  const W = 66;

  lines.push(...locationHeader('GENERAL STORE', '🏪'));
  lines.push('');

  // Show selected agent
  const selectedAgent = state.agents[agentIndex];
  if (selectedAgent) {
    lines.push(line(
      ['  Shopping for: ', 'gray'],
      [selectedAgent.name, 'bright-cyan', true],
      [` (${selectedAgent.class} Lv.${selectedAgent.level})`, 'cyan'],
      ['  ', 'dark'],
      ['< >', 'bright-yellow', true],
      [' cycle agents', 'dark'],
    ));
  }

  lines.push(line(
    ['  Treasury: ', 'gray'],
    [state.treasury.toLocaleString(), 'bright-yellow', true],
    [' gold', 'yellow'],
  ));
  lines.push('');

  // Category tabs
  const cats: { key: string; label: string; cat: ShopCategory }[] = [
    { key: 'W', label: 'Weapons', cat: 'weapons' },
    { key: 'A', label: 'Armor', cat: 'armor' },
    { key: 'P', label: 'Potions', cat: 'potions' },
    { key: 'S', label: 'Scrolls', cat: 'scrolls' },
    { key: 'R', label: 'Rings', cat: 'rings' },
    { key: 'M', label: 'Misc', cat: 'misc' },
  ];

  const tabLine = cats.map(c => {
    const active = c.cat === category;
    return line(
      ['[', 'gray'],
      [c.key, active ? 'bright-yellow' : 'dark', active],
      [']', 'gray'],
      [c.label, active ? 'bright-white' : 'dark', active],
    );
  }).join(span(' ', 'dark'));
  lines.push('  ' + tabLine);
  lines.push('');

  // Filter items for this category
  const items = state.shopInventory
    .map((item, idx) => ({ ...item, idx }))
    .filter(item => categorize(item.type) === category);

  if (items.length === 0) {
    lines.push(span('    (nothing in this category)', 'dark'));
  } else {
    lines.push(boxTop(W, 'single', ` ${category.charAt(0).toUpperCase() + category.slice(1)} `, 'bright-cyan'));

    // Header
    lines.push(boxRow(line(
      [pad('  #', 5), 'dark'],
      [pad('Item', 30), 'gray'],
      [pad('Price', 10), 'gray'],
      [pad('Stock', 8), 'gray'],
    ), W, 'single'));
    lines.push(boxDivider(W, 'single'));

    items.forEach((item, i) => {
      const name = getItemName(item.type as ObjectType, item.enchantment);
      const affordable = state.treasury >= item.price;
      const available = item.stock > 0;
      const canBuy = affordable && available;

      lines.push(boxRow(line(
        [pad(`  ${i + 1}`, 5), canBuy ? 'bright-yellow' : 'dark'],
        [pad(name, 30), canBuy ? 'bright-white' : 'dark', canBuy],
        [pad(`${item.price}g`, 10), affordable ? 'bright-yellow' : 'bright-red'],
        [pad(available ? `x${item.stock}` : 'SOLD', 8), available ? 'green' : 'red'],
      ), W, 'single'));
    });

    lines.push(boxBottom(W, 'single'));
  }

  lines.push('');
  lines.push(menuOption('1-9', 'Buy Item', 'Purchase for active agent'));
  lines.push(menuOption('B', 'Back', 'Return to town'));
  lines.push('');
  lines.push(prompt('Choose item or category...'));

  return lines;
}
