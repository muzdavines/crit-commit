/**
 * Main game loop for Caverns of Larn
 * Orchestrates turn-by-turn gameplay: agent AI, combat, monsters, status effects, etc.
 */

import { RNG } from './rng.js';
import { generateAllLevels } from './dungeon.js';
import { GameState, PlayerState, Level, RunResult, TurnLogEntry, MAXLEVEL, TOTALLEVELS, MAXINVEN, SpellId, ObjectType } from './types.js';
import { agentDecideAction, AgentAction } from './agent-ai.js';
import { moveMonsters } from './monster-ai.js';
import { tickStatusEffects } from './status.js';
import { hitMonster, hitPlayer } from './combat.js';
import { awardXP, recalcStats } from './progression.js';
import { pickupItem, equipItem, usePotion, useScroll } from './items-engine.js';
import { interactWithObject } from './objects-engine.js';

const MAX_TURNS = 30000;

/**
 * Run a complete game simulation with given seed
 */
export function runGame(seed: number): RunResult {
  const rng = new RNG(seed);

  // Initialize game state
  const state: GameState = {
    seed,
    levels: generateAllLevels(rng) as (Level | null)[],
    player: createInitialPlayer(),
    turnCount: 0,
    rng,
    spheres: [],
  };

  // Place player at entrance on level 1
  const level1 = state.levels[1];
  if (level1) {
    let placed = false;
    // Find entrance or empty spot
    for (let x = 0; x < 67; x++) {
      for (let y = 0; y < 17; y++) {
        if (level1.cells[x][y].object === ObjectType.OENTRANCE) {
          state.player.x = x;
          state.player.y = y;
          state.player.currentLevel = 1;
          placed = true;
          break;
        }
      }
      if (placed) break;
    }

    // If no entrance, find empty floor tile
    if (!placed) {
      for (let x = 0; x < 67; x++) {
        for (let y = 0; y < 17; y++) {
          if (level1.cells[x][y].object === ObjectType.OFLOOR && !level1.cells[x][y].monster) {
            state.player.x = x;
            state.player.y = y;
            state.player.currentLevel = 1;
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
    }
  }

  // Recalculate stats
  recalcStats(state.player);

  // Game loop
  const log: TurnLogEntry[] = [];
  let causeOfDeath = 'unknown';

  while (state.turnCount < MAX_TURNS && state.player.hp > 0) {
    state.turnCount++;
    const level = state.levels[state.player.currentLevel];
    if (!level) break;

    // Record initial state
    const initialHP = state.player.hp;
    const initialPos = { x: state.player.x, y: state.player.y };
    const turnEvents: string[] = [];

    // Agent decides action
    const action = agentDecideAction(state);

    // Execute action
    const actionStr = executeAction(state, action, rng, turnEvents);

    // Process monster movement and attacks
    moveMonsters(state, rng);
    processMonsterAttacks(state, rng, turnEvents);

    // Process status effects
    const statusEvents = tickStatusEffects(state.player, rng);
    turnEvents.push(...statusEvents);

    // Check for level changes
    if (state.player.currentLevel >= TOTALLEVELS) {
      causeOfDeath = 'escaped the dungeon';
      break;
    }

    // Log turn
    if (state.turnCount % 10 === 0 || state.player.hp !== initialHP) {
      const logEntry: TurnLogEntry = {
        turn: state.turnCount,
        playerPos: { x: state.player.x, y: state.player.y },
        playerHP: state.player.hp,
        playerMana: state.player.spells,
        playerLevel: state.player.level,
        currentFloor: state.player.currentLevel,
        action: actionStr,
        events: turnEvents,
      };

      if (state.turnCount % 100 === 0) {
        logEntry.mapSnapshot = copyMapSnapshot(level);
      }

      log.push(logEntry);
    }

    // Check death
    if (state.player.hp <= 0) {
      causeOfDeath = 'hit by a monster';
      break;
    }
  }

  if (state.player.hp <= 0 && causeOfDeath === 'unknown') {
    causeOfDeath = 'defeat';
  }

  // Collect result
  const result: RunResult = {
    seed,
    floorsReached: state.player.currentLevel,
    turnsElapsed: state.turnCount,
    monstersKilled: 0, // Would track during game
    lootCollected: state.player.inventory.filter(item => item !== null) as any[],
    causeOfDeath,
    log,
  };

  return result;
}

/**
 * Create initial player state
 */
function createInitialPlayer(): PlayerState {
  return {
    x: 0,
    y: 0,
    currentLevel: 1,

    strength: 12,
    intelligence: 12,
    wisdom: 12,
    constitution: 12,
    dexterity: 12,
    charisma: 12,

    hp: 10,
    hpMax: 10,
    spells: 30,
    spellsMax: 30,

    experience: 0,
    level: 1,
    gold: 100,

    armorClass: 20,
    weaponClass: 0,

    weapon: null,
    armor: null,
    shield: null,

    inventory: Array(MAXINVEN).fill(null),

    protectionTime: 0,
    dexCount: 0,
    strCount: 0,
    blindCount: 0,
    confuse: 0,
    invisibility: 0,
    hasteself: 0,
    scaremonst: 0,
    holdmonst: 0,
    fireResistance: 0,
    cancellation: 0,
    giantStr: 0,
    heroism: 0,
    globe: 0,
    halfDam: 0,
    itching: 0,
    clumsiness: 0,
    timeStop: 0,
    seeinvisible: 0,

    spellKnowledge: Array(38).fill(false),

    regenCounter: 0,
    energyCounter: 0,
  };
}

/**
 * Execute an action and return description
 */
function executeAction(state: GameState, action: AgentAction, rng: RNG, events: string[]): string {
  const level = state.levels[state.player.currentLevel];
  if (!level) return 'wait';

  switch (action.type) {
    case 'move': {
      const newX = state.player.x + action.dx;
      const newY = state.player.y + action.dy;

      if (newX >= 0 && newX < 67 && newY >= 0 && newY < 17) {
        const cell = level.cells[newX][newY];

        // Can't move into wall or monster
        if (cell.object !== ObjectType.OWALL && !cell.monster) {
          state.player.x = newX;
          state.player.y = newY;
          cell.known = true;

          // Pick up items automatically if on ground
          if (cell.item) {
            const pickupEvents = pickupItem(state);
            events.push(...pickupEvents);
          }

          return `move to (${newX}, ${newY})`;
        }
      }
      return 'move blocked';
    }

    case 'attack': {
      const result = hitMonster(state.player, action.target, rng);
      events.push(...result.events);

      if (result.hit && result.damage > 0) {
        action.target.hp -= result.damage;

        if (action.target.hp <= 0) {
          // Monster dies
          const xp = awardXP(state.player, action.target.def.experience, rng);
          events.push(...xp);

          state.player.gold += action.target.def.gold;

          const cell = level.cells[action.target.x][action.target.y];
          cell.monster = null;

          return `attack ${action.target.def.name} (${result.damage} dmg, killed)`;
        }

        return `attack ${action.target.def.name} (${result.damage} dmg)`;
      }
      return `attack ${action.target.def.name} (missed)`;
    }

    case 'cast': {
      state.player.spells = Math.max(0, state.player.spells - 10);
      return `cast spell ${action.spellId}`;
    }

    case 'quaff': {
      const potionEvents = usePotion(state.player, action.inventorySlot, rng);
      events.push(...potionEvents);
      return `quaff potion`;
    }

    case 'read': {
      const scrollEvents = useScroll(state.player, action.inventorySlot, level, rng);
      events.push(...scrollEvents);
      return `read scroll`;
    }

    case 'pickup': {
      const pickupEvents = pickupItem(state);
      events.push(...pickupEvents);
      return `pickup item`;
    }

    case 'equip': {
      const equipEvents = equipItem(state.player, action.inventorySlot);
      events.push(...equipEvents);
      recalcStats(state.player);
      return `equip item`;
    }

    case 'descend': {
      if (state.player.currentLevel < TOTALLEVELS - 1) {
        state.player.currentLevel++;

        // Find stairs up on new level
        const newLevel = state.levels[state.player.currentLevel];
        if (newLevel) {
          for (let x = 0; x < 67; x++) {
            for (let y = 0; y < 17; y++) {
              if (newLevel.cells[x][y].object === ObjectType.OSTAIRSUP) {
                state.player.x = x;
                state.player.y = y;
                return `descend to level ${state.player.currentLevel}`;
              }
            }
          }
        }
      }
      return 'cannot descend';
    }

    case 'ascend': {
      if (state.player.currentLevel > 1) {
        state.player.currentLevel--;

        const newLevel = state.levels[state.player.currentLevel];
        if (newLevel) {
          for (let x = 0; x < 67; x++) {
            for (let y = 0; y < 17; y++) {
              if (newLevel.cells[x][y].object === ObjectType.OSTAIRSDOWN) {
                state.player.x = x;
                state.player.y = y;
                return `ascend to level ${state.player.currentLevel}`;
              }
            }
          }
        }
      }
      return 'cannot ascend';
    }

    case 'interact': {
      const interactEvents = interactWithObject(state, rng);
      events.push(...interactEvents);
      return `interact with object`;
    }

    case 'wait': {
      return 'wait';
    }

    default: {
      return 'unknown action';
    }
  }
}

/**
 * Process all monster attacks on the player
 */
function processMonsterAttacks(state: GameState, rng: RNG, events: string[]): void {
  const level = state.levels[state.player.currentLevel];
  if (!level) return;

  // Check adjacent monsters
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;

      const nx = state.player.x + dx;
      const ny = state.player.y + dy;

      if (nx < 0 || nx >= 67 || ny < 0 || ny >= 17) continue;

      const monster = level.cells[nx][ny].monster;
      if (!monster) continue;

      const result = hitPlayer(monster, state.player, rng);
      events.push(...result.events);

      if (result.hit && result.damage > 0) {
        state.player.hp = Math.max(0, state.player.hp - result.damage);
      }
    }
  }
}

/**
 * Create a snapshot of the current map
 */
function copyMapSnapshot(level: Level): any[][] {
  const snapshot: any[][] = [];
  for (let x = 0; x < 67; x++) {
    const row: any[] = [];
    for (let y = 0; y < 17; y++) {
      row.push({
        object: level.cells[x][y].object,
        monster: level.cells[x][y].monster ? level.cells[x][y].monster!.def.name : null,
        item: level.cells[x][y].item ? level.cells[x][y].item!.type : null,
        known: level.cells[x][y].known,
      });
    }
    snapshot.push(row);
  }
  return snapshot;
}
