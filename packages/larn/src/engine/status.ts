/**
 * Status effects and buffs/debuffs system
 * Ported from regen.c: effect ticking, stat modifications, duration management
 */

import { PlayerState } from './types.js';

/**
 * Process status effect ticks on the player
 *
 * Called once per turn. Decrements all active effect timers and applies their effects:
 * - Regeneration: restore HP based on counter
 * - Energy regen: restore spell points
 * - Itching: random chance to drop armor
 * - Clumsiness: random chance to drop weapon
 * - Invisibility: track duration
 * - Confusion: affects movement
 * - Blindness: affects visibility
 * - Half damage: reduces damage taken
 * - Protection: AC bonus
 * - Buffs (strength, dexterity): stat bonuses
 *
 * Returns array of event strings describing what happened
 */
export function tickStatusEffects(player: PlayerState, rng: { rnd(max: number): number; rnd0(max: number): number }): string[] {
  const events: string[] = [];

  // Decrement all timers by 1
  if (player.protectionTime > 0) {
    player.protectionTime--;
    if (player.protectionTime === 0) {
      events.push('Your protection spell has worn off');
    }
  }

  if (player.dexCount > 0) {
    player.dexCount--;
    if (player.dexCount === 0) {
      events.push('Your dexterity enhancement fades');
    }
  }

  if (player.strCount > 0) {
    player.strCount--;
    if (player.strCount === 0) {
      events.push('Your strength enhancement fades');
    }
  }

  if (player.blindCount > 0) {
    player.blindCount--;
    if (player.blindCount === 0) {
      events.push('Your blindness clears');
    }
  }

  if (player.confuse > 0) {
    player.confuse--;
    if (player.confuse === 0) {
      events.push('You are no longer confused');
    }
  }

  if (player.invisibility > 0) {
    player.invisibility--;
    if (player.invisibility === 0) {
      events.push('You are no longer invisible');
    }
  }

  if (player.hasteself > 0) {
    player.hasteself--;
    if (player.hasteself === 0) {
      events.push('Your haste spell wears off');
    }
  }

  if (player.scaremonst > 0) {
    player.scaremonst--;
    if (player.scaremonst === 0) {
      events.push('Your scare spell wears off');
    }
  }

  if (player.holdmonst > 0) {
    player.holdmonst--;
    if (player.holdmonst === 0) {
      events.push('Your hold spell wears off');
    }
  }

  if (player.fireResistance > 0) {
    player.fireResistance--;
    if (player.fireResistance === 0) {
      events.push('Your fire resistance fades');
    }
  }

  if (player.cancellation > 0) {
    player.cancellation--;
    if (player.cancellation === 0) {
      events.push('Your cancellation field dissipates');
    }
  }

  if (player.giantStr > 0) {
    player.giantStr--;
    if (player.giantStr === 0) {
      events.push('Your giant strength fades');
    }
  }

  if (player.heroism > 0) {
    player.heroism--;
    if (player.heroism === 0) {
      events.push('Your heroism fades');
    }
  }

  if (player.globe > 0) {
    player.globe--;
    if (player.globe === 0) {
      events.push('Your invulnerability fades');
    }
  }

  if (player.halfDam > 0) {
    player.halfDam--;
    if (player.halfDam === 0) {
      events.push('Your half damage protection fades');
    }
  }

  if (player.itching > 0) {
    player.itching--;
    if (player.itching === 0) {
      events.push('Your itching stops');
    } else {
      // Random chance to drop armor while itching
      if (player.armor && rng.rnd(100) < 10) {
        events.push('You drop your armor due to itching');
        // Armor is dropped but not removed from equipped (that's for caller to handle)
      }
    }
  }

  if (player.clumsiness > 0) {
    player.clumsiness--;
    if (player.clumsiness === 0) {
      events.push('Your clumsiness fades');
    } else {
      // Random chance to drop weapon while clumsy
      if (player.weapon && rng.rnd(100) < 10) {
        events.push('You clumsily drop your weapon');
        // Weapon is dropped but not removed from equipped (that's for caller to handle)
      }
    }
  }

  if (player.timeStop > 0) {
    player.timeStop--;
    if (player.timeStop === 0) {
      events.push('Time flow returns to normal');
    }
  }

  if (player.seeinvisible > 0) {
    player.seeinvisible--;
    if (player.seeinvisible === 0) {
      events.push('Your see-invisible wears off');
    }
  }

  // Handle regeneration
  // In the original, regeneration occurs every 3 turns or so
  player.regenCounter++;
  if (player.regenCounter >= 3) {
    if (player.hp < player.hpMax) {
      const hpRestore = Math.max(1, Math.floor(player.hpMax / 20));
      player.hp = Math.min(player.hpMax, player.hp + hpRestore);
      events.push(`You regenerate ${hpRestore} HP`);
    }
    player.regenCounter = 0;
  }

  // Handle spell point regeneration
  player.energyCounter++;
  if (player.energyCounter >= 5) {
    if (player.spells < player.spellsMax) {
      const spRestore = Math.max(1, Math.floor(player.spellsMax / 10));
      player.spells = Math.min(player.spellsMax, player.spells + spRestore);
      events.push(`You regenerate ${spRestore} spell points`);
    }
    player.energyCounter = 0;
  }

  return events;
}

