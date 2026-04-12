/**
 * HUD (Head-Up Display) renderer
 * Renders player stats and status effects below the dungeon view
 */

import { GameState } from '../engine/types.js';

/**
 * Render the HUD showing player stats
 * Returns 4 lines of status information
 */
export function renderHUD(state: GameState): string[] {
  const p = state.player;
  const lines: string[] = [];

  // Line 1: HP, Mana, Level, Floor, XP, Gold
  lines.push(
    `HP: ${p.hp}/${p.hpMax}  Mana: ${p.spells}/${p.spellsMax}  Level: ${p.level}  Floor: ${p.currentLevel}  XP: ${p.experience}  Gold: ${p.gold}`
  );

  // Line 2: Weapon, Armor, AC, WCLASS
  const weaponName = p.weapon ? getItemName(p.weapon.type) : 'unarmed';
  const armorName = p.armor ? getItemName(p.armor.type) : 'none';
  lines.push(
    `Weapon: ${weaponName}  Armor: ${armorName}  AC: ${p.armorClass}  WCLASS: ${p.weaponClass}`
  );

  // Line 3: Ability scores
  lines.push(
    `STR:${p.strength} INT:${p.intelligence} WIS:${p.wisdom} CON:${p.constitution} DEX:${p.dexterity} CHA:${p.charisma}`
  );

  // Line 4: Active status effects with durations
  const effects: string[] = [];
  if (p.protectionTime > 0) effects.push(`[Protection ${p.protectionTime}t]`);
  if (p.dexCount > 0) effects.push(`[Dexterity ${p.dexCount}t]`);
  if (p.strCount > 0) effects.push(`[Strength ${p.strCount}t]`);
  if (p.blindCount > 0) effects.push(`[Blind ${p.blindCount}t]`);
  if (p.confuse > 0) effects.push(`[Confused ${p.confuse}t]`);
  if (p.invisibility > 0) effects.push(`[Invisible ${p.invisibility}t]`);
  if (p.hasteself > 0) effects.push(`[Haste ${p.hasteself}t]`);
  if (p.globe > 0) effects.push(`[Invulnerable ${p.globe}t]`);
  if (p.halfDam > 0) effects.push(`[Half Damage ${p.halfDam}t]`);
  if (p.seeinvisible > 0) effects.push(`[See Invisible ${p.seeinvisible}t]`);

  if (effects.length > 0) {
    lines.push(effects.join('    '));
  } else {
    lines.push('');
  }

  return lines;
}

/**
 * Get a friendly name for an item type
 */
function getItemName(itemType: number): string {
  const typeNames: { [key: number]: string } = {
    23: 'Plate Mail',
    24: 'Chain Mail',
    25: 'Leather Armor',
    26: 'Sword of Slashing',
    27: "Bessman's Hammer",
    28: 'Sunsword',
    29: 'Two-Handed Sword',
    30: 'Spear',
    31: 'Dagger',
    32: 'Ring of Extra Regen',
    33: 'Ring of Regen',
    34: 'Ring of Protection',
    35: 'Energy Ring',
    36: 'Ring of Dexterity',
    37: 'Ring of Strength',
    38: 'Ring of Cleverness',
    39: 'Ring of Damage',
    40: 'Belt of Striking',
    57: 'Battle Axe',
    58: 'Longsword',
    59: 'Longsword +3',
    61: 'Studded Leather',
    62: 'Splint Mail',
    63: 'Plate Armor',
    64: 'Stainless Plate',
    65: 'Lance of Death',
    68: 'Shield',
    90: 'Vorpal Blade',
    91: 'Slayer',
    92: 'Elven Chain',
  };

  return typeNames[itemType] || 'unknown';
}
