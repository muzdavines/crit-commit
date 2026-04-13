/**
 * Main game loop for Caverns of Larn
 * Orchestrates turn-by-turn gameplay: agent AI, combat, monsters, status effects, etc.
 */

import { RNG } from './rng.js';
import { generateAllLevels } from './dungeon.js';
import { GameState, PlayerState, Level, RunResult, TurnLogEntry, MAXX, MAXY, MAXLEVEL, TOTALLEVELS, MAXINVEN, SpellId, ObjectType } from './types.js';
import { agentDecideAction, AgentAction, resetInteractionTracking } from './agent-ai.js';
import { moveMonsters } from './monster-ai.js';
import { tickStatusEffects } from './status.js';
import { hitMonster, hitPlayer } from './combat.js';
import { awardXP, recalcStats } from './progression.js';
import { pickupItem, equipItem, usePotion, useScroll, getItemName } from './items-engine.js';
import { interactWithObject } from './objects-engine.js';
import { UpgradeBonuses, applyUpgradeBonuses, applyWatchtowerReveal } from './upgrade-effects.js';

const MAX_TURNS = 30000;

/** Options for runGame */
export interface RunGameOptions {
  /** Store full map snapshots and player state each turn (needed for playback, costs memory) */
  storeSnapshots?: boolean;
  /** Village upgrade bonuses to apply at run start */
  upgradeBonuses?: UpgradeBonuses;
}

/**
 * Run a complete game simulation with given seed
 */
export function runGame(seed: number, options?: RunGameOptions): RunResult {
  const rng = new RNG(seed);
  resetInteractionTracking();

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

  const storeSnapshots = options?.storeSnapshots ?? false;
  const upgradeBonuses = options?.upgradeBonuses;

  // Game loop
  const log: TurnLogEntry[] = [];
  const upgradeEvents: string[] = [];
  let causeOfDeath = 'unknown';

  // Apply village upgrade bonuses before the run starts
  if (upgradeBonuses) {
    const events = applyUpgradeBonuses(state.player, upgradeBonuses, rng);
    upgradeEvents.push(...events);
    recalcStats(state.player); // Recalc after equipment bonuses
  }

  // Reveal cells around the player's starting position
  {
    const startLevel = state.levels[state.player.currentLevel];
    if (startLevel) {
      const revealRadius = upgradeBonuses?.revealRadius ?? 3;
      applyWatchtowerReveal(startLevel, state.player.x, state.player.y, revealRadius);
    }
  }

  while (state.turnCount < MAX_TURNS && state.player.hp > 0) {
    state.turnCount++;
    const level = state.levels[state.player.currentLevel];
    if (!level) break;

    // Record initial state
    const initialHP = state.player.hp;
    const initialPos = { x: state.player.x, y: state.player.y };
    const turnEvents: string[] = [];

    // Inject upgrade events into the first turn's log
    if (state.turnCount === 1 && upgradeEvents.length > 0) {
      turnEvents.push(...upgradeEvents);
    }

    // Agent decides action
    const action = agentDecideAction(state);

    // Execute action
    const actionStr = executeAction(state, action, rng, turnEvents);

    // Reveal cells around the player after movement
    revealAroundPlayer(level, state.player.x, state.player.y);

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

    // Log turn (snapshots are expensive — only store when needed for playback)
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

    if (storeSnapshots) {
      // Store map snapshot every 3 turns to keep memory manageable
      // (30k turns × 67×17 cells = too much for full-turn snapshots)
      if (state.turnCount % 3 === 1 || state.turnCount === 1) {
        logEntry.mapSnapshot = copyMapSnapshot(level);
      }
      logEntry.playerState = {
        hpMax: state.player.hpMax,
        spellsMax: state.player.spellsMax,
        experience: state.player.experience,
        gold: state.player.gold,
        armorClass: state.player.armorClass,
        weaponClass: state.player.weaponClass,
        strength: state.player.strength,
        intelligence: state.player.intelligence,
        wisdom: state.player.wisdom,
        constitution: state.player.constitution,
        dexterity: state.player.dexterity,
        charisma: state.player.charisma,
        weapon: state.player.weapon,
        armor: state.player.armor,
        shield: state.player.shield,
        protectionTime: state.player.protectionTime,
        dexCount: state.player.dexCount,
        strCount: state.player.strCount,
        hasteself: state.player.hasteself,
        invisibility: state.player.invisibility,
        fireResistance: state.player.fireResistance,
        giantStr: state.player.giantStr,
        heroism: state.player.heroism,
        globe: state.player.globe,
        blindCount: state.player.blindCount,
        confuse: state.player.confuse,
        halfDam: state.player.halfDam,
        inventory: state.player.inventory.map(i => i ? { ...i } : null),
      };
    }

    log.push(logEntry);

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
    goldCollected: state.player.gold,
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

    armorClass: 0, // Larn AC: lower = less protected, armor adds AC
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
          const xpGain = action.target.def.experience;
          const xpEvents = awardXP(state.player, xpGain, rng);
          events.push(...xpEvents);

          const goldDrop = action.target.def.gold;
          state.player.gold += goldDrop;

          const cell = level.cells[action.target.x][action.target.y];
          cell.monster = null;

          // Summary event for the sidebar
          events.push(`[KILL] ${action.target.def.name} — ${xpGain} XP${goldDrop > 0 ? `, ${goldDrop} gold` : ''}`);

          return `killed ${action.target.def.name}`;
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

    case 'drop': {
      const slot = action.inventorySlot;
      const item = state.player.inventory[slot];
      if (item) {
        const name = getItemName(item.type, item.enchantment);
        // Drop item on the ground (replace whatever's there)
        const cell = level.cells[state.player.x][state.player.y];
        cell.item = item;
        state.player.inventory[slot] = null;
        events.push(`Dropped ${name} to make room`);
      }
      return `drop item`;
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
                events.push(`[FLOOR] Descended to floor ${state.player.currentLevel}`);
                return `descend to floor ${state.player.currentLevel}`;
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
                events.push(`[FLOOR] Ascended to floor ${state.player.currentLevel}`);
                return `ascend to floor ${state.player.currentLevel}`;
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
/**
 * Reveal cells around the player (torch radius).
 * Classic Larn reveals everything within a rectangular area around the player,
 * plus does simple line-of-sight (walls block vision).
 * We use a simple radius approach: reveal all cells within 3 tiles.
 */
function revealAroundPlayer(level: Level, px: number, py: number): void {
  const RADIUS = 3;
  for (let dy = -RADIUS; dy <= RADIUS; dy++) {
    for (let dx = -RADIUS; dx <= RADIUS; dx++) {
      const x = px + dx;
      const y = py + dy;
      if (x >= 0 && x < MAXX && y >= 0 && y < MAXY) {
        level.cells[x][y].known = true;
      }
    }
  }
}

function copyMapSnapshot(level: Level): any[][] {
  const snapshot: any[][] = [];
  for (let x = 0; x < 67; x++) {
    const row: any[] = [];
    for (let y = 0; y < 17; y++) {
      const cell = level.cells[x][y];
      row.push({
        object: cell.object,
        objectArg: cell.objectArg,
        monster: cell.monster ? { def: { name: cell.monster.def.name, type: cell.monster.def.type } } : null,
        item: cell.item ? { type: cell.item.type } : null,
        known: cell.known,
      });
    }
    snapshot.push(row);
  }
  return snapshot;
}
