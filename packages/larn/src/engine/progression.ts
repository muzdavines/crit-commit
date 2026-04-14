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
 * XP accumulates for run scoring, but does NOT grant permanent levels.
 * Levels are reserved for the Claude Code meta-game.
 * Instead, XP thresholds grant temporary "surge" bonuses during the run:
 * - HP surge: +5 to +10 maxHP (temporary, resets after run)
 * - Mana surge: +2 to +5 maxMana
 * These incentivize killing monsters without permanently leveling the agent.
 *
 * Returns array of event strings describing what happened
 */
export function awardXP(player: PlayerState, xp: number, rng: { rnd(max: number): number }): string[] {
  const events: string[] = [];

  if (xp <= 0) return events;

  const oldXP = player.experience;

  // Award experience
  player.experience += xp;
  events.push(`You gain ${xp} experience`);

  // Check for XP surge thresholds — mirrors old level-up cadence
  // First surge at 10 XP, then 20, 40, 80... (same as original level thresholds)
  const oldSurges = countSurgesForXP(oldXP);
  const newSurges = countSurgesForXP(player.experience);

  for (let i = oldSurges; i < newSurges; i++) {
    applyXPSurge(player, rng);
    events.push(`[LEVEL] Power surge! Temporary HP and mana boost`);
  }

  return events;
}

/**
 * Count how many surge thresholds a given XP total has crossed.
 * Uses the same thresholds as the old level system: 10, 20, 40, 80, 160...
 */
function countSurgesForXP(xp: number): number {
  let count = 0;
  for (let i = 1; i < LEVEL_THRESHOLDS.length; i++) {  // Start at 1 to skip the 0 threshold
    if (xp >= LEVEL_THRESHOLDS[i]) {
      count++;
    } else {
      break;
    }
  }
  // Beyond threshold table: keep doubling
  if (count >= LEVEL_THRESHOLDS.length - 1) {
    let threshold = LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1] * 2;
    while (xp >= threshold) {
      count++;
      threshold *= 2;
    }
  }
  return count;
}

/**
 * Apply a temporary power surge from accumulated XP.
 * These bonuses are temporary — they reset when the run ends.
 * ~5% maxHP gain per surge, +1-2 mana.
 */
function applyXPSurge(player: PlayerState, rng: { rnd(max: number): number }): void {
  // HP surge: ~5% of current maxHP, minimum 1
  const hpGain = Math.max(1, Math.floor(player.hpMax * 0.05)) + rng.rnd(2);
  player.hpMax += hpGain;
  player.hp = Math.min(player.hpMax, player.hp + hpGain);

  // Mana surge: +1-2
  const spGain = 1 + rng.rnd(2);
  player.spellsMax += spGain;
  player.spells = Math.min(player.spellsMax, player.spells + spGain);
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
