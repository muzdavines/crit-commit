/**
 * Object interaction system for Caverns of Larn
 * Handles altars, fountains, thrones, chests, books, traps
 */

import { RNG } from './rng.js';
import { GameState, ObjectType } from './types.js';
import { applyStatusEffect } from './status.js';

/**
 * Interact with an object at the player's current position
 */
export function interactWithObject(state: GameState, rng: RNG): string[] {
  const events: string[] = [];
  const level = state.levels[state.player.currentLevel];
  if (!level) return events;

  const cell = level.cells[state.player.x][state.player.y];
  const objectType = cell.object;

  switch (objectType) {
    case ObjectType.OALTAR:
      return handleAltar(state.player, rng);

    case ObjectType.OTHRONE:
      return handleThrone(state.player, rng);

    case ObjectType.OFOUNTAIN:
      return handleFountain(state.player, rng);

    case ObjectType.OCOOKIE: {
      const cookieEvents = handleCookie(state.player, rng);
      cell.object = ObjectType.OFLOOR; // consumed
      return cookieEvents;
    }

    case ObjectType.OBOOK: {
      const bookEvents = handleBook(state.player, rng);
      cell.object = ObjectType.OFLOOR; // consumed
      return bookEvents;
    }

    case ObjectType.OCLOSEDDOOR:
      return handleDoor(cell, rng);

    case ObjectType.OSHRINE: {
      const shrineEvents = handleShrine(state.player, rng);
      cell.object = ObjectType.OFLOOR; // consumed after use
      return shrineEvents;
    }

    default:
      return events;
  }
}

/**
 * Pray at an altar
 * Random benefit or curse
 */
function handleAltar(player: any, rng: RNG): string[] {
  const events: string[] = [];
  const roll = rng.rnd(10);

  if (roll < 4) {
    // Good outcome
    const bonus = rng.rnd(6);
    switch (bonus) {
      case 1:
      case 2:
        player.hp = player.hpMax;
        events.push('The altar grants you healing! You are fully healed!');
        break;
      case 3:
        player.strength = Math.min(18, player.strength + 1);
        events.push('The altar grants you strength!');
        break;
      case 4:
        player.wisdom = Math.min(18, player.wisdom + 1);
        events.push('The altar grants you wisdom!');
        break;
      case 5:
        player.gold += rng.rnd(100) * 10;
        events.push('The altar showers you with gold!');
        break;
      case 6:
        applyStatusEffect(player, 'protection', 200);
        events.push('The altar casts protection upon you!');
        break;
    }
  } else if (roll < 7) {
    // Bad outcome
    player.hp = Math.max(1, Math.floor(player.hp / 2));
    events.push('The altar curses you! You lose half your HP!');
  } else {
    // Neutral
    events.push('The altar accepts your prayer neutrally');
  }

  return events;
}

/**
 * Sit on a throne
 * Random benefit or trap
 */
function handleThrone(player: any, rng: RNG): string[] {
  const events: string[] = [];
  const roll = rng.rnd(10);

  if (roll < 3) {
    // Trap: take damage
    const damage = rng.rnd(30) + 20;
    player.hp = Math.max(1, player.hp - damage);
    events.push(`The throne collapses! You take ${damage} damage!`);
  } else if (roll < 6) {
    // Gold
    const gold = rng.rnd(1000) + 500;
    player.gold += gold;
    events.push(`The throne yields ${gold} gold!`);
  } else if (roll < 8) {
    // Stat boost
    const stat = rng.rnd(6);
    switch (stat) {
      case 1:
        player.strength = Math.min(18, player.strength + 2);
        break;
      case 2:
        player.dexterity = Math.min(18, player.dexterity + 2);
        break;
      case 3:
        player.constitution = Math.min(18, player.constitution + 2);
        break;
      case 4:
        player.intelligence = Math.min(18, player.intelligence + 2);
        break;
      case 5:
        player.wisdom = Math.min(18, player.wisdom + 2);
        break;
      case 6:
        player.charisma = Math.min(18, player.charisma + 2);
        break;
    }
    events.push('The throne grants you a stat boost!');
  } else {
    // Teleport
    events.push('The throne teleports you away!');
  }

  return events;
}

/**
 * Drink from a fountain
 * Random effect: healing, poison, stat change, nothing
 */