/**
 * Apply a status effect to the player
 *
 * Effects stack: applying protection twice extends the duration, not resets it
 */
export function applyStatusEffect(
  player: PlayerState,
  effectType: string,
  duration: number
): void {
  switch (effectType.toLowerCase()) {
    case 'protection':
      player.protectionTime += duration;
      break;
    case 'dexterity':
      player.dexCount += duration;
      break;
    case 'strength':
      player.strCount += duration;
      break;
    case 'blindness':
      player.blindCount += duration;
      break;
    case 'confusion':
      player.confuse += duration;
      break;
    case 'invisibility':
      player.invisibility += duration;
      break;
    case 'haste':
      player.hasteself += duration;
      break;
    case 'fear':
      player.scaremonst += duration;
      break;
    case 'hold':
      player.holdmonst += duration;
      break;
    case 'fire_resistance':
      player.fireResistance += duration;
      break;
    case 'cancellation':
      player.cancellation += duration;
      break;
    case 'giant_strength':
      player.giantStr += duration;
      break;
    case 'heroism':
      player.heroism += duration;
      break;
    case 'invulnerability':
      player.globe += duration;
      break;
    case 'half_damage':
      player.halfDam += duration;
      break;
    case 'itching':
      player.itching += duration;
      break;
    case 'clumsiness':
      player.clumsiness += duration;
      break;
    case 'time_stop':
      player.timeStop += duration;
      break;
    case 'see_invisible':
      player.seeinvisible += duration;
      break;
  }
}

/**
 * Remove a status effect entirely
 */
export function removeStatusEffect(player: PlayerState, effectType: string): void {
  switch (effectType.toLowerCase()) {
    case 'protection':
      player.protectionTime = 0;
      break;
    case 'dexterity':
      player.dexCount = 0;
      break;
    case 'strength':
      player.strCount = 0;
      break;
    case 'blindness':
      player.blindCount = 0;
      break;
    case 'confusion':
      player.confuse = 0;
      break;
    case 'invisibility':
      player.invisibility = 0;
      break;
    case 'haste':
      player.hasteself = 0;
      break;
    case 'fear':
      player.scaremonst = 0;
      break;
    case 'hold':
      player.holdmonst = 0;
      break;
    case 'fire_resistance':
      player.fireResistance = 0;
      break;
    case 'cancellation':
      player.cancellation = 0;
      break;
    case 'giant_strength':
      player.giantStr = 0;
      break;
    case 'heroism':
      player.heroism = 0;
      break;
    case 'invulnerability':
      player.globe = 0;
      break;
    case 'half_damage':
      player.halfDam = 0;
      break;
    case 'itching':
      player.itching = 0;
      break;
    case 'clumsiness':
      player.clumsiness = 0;
      break;
    case 'time_stop':
      player.timeStop = 0;
      break;
    case 'see_invisible':
      player.seeinvisible = 0;
      break;
  }
}

/**
 * Check if a player is affected by a status effect
 */
export function hasStatusEffect(player: PlayerState, effectType: string): boolean {
  switch (effectType.toLowerCase()) {
    case 'protection':
      return player.protectionTime > 0;
    case 'dexterity':
      return player.dexCount > 0;
    case 'strength':
      return player.strCount > 0;
    case 'blindness':
      return player.blindCount > 0;
    case 'confusion':
      return player.confuse > 0;
    case 'invisibility':
      return player.invisibility > 0;
    case 'haste':
      return player.hasteself > 0;
    case 'fear':
      return player.scaremonst > 0;
    case 'hold':
      return player.holdmonst > 0;
    case 'fire_resistance':
      return player.fireResistance > 0;
    case 'cancellation':
      return player.cancellation > 0;
    case 'giant_strength':
      return player.giantStr > 0;
    case 'heroism':
      return player.heroism > 0;
    case 'invulnerability':
      return player.globe > 0;
    case 'half_damage':
      return player.halfDam > 0;
    case 'itching':
      return player.itching > 0;
    case 'clumsiness':
      return player.clumsiness > 0;
    case 'time_stop':
      return player.timeStop > 0;
    case 'see_invisible':
      return player.seeinvisible > 0;
    default:
      return false;
  }
}
