/**
 * Experience and leveling system
 * Ported from data.c: skill[] array with XP thresholds and level progression
 */

import { PlayerState, ObjectType } from './types.js';
import { ARMOR } from '../data/items.js';

/**
 * XP required for each level
 * From original Larn data.c skill[] array
 * Level 1: 0, Level 2: 10, Level 3: 20, ..., doubling roughly
 */
const LEVEL_THRESHOLDS = [
  0, // Level 1
  10, // Level 2
  20, // Level 3
  40, // Level 4
  80, // Level 5
  160, // Level 6
  320, // Level 7
  640, // Level 8
  1280, // Level 9
  2560, // Level 10
  5120, // Level 11
  10240, // Level 12
  20480, // Level 13
  40960, // Level 14
  81920, // Level 15
  163840, // Level 16
  327680, // Level 17
  655360, // Level 18
  1310720, // Level 19
  2621440, // Level 20
  // Beyond level 20: each level requires double the previous
];

/**
 * Award XP to the player
 *
 * Checks for level-up and applies stat increases:
 * - HP increases: +10 to +15 based on constitution
 * - Spell points increase: +2 to +8 based on intelligence
 * - Possible stat increases on major milestones
 *
 * Returns array of event strings describing what happened
 */
export function awardXP(player: PlayerState, xp: number, rng: { rnd(max: number): number }): string[] {
  const events: string[] = [];

  if (xp <= 0) return events;

  const oldLevel = player.level;
  const oldXP = player.experience;

  // Award experience
  player.experience += xp;
  events.push(`You gain ${xp} experience`);

  // Check for level-ups
  while (true) {
    const nextLevelXP = getXPForLevel(player.level + 1);
    if (player.experience >= nextLevelXP) {
      player.level++;
      levelUp(player, rng);
      events.push(`[LEVEL] Level up! Now level ${player.level}`);
    } else {
      break;
    }
  }

  return events;
}

/**
 * Process a level-up for the player
 *
 * Increases:
 * - HP: 10 + rnd(constitution/2)
 * - Spell points: 2 + rnd(intelligence/2)
 * - Possible stat increases
 */
function levelUp(player: PlayerState, rng: { rnd(max: number): number }): void {
  // Increase HP
  const hpGain = 10 + rng.rnd(Math.floor(player.constitution / 2));
  player.hpMax += hpGain;
  player.hp = Math.min(player.hpMax, player.hp + hpGain);

  // Increase spell points
  const spGain = 2 + rng.rnd(Math.floor(player.intelligence / 2));
  player.spellsMax += spGain;
  player.spells = Math.min(player.spellsMax, player.spells + spGain);

  // On certain levels, increase a random stat (small chance)
  if (player.level % 5 === 0 && rng.rnd(100) < 30) {
    const statIndex = rng.rnd(6);
    switch (statIndex) {
      case 1:
        player.strength = Math.min(18, player.strength + 1);
        break;
      case 2:
        player.intelligence = Math.min(18, player.intelligence + 1);
        break;
      case 3:
        player.wisdom = Math.min(18, player.wisdom + 1);
        break;
      case 4:
        player.constitution = Math.min(18, player.constitution + 1);
        break;
      case 5:
        player.dexterity = Math.min(18, player.dexterity + 1);
        break;
      case 6:
        player.charisma = Math.min(18, player.charisma + 1);
        break;
    }
  }
}

/**
 * Get XP required to reach a given level
 *
 * For levels beyond 20, each level requires double the previous level's XP
 */
export function getXPForLevel(level: number): number {
  if (level < 1) return 0;
  if (level <= 20) {
    return LEVEL_THRESHOLDS[level - 1];
  }

  // For levels 21+, double the XP each time
  let xp = LEVEL_THRESHOLDS[19]; // XP for level 20
  for (let i = 21; i <= level; i++) {
    xp *= 2;
  }
  return xp;
}

/**
 * Get current XP progress toward next level
 *
 * Returns { current, required, percent }
 */
export function getXPProgress(player: PlayerState): { current: number; required: number; percent: number } {
  const currentLevelXP = getXPForLevel(player.level);
  const nextLevelXP = getXPForLevel(player.level + 1);

  const current = player.experience - currentLevelXP;
  const required = nextLevelXP - currentLevelXP;
  const percent = Math.floor((current / required) * 100);

  return { current, required, percent };
}

/**
 * Recalculate derived combat stats from base stats and equipment
 *
 * Armor class: affected by armor, rings, shield, protection spell
 * Weapon class: affected by weapon, rings, strength
 */
export function recalcStats(player: PlayerState): void {
  // Armor class: 0 = unarmored, higher = more protection
  // Combat uses: damage = max(0, rawDamage - AC), so AC directly absorbs damage
  let ac = 0;

  // Add armor bonus (base AC from armor type + enchantment)
  if (player.armor) {
    ac += getBaseArmorAC(player.armor.type) + player.armor.enchantment;
  }

  // Add shield bonus if equipped
  if (player.shield) {
    ac += 2 + (player.shield.enchantment || 0);
  }

  // Apply protection spell
  if (player.protectionTime > 0) {
    ac += 2;
  }

  // Dexterity bonus: every 2 points of DEX above 14 gives +1 AC
  if (player.dexterity > 14) {
    ac += Math.floor((player.dexterity - 14) / 2);
  }

  player.armorClass = ac;

  // Weapon class: based on weapon and strength
  let wc = 0;

  if (player.weapon) {
    wc = getBaseWeaponWC(player.weapon.type) + player.weapon.enchantment;
  }

  // Add strength bonus
  wc += Math.floor(player.strength / 2) - 5;

  player.weaponClass = Math.max(0, wc);
}

/**
 * Get the base AC value for an armor type from the data tables.
 */
function getBaseArmorAC(armorType: ObjectType): number {
  const def = ARMOR.find(a => a.objectId === armorType);
  return def ? def.armorBonus : 0;
}

/**
 * Get the base weapon class for a weapon type from the data tables.
 */
function getBaseWeaponWC(weaponType: ObjectType): number {
  const WEAPON_WC: Record<number, number> = {
    [ObjectType.ODAGGER]: 3,
    [ObjectType.OSPEAR]: 5,
    [ObjectType.OBATTLEAXE]: 8,
    [ObjectType.OLONGSWORD]: 11,
    [ObjectType.O2SWORD]: 14,
    [ObjectType.OSWORD]: 18,       // sunsword
    [ObjectType.OHSWORD]: 10,      // great sword
    [ObjectType.OSWORDofSLASHING]: 15,
    [ObjectType.OHAMMER]: 20,      // Bessman's flailing hammer
    [ObjectType.OLANCE]: 25,       // lance of death
    [ObjectType.OVORPAL]: 22,
    [ObjectType.OSLAYER]: 30,
  };
  return WEAPON_WC[weaponType] || 0;
}

/**
 * Get the name of an experience milestone (for flavor text)
 */
export function getMilestoneText(level: number): string {
  if (level <= 5) return 'Novice';
  if (level <= 10) return 'Initiate';
  if (level <= 15) return 'Adept';
  if (level <= 20) return 'Master';
  if (level <= 30) return 'Legendary';
  return 'Godlike';
}
