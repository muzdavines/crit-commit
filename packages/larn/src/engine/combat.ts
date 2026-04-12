/**
 * Combat system for Caverns of Larn
 * Ported from monster.c: hitmonster, hitplayer, spattack formulas
 */

import { RNG } from './rng.js';
import { PlayerState, MonsterInstance, MonsterDef, SpecialAttack, ObjectType } from './types.js';

/**
 * Result of a combat action
 */
export interface CombatResult {
  hit: boolean;
  damage: number;
  events: string[];
}

/**
 * Result of a special attack
 */
export interface SpecialAttackResult {
  handled: boolean; // true if special attack was processed
  events: string[];
}

/**
 * Player attacks a monster
 *
 * Hit chance: rnd(20) < (monster.ac + player.level + player.dex + player.wclass/4 - 12)
 * Plus 5% guaranteed hit: rnd(71) < 5
 * Damage: rnd(fullhit) + 1 where fullhit = (wclass/2) + strength - 12 + moreDam
 *
 * Special cases:
 * - Rust monster: dulls weapon enchantment
 * - Dragon + orb: multiply damage
 */
export function hitMonster(
  player: PlayerState,
  monster: MonsterInstance,
  rng: RNG
): CombatResult {
  const events: string[] = [];

  // Calculate hit chance
  const hitThreshold =
    monster.def.armorClass +
    player.level +
    player.dexterity +
    Math.floor(player.weaponClass / 4) -
    12;

  const roll20 = rng.rnd(20);
  const roll71 = rng.rnd(71);

  // Hit if rnd(20) < hitThreshold OR 5% guaranteed hit
  const hit = roll20 < hitThreshold || roll71 < 5;

  let damage = 0;

  if (hit) {
    events.push(`You hit the ${monster.def.name}`);

    // Calculate fullhit damage
    // fullhit = (wclass/2) + strength - 12 + moredam
    const wclassHalf = Math.floor(player.weaponClass / 2);
    const fullhit = Math.max(1, wclassHalf + player.strength - 12);
    damage = rng.rnd(fullhit) + 1;

    // Handle rust monster dulling weapon
    if (
      (monster.def.type === 16 || // RUSTMONSTER
        monster.def.type === 41 || // DISENCHANTRESS
        monster.def.type === 27) && // CUBE
      player.weapon &&
      player.weapon.enchantment > -10
    ) {
      player.weapon.enchantment--;
      events.push(`Your weapon is dulled by the ${monster.def.name}`);
    }

    // Dragon slaying orb multiplier
    // If player has slaying orbs and monster is a dragon, multiply damage
    const isDragon = [25, 48, 49, 53, 54, 56].includes(monster.def.type); // WHITEDRAGON, BRONZEDRAGON, GREENDRAGON, SILVERDRAGON, PLATINUMDRAGON, REDDRAGON
    if (isDragon) {
      // In original, cdesc[SLAYING] would be checked. For now, we don't track items
      // but we could add orb count logic here later.
    }
  } else {
    events.push(`You missed the ${monster.def.name}`);
  }

  return { hit, damage, events };
}

/**
 * Monster attacks the player
 *
 * Hit chance: (monster.damage + 8) > player.ac OR rnd(player.ac) == 1
 * Damage: monster.damage + rnd(max(1, monster.damage)) + monster.level
 * AC reduces damage: actualDamage = max(0, damage - player.ac)
 * Invisibility: 60% miss chance (in original: rnd(33) < 20)
 */
export function hitPlayer(
  monster: MonsterInstance,
  player: PlayerState,
  rng: RNG
): CombatResult {
  const events: string[] = [];

  // Invisibility check: 60% miss chance
  if (player.invisibility > 0) {
    if (rng.rnd(33) < 20) {
      events.push(`The ${monster.def.name} misses wildly (you were invisible)`);
      return { hit: false, damage: 0, events };
    }
  }

  // Hit chance: (damage + 8) > AC OR rnd(AC) == 1
  const damageThreshold = monster.def.damage + 8;
  const acRoll = rng.rnd(Math.max(1, player.armorClass));
  const hit = damageThreshold > player.armorClass || acRoll === 1;

  let damage = 0;

  if (hit) {
    events.push(`The ${monster.def.name} hit you`);

    // Calculate damage
    // In original: dam = monster.damage + rnd(max(1, monster.damage)) + monster.level
    // But BAT special case: dam = 1
    if (monster.def.type === 1) {
      // BAT
      damage = 1;
    } else {
      const damageBonus = rng.rnd(Math.max(1, monster.def.damage));
      damage = monster.def.damage + damageBonus + monster.def.level;
    }

    // AC reduces damage
    damage = Math.max(0, damage - player.armorClass);
  } else {
    events.push(`The ${monster.def.name} missed`);
  }

  return { hit, damage, events };
}

