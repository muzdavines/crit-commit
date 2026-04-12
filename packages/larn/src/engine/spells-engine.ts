/**
 * Spell casting system
 * Ported from spells.c: spell effects, damage calculations, duration management
 */

import { RNG } from './rng.js';
import { PlayerState, SpellId } from './types.js';
import { applyStatusEffect } from './status.js';

/**
 * Result of casting a spell
 */
export interface SpellResult {
  success: boolean;
  damage?: number; // for damage spells
  buffApplied?: string; // for buff spells
  healAmount?: number; // for healing spells
  events: string[];
}

/**
 * Cast a spell with the given spell ID and level
 *
 * Spell failure check: rnd(23) == 7 || rnd(18) > intelligence
 *
 * Spells require mana and have individual effects:
 * - Damage spells: calculate damage
 * - Buff spells: apply status effects with duration
 * - Utility spells: special effects
 * - Healing spells: restore HP
 *
 * Returns SpellResult with success status, damage/effects, and event log
 */
export function castSpell(
  spellId: number,
  player: PlayerState,
  level: number,
  rng: RNG
): SpellResult {
  const events: string[] = [];

  // Spell failure check
  const failRoll1 = rng.rnd(23);
  const failRoll2 = rng.rnd(18);
  if (failRoll1 === 7 || failRoll2 > player.intelligence) {
    events.push('Your spell fizzled!');
    return { success: false, events };
  }

  // Cast the spell based on ID
  switch (spellId) {
    // Tier 1 spells
    case SpellId.PROTECTION: // 0
      {
        applyStatusEffect(player, 'protection', 300);
        events.push('You cast protection - a protective field surrounds you');
        return { success: true, buffApplied: 'protection', events };
      }

    case SpellId.MAGICMISSILE: // 1
      {
        // damage = 1d6 + level/2
        const damage = rng.rnd(6) + Math.floor(level / 2);
        events.push(`You cast magic missile for ${damage} damage`);
        return { success: true, damage, events };
      }

    case SpellId.DEXTERITY: // 2
      {
        applyStatusEffect(player, 'dexterity', 300);
        events.push('You cast dexterity - you feel more agile');
        return { success: true, buffApplied: 'dexterity', events };
      }

    case SpellId.SLEEP: // 3
      {
        events.push('You cast sleep - nearby monsters look drowsy');
        return { success: true, events };
      }

    case SpellId.CHARMMONSTER: // 4
      {
        events.push('You cast charm monster');
        return { success: true, events };
      }

    case SpellId.SONICSPEAR: // 5
      {
        // damage = 2d6 + level
        const damage = rng.rnd(6) + rng.rnd(6) + level;
        events.push(`You emit a sonic spear for ${damage} damage`);
        return { success: true, damage, events };
      }

    // Tier 2 spells
    case SpellId.WEB: // 6
      {
        events.push('You cast web - sticky strands entangle your enemy');
        return { success: true, events };
      }

    case SpellId.STRENGTH: // 7
      {
        applyStatusEffect(player, 'strength', 200);
        events.push('You cast strength - you feel much stronger');
        return { success: true, buffApplied: 'strength', events };
      }

    case SpellId.ENLIGHTENMENT: // 8
      {
        events.push('You cast enlightenment - you become aware');
        return { success: true, events };
      }

    case SpellId.HEALING: // 9
      {
        // healing = 20 + 2*level (cap at hpMax)
        const healAmount = 20 + 2 * level;
        player.hp = Math.min(player.hpMax, player.hp + healAmount);
        events.push(`You cast healing and restore ${healAmount} HP`);
        return { success: true, healAmount, events };
      }

    case SpellId.CUREBLINDNESS: // 10
      {
        player.blindCount = 0;
        events.push('You cast cure blindness - your vision clears');
        return { success: true, events };
      }

    case SpellId.CREATEMONSTER: // 11
      {
        events.push('You cast create monster - a new monster appears');
        return { success: true, events };
      }

    case SpellId.PHANTASMALFORCES: // 12
      {
        // damage = 3d6 + level
        const damage = rng.rnd(6) + rng.rnd(6) + rng.rnd(6) + level;
        events.push(`You cast phantasmal forces for ${damage} damage`);
        return { success: true, damage, events };
      }

    case SpellId.INVISIBILITY: // 13
      {
        applyStatusEffect(player, 'invisibility', 350);
        events.push('You cast invisibility - you fade from sight');
        return { success: true, buffApplied: 'invisibility', events };
      }

    // Tier 3 spells
    case SpellId.FIREBALL: // 14
      {
        // damage = rnd(25 + level) + 25 + level
        const damage = rng.rnd(25 + level) + 25 + level;
        events.push(`You cast fireball for ${damage} damage`);
        return { success: true, damage, events };
      }

    case SpellId.COLD: // 15
      {
        // damage = 4d8 + level*2
        const damage =
          rng.rnd(8) + rng.rnd(8) + rng.rnd(8) + rng.rnd(8) + level * 2;
        events.push(`You cast cold for ${damage} damage`);
        return { success: true, damage, events };
      }

    case SpellId.POLYMORPH: // 16
      {
        events.push('You cast polymorph - a monster transforms');
        return { success: true, events };
      }

    case SpellId.CANCELLATION: // 17
      {
        applyStatusEffect(player, 'cancellation', 200);
        events.push('You cast cancellation - the air crackles with energy');
        return { success: true, buffApplied: 'cancellation', events };
      }

    case SpellId.HASTESELF: // 18
      {
        applyStatusEffect(player, 'haste', 300);
        events.push('You cast haste self - you move faster');
        return { success: true, buffApplied: 'haste', events };
      }

    case SpellId.CLOUDKILL: // 19
      {
        // damage = 5d8 + level*3
        const damage =
          rng.rnd(8) +
          rng.rnd(8) +
          rng.rnd(8) +
          rng.rnd(8) +
          rng.rnd(8) +
          level * 3;
        events.push(`You cast cloud kill for ${damage} damage`);
        return { success: true, damage, events };
      }

    case SpellId.VAPORIZEROCK: // 20
      {
        events.push('You cast vaporize rock - stone becomes air');
        return { success: true, events };
      }

    // Tier 4 spells
    case SpellId.DEHYDRATION: // 21
      {
        // damage = 4d10 + level*2
        const damage =
          rng.rnd(10) + rng.rnd(10) + rng.rnd(10) + rng.rnd(10) + level * 2;
        events.push(`You cast dehydration for ${damage} damage`);
        return { success: true, damage, events };
      }

    case SpellId.LIGHTNING: // 22
      {
        // damage = 5d10 + level*3
        const damage =
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          level * 3;
        events.push(`You cast lightning for ${damage} damage`);
        return { success: true, damage, events };
      }

    case SpellId.DRAINLIFE: // 23
      {
        // damage = 4d10 + level*2
        const damage =
          rng.rnd(10) + rng.rnd(10) + rng.rnd(10) + rng.rnd(10) + level * 2;
        // Also drains from player
        player.hp = Math.max(1, Math.floor(player.hp * 0.9));
        events.push(`You cast drain life for ${damage} damage (at a cost)`);
        return { success: true, damage, events };
      }

    case SpellId.INVULNERABILITY: // 24
      {
        applyStatusEffect(player, 'invulnerability', 250);
        events.push('You cast invulnerability - you glow with protection');
        return { success: true, buffApplied: 'invulnerability', events };
      }

    case SpellId.FLOOD: // 25
      {
        // damage = 5d10 + level*3
        const damage =
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          level * 3;
        events.push(`You cast flood for ${damage} damage`);
        return { success: true, damage, events };
      }

    case SpellId.FINGEROFHDEATH: // 26
      {
        // damage = 6d12 + level*4
        const damage =
          rng.rnd(12) +
          rng.rnd(12) +
          rng.rnd(12) +
          rng.rnd(12) +
          rng.rnd(12) +
          rng.rnd(12) +
          level * 4;
        events.push(`You cast finger of death for ${damage} damage`);
        return { success: true, damage, events };
      }

    // Tier 5 spells
    case SpellId.SCAREMONSTER: // 27
      {
        applyStatusEffect(player, 'fear', 200);
        events.push('You cast scare monster - monsters flee in terror');
        return { success: true, buffApplied: 'fear', events };
      }

    case SpellId.HOLDMONSTER: // 28
      {
        applyStatusEffect(player, 'hold', 200);
        events.push('You cast hold monster - a monster freezes in place');
        return { success: true, buffApplied: 'hold', events };
      }

    case SpellId.TIMESTOP: // 29
      {
        applyStatusEffect(player, 'time_stop', 100);
        events.push('You cast time stop - time itself stops');
        return { success: true, buffApplied: 'time_stop', events };
      }

    case SpellId.TELEPORTAWAY: // 30
      {
        events.push('You cast teleport away - a monster vanishes');
        return { success: true, events };
      }

    case SpellId.MAGICFIRE: // 31
      {
        // damage = 6d10 + level*4
        const damage =
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          rng.rnd(10) +
          level * 4;
        events.push(`You cast magic fire for ${damage} damage`);
        return { success: true, damage, events };
      }

    // Tier 6 spells
    case SpellId.SPHEREOFANNIHILATION: // 32
      {
        events.push('You cast sphere of annihilation - anything in its path dies');
        return { success: true, events };
      }

    case SpellId.GENOCIDE: // 33
      {
        events.push('You cast genocide - a monster type is eliminated');
        return { success: true, events };
      }

    case SpellId.SUMMONDEMON: // 34
      {
        events.push('You cast summon demon - a demon materializes');
        return { success: true, events };
      }

    case SpellId.WALKTHROUGHWALLS: // 35
      {
        events.push('You cast walk through walls');
        return { success: true, events };
      }

    case SpellId.ALTERREALITY: // 36
      {
        events.push('You cast alter reality - the world shifts around you');
        return { success: true, events };
      }

    case SpellId.PERMANENCE: // 37
      {
        events.push('You cast permanence - your spell effects become permanent');
        return { success: true, events };
      }

    default:
      return { success: false, events: ['Unknown spell'] };
  }
}

/**
 * Reduce player spell points (mana) after casting
 *
 * In the original game, this is a simple subtraction
 */
export function consumeSpellPoints(player: PlayerState, cost: number): void {
  player.spells = Math.max(0, player.spells - cost);
}

/**
 * Check if player has enough spell points to cast a spell
 */
export function canCastSpell(player: PlayerState, cost: number): boolean {
  return player.spells >= cost;
}