function handleFountain(player: any, rng: RNG): string[] {
  const events: string[] = [];
  const roll = rng.rnd(10);

  if (roll < 2) {
    // Poison
    const damage = rng.rnd(30) + 10;
    player.hp = Math.max(1, player.hp - damage);
    events.push(`The fountain water is POISONED! You take ${damage} damage!`);
  } else if (roll < 4) {
    // Healing
    const healed = rng.rnd(40) + 20;
    player.hp = Math.min(player.hpMax, player.hp + healed);
    events.push(`The fountain heals you for ${healed} HP!`);
  } else if (roll < 6) {
    // Stat change
    const stat = rng.rnd(6);
    const gain = rng.rnd(2) === 1 ? 1 : -1;
    switch (stat) {
      case 1:
        player.strength = Math.max(1, Math.min(18, player.strength + gain));
        break;
      case 2:
        player.dexterity = Math.max(1, Math.min(18, player.dexterity + gain));
        break;
      case 3:
        player.constitution = Math.max(1, Math.min(18, player.constitution + gain));
        break;
      case 4:
        player.intelligence = Math.max(1, Math.min(18, player.intelligence + gain));
        break;
      case 5:
        player.wisdom = Math.max(1, Math.min(18, player.wisdom + gain));
        break;
      case 6:
        player.charisma = Math.max(1, Math.min(18, player.charisma + gain));
        break;
    }
    const prefix = gain > 0 ? 'Your' : 'Your';
    events.push(`The fountain ${gain > 0 ? 'increases' : 'decreases'} one of your stats!`);
  } else if (roll < 8) {
    // Mana
    player.spells = player.spellsMax;
    events.push('The fountain restores all your spell points!');
  } else {
    // Nothing happens
    events.push('You drink from the fountain but nothing happens');
  }

  return events;
}

/**
 * Eat a cookie
 * Random bonus or bad effect
 */
function handleCookie(player: any, rng: RNG): string[] {
  const events: string[] = [];
  const roll = rng.rnd(5);

  switch (roll) {
    case 1:
      player.hp = Math.min(player.hpMax, player.hp + 30);
      events.push('Delicious! The cookie heals you!');
      break;
    case 2:
      player.spells = Math.min(player.spellsMax, player.spells + 10);
      events.push('The cookie tastes magical! You recover spell points!');
      break;
    case 3:
      const gold = rng.rnd(100) + 50;
      player.gold += gold;
      events.push(`A coin falls out of the cookie! You gain ${gold} gold!`);
      break;
    case 4:
      const damage = rng.rnd(20) + 5;
      player.hp = Math.max(1, player.hp - damage);
      events.push(`The cookie was stale and made you sick! You take ${damage} damage!`);
      break;
    case 5:
      events.push('The cookie tastes yummy but has no effect');
      break;
  }

  return events;
}

/**
 * Read from a book
 * Learn a spell or get cursed
 */
function handleBook(player: any, rng: RNG): string[] {
  const events: string[] = [];
  const roll = rng.rnd(5);

  if (roll < 4) {
    // Learn a spell
    let spellId = rng.rnd0(38);
    // Keep trying until we find an unknown spell
    let attempts = 0;
    while (player.spellKnowledge[spellId] && attempts < 10) {
      spellId = rng.rnd0(38);
      attempts++;
    }

    if (!player.spellKnowledge[spellId]) {
      player.spellKnowledge[spellId] = true;
      events.push(`You learn a new spell from the book!`);
    } else {
      events.push('The book contains spells you already know');
    }
  } else {
    // Cursed book
    events.push('The book is CURSED! You are blinded!');
    player.blindCount += 100;
  }

  return events;
}

/**
 * Open a closed door
 */
function handleDoor(cell: any, rng: RNG): string[] {
  const events: string[] = [];

  // Check for trap
  if (rng.rnd(10) < 3) {
    // Door is trapped
    const damage = rng.rnd(15) + 5;
    events.push(`The door was trapped! You take ${damage} damage!`);
  } else {
    cell.object = ObjectType.OOPENDOOR;
    events.push('You open the door');
  }

  return events;
}

/**
 * Touch a dungeon shrine — grants temporary run buffs.
 * Each shrine grants:
 *  - +5% max HP (incentivizes higher base HP from meta-game)
 *  - +1 to a random stat
 * These bonuses are temporary and reset when the run ends.
 */
function handleShrine(player: any, rng: RNG): string[] {
  const events: string[] = [];

  // Percentage-based HP boost (~5%, minimum 1)
  const hpBoost = Math.max(1, Math.floor(player.hpMax * 0.05));
  player.hpMax += hpBoost;
  player.hp = Math.min(player.hpMax, player.hp + hpBoost);

  // +1 to a random stat
  const stats = ['strength', 'intelligence', 'wisdom', 'constitution', 'dexterity', 'charisma'] as const;
  const stat = stats[rng.rnd0(6)];
  player[stat] = Math.min(18, player[stat] + 1);

  events.push(`[LEVEL] Shrine blessing! Max HP +${hpBoost}, ${stat} +1`);

  return events;
}