/**
 * Resolve a monster's special attack
 *
 * From spattack codes 1-16 in the original:
 * 1: Rust armor/weapon
 * 2: Fire breath (1d15+8)
 * 3: Poison breath (1d20+25)
 * 4: Drain strength
 * 5: Cold breath (1d15+18)
 * 6: Drain level
 * 7: Gusher attack (1d15+25)
 * 8: Steal gold (leprechaun)
 * 9: Disenchant random item
 * 10: Barbed tail (1d25)
 * 11: Confuse
 * 12: Random special attack (recursive)
 * 13: Psionics (1d15+30)
 * 14: Steal item (nymph)
 * 15: Bite (1d10+5)
 * 16: Poison bite (1d15+10)
 */
export function resolveSpecialAttack(
  attackType: SpecialAttack,
  monster: MonsterInstance,
  player: PlayerState,
  rng: RNG
): SpecialAttackResult {
  const events: string[] = [];

  switch (attackType) {
    case SpecialAttack.NONE:
      return { handled: false, events };

    case SpecialAttack.STUN: // Type 2: Fire breath
      {
        const damage = rng.rnd(15) + 8 - player.armorClass;
        if (player.fireResistance > 0) {
          events.push(`The ${monster.def.name}'s flame doesn't phase you!`);
        } else {
          events.push(`The ${monster.def.name} breathes fire at you for ${damage} damage`);
          // Damage is applied by caller
        }
        return { handled: true, events };
      }

    case SpecialAttack.STEAL: // Type 8: Steal gold (leprechaun)
      {
        if (player.gold > 0) {
          const stolen = Math.min(
            player.gold,
            rng.rnd(Math.max(1, Math.floor(player.gold / 2)))
          );
          player.gold -= stolen;
          events.push(`The ${monster.def.name} steals ${stolen} gold from you`);
        } else {
          events.push(`The ${monster.def.name} couldn't find any gold to steal`);
        }
        return { handled: true, events };
      }

    case SpecialAttack.DRAIN: // Type 6: Drain level
      {
        if (player.level > 1) {
          player.level--;
          player.hp = Math.max(1, Math.floor(player.hp * 0.9)); // Rough HP reduction
          events.push(
            `The ${monster.def.name} drains you of life energy! You feel weaker.`
          );
        }
        return { handled: true, events };
      }

    case SpecialAttack.SWALLOW: // Type 7: Gusher attack
      {
        const damage = rng.rnd(15) + 25 - player.armorClass;
        events.push(`The ${monster.def.name} got you with a gusher for ${damage} damage`);
        return { handled: true, events };
      }

    case SpecialAttack.CHARM: // Type 8 (overlaps with STEAL in enum)
      {
        events.push(`The ${monster.def.name} tries to charm you`);
        return { handled: true, events };
      }

    case SpecialAttack.PETRIFY: // Type 9: Disenchant
      {
        // Random inventory item loses 3 enchantment
        const slot = rng.rnd0(26);
        if (player.inventory[slot] && player.inventory[slot]!.enchantment > 0) {
          player.inventory[slot]!.enchantment = Math.max(
            0,
            player.inventory[slot]!.enchantment - 3
          );
          events.push(`The ${monster.def.name} disenchants one of your items`);
        } else {
          events.push(`The ${monster.def.name} nearly misses`);
        }
        return { handled: true, events };
      }

    case SpecialAttack.CONFUSE: // Type 11: Confuse
      {
        player.confuse += 10 + rng.rnd(10);
        events.push(`The ${monster.def.name} has confused you`);
        return { handled: true, events };
      }

    case SpecialAttack.BLIND: // Type 10: Barbed tail
      {
        const damage = rng.rnd(25) - player.armorClass;
        events.push(`The ${monster.def.name} hits you with barbed tail for ${Math.max(0, damage)} damage`);
        return { handled: true, events };
      }

    case SpecialAttack.HALLUCINATE: // Type 12: Confused - could call another special attack
      {
        events.push(`The ${monster.def.name} causes strange visions`);
        return { handled: true, events };
      }

    case SpecialAttack.COLDBREATH: // Type 14: Steal item (nymph)
      {
        // Find a random non-empty inventory slot
        const validSlots = Array.from({ length: 26 }, (_, i) => i).filter(
          i => player.inventory[i] !== null
        );
        if (validSlots.length > 0) {
          const slot = validSlots[rng.rnd0(validSlots.length)];
          events.push(
            `The ${monster.def.name} steals ${player.inventory[slot]?.type} from you`
          );
          player.inventory[slot] = null;
        } else {
          events.push(`The ${monster.def.name} couldn't find anything to steal`);
        }
        return { handled: true, events };
      }

    case SpecialAttack.FIREBREATH: // Type 15: Bite
      {
        const damage = rng.rnd(10) + 5 - player.armorClass;
        events.push(`The ${monster.def.name} bit you for ${Math.max(0, damage)} damage`);
        return { handled: true, events };
      }

    case SpecialAttack.POISONGAS: // Type 16: Poison bite
      {
        const damage = rng.rnd(15) + 10 - player.armorClass;
        events.push(`The ${monster.def.name} poisoned you for ${Math.max(0, damage)} damage`);
        return { handled: true, events };
      }

    default:
      return { handled: false, events };
  }
}
