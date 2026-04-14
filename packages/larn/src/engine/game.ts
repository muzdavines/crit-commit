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
import { AgentBaseStats } from './types.js';
import { castSpell, consumeSpellPoints } from './spells-engine.js';
import { SPELLS } from '../data/spells.js';

const MAX_TURNS = 15000;

/** ASCII character used to render spell projectile / effect */
function getSpellChar(spellId: number): string {
  switch (spellId) {
    case SpellId.MAGICMISSILE: return '*';
    case SpellId.SONICSPEAR:   return '|';
    case SpellId.FIREBALL:     return '#';
    case SpellId.COLD:         return '~';
    case SpellId.LIGHTNING:    return '!';
    case SpellId.CLOUDKILL:    return '%';
    case SpellId.DEHYDRATION:  return '~';
    case SpellId.DRAINLIFE:    return '-';
    case SpellId.FLOOD:        return '~';
    case SpellId.FINGEROFHDEATH: return '>';
    case SpellId.MAGICFIRE:    return '#';
    case SpellId.PHANTASMALFORCES: return '?';
    case SpellId.SPHEREOFANNIHILATION: return 'O';
    default:                   return '*';
  }
}

/** Options for runGame */
export interface RunGameOptions {
  /** Store full map snapshots and player state each turn (needed for playback, costs memory) */
  storeSnapshots?: boolean;
  /** Village upgrade bonuses to apply at run start */
  upgradeBonuses?: UpgradeBonuses;
  /** Agent's persistent base stats (if provided, overrides default starting stats) */
  agentBaseStats?: AgentBaseStats;
  /** Agent's town equipment to carry into the dungeon */
  agentEquipment?: {
    weapon: import('./types.js').ItemInstance | null;
    armor: import('./types.js').ItemInstance | null;
    shield: import('./types.js').ItemInstance | null;
    ring: import('./types.js').ItemInstance | null;
  };
}

/**
 * Run a complete game simulation with given seed
 */
export function runGame(seed: number, options?: RunGameOptions): RunResult {
  const rng = new RNG(seed);
  resetInteractionTracking();

  // Initialize game state
  const baseStats = options?.agentBaseStats;
  const state: GameState = {
    seed,
    levels: generateAllLevels(rng) as (Level | null)[],
    player: createInitialPlayer(baseStats, options?.agentEquipment),
    turnCount: 0,
    rng,
    spheres: [],
    killCount: 0,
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
    const actionResult = executeAction(state, action, rng, turnEvents);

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
      action: actionResult.description,
      events: turnEvents,
    };

    // Attach spell visual effect if present
    if (actionResult.spellEffect) {
      (logEntry as any).spellEffect = actionResult.spellEffect;
    }

    if (storeSnapshots) {
      // Store map snapshot every 5 turns to keep memory manageable
      if (state.turnCount % 5 === 1 || state.turnCount === 1) {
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
    monstersKilled: state.killCount,
    goldCollected: state.player.gold,
    lootCollected: state.player.inventory.filter(item => item !== null) as any[],
    causeOfDeath,
    log,
  };

  return result;
}

/**
 * Create initial player state.
 * If agentBaseStats is provided, uses those as the starting stats (from persistent agent).
 * All in-run stat gains are temporary and will be reset when the run ends.
 */
function createInitialPlayer(agentBaseStats?: AgentBaseStats, agentEquipment?: RunGameOptions['agentEquipment']): PlayerState {
  const bs = agentBaseStats;
  const lvl = bs?.level ?? 1;
  const eq = agentEquipment;

  // Calculate AC/WC from equipment
  let startAC = 0;
  let startWC = 0;
  if (eq?.armor) startAC += (eq.armor.enchantment || 0) + 2; // base armor + enchant
  if (eq?.shield) startAC += (eq.shield.enchantment || 0) + 2;
  if (eq?.weapon) startWC += (eq.weapon.enchantment || 0) + 4; // base weapon + enchant

  return {
    x: 0,
    y: 0,
    currentLevel: 1,

    strength: bs?.strength ?? 12,
    intelligence: bs?.intelligence ?? 12,
    wisdom: bs?.wisdom ?? 12,
    constitution: bs?.constitution ?? 12,
    dexterity: bs?.dexterity ?? 12,
    charisma: bs?.charisma ?? 12,

    hp: bs?.hp ?? 10,
    hpMax: bs?.hpMax ?? 10,
    spells: bs?.spells ?? 30,
    spellsMax: bs?.spellsMax ?? 30,

    experience: bs?.experience ?? 0,
    level: lvl,
    gold: 0, // agents earn gold during the run — no freebies

    armorClass: startAC,
    weaponClass: startWC,

    weapon: eq?.weapon ?? null,
    armor: eq?.armor ?? null,
    shield: eq?.shield ?? null,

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

/** Result of executing an action */
interface ActionResult {
  description: string;
  spellEffect?: SpellVisualEffect;
}

/** Visual effect data for spell animations during playback */
export interface SpellVisualEffect {
  spellId: number;
  spellName: string;
  type: string; // 'damage' | 'buff' | 'heal' | 'utility'
  casterPos: { x: number; y: number };
  targetPos?: { x: number; y: number };
  projectilePath?: Array<{ x: number; y: number }>;
  damage?: number;
  char: string; // ASCII character for projectile
}

/**
 * Execute an action and return description + optional spell visual effect
 */
function executeAction(state: GameState, action: AgentAction, rng: RNG, events: string[]): ActionResult {
  const level = state.levels[state.player.currentLevel];
  if (!level) return { description: 'wait' };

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

          return { description: `move to (${newX}, ${newY})` };
        }
      }
      return { description: 'move blocked' };
    }

    case 'attack': {
      const result = hitMonster(state.player, action.target, rng);
      events.push(...result.events);

      if (result.hit && result.damage > 0) {
        action.target.hp -= result.damage;

        if (action.target.hp <= 0) {
          // Monster dies
          state.killCount++;
          const xpGain = action.target.def.experience;
          const xpEvents = awardXP(state.player, xpGain, rng);
          events.push(...xpEvents);

          const goldDrop = action.target.def.gold;
          state.player.gold += goldDrop;

          const cell = level.cells[action.target.x][action.target.y];
          cell.monster = null;

          // Summary event for the sidebar
          events.push(`[KILL] ${action.target.def.name} — ${xpGain} XP${goldDrop > 0 ? `, ${goldDrop} gold` : ''}`);

          return { description: `killed ${action.target.def.name}` };
        }

        return { description: `attack ${action.target.def.name} (${result.damage} dmg)` };
      }
      return { description: `attack ${action.target.def.name} (missed)` };
    }

    case 'cast': {
      const spellDef = SPELLS[action.spellId];
      const manaCost = spellDef?.manaCost ?? 10;
      consumeSpellPoints(state.player, manaCost);

      const spellResult = castSpell(action.spellId, state.player, state.player.currentLevel, rng);
      events.push(...spellResult.events);
      const spellName = spellDef?.name ?? 'spell';

      // Fizzled?
      if (!spellResult.success) {
        events.push(`[CAST] ${spellName} — fizzled! (${manaCost} mana wasted)`);
        return { description: `cast ${spellName} (fizzled)` };
      }

      // Apply spell damage to targeted monster
      if (spellResult.damage && action.targetX !== undefined && action.targetY !== undefined) {
        const targetCell = level.cells[action.targetX]?.[action.targetY];
        if (targetCell?.monster) {
          const mon = targetCell.monster;
          mon.hp -= spellResult.damage;

          // Build projectile path for visual effects
          const path: Array<{x: number; y: number}> = [];
          const dx = action.targetX - state.player.x;
          const dy = action.targetY - state.player.y;
          const steps = Math.max(Math.abs(dx), Math.abs(dy));
          if (steps > 0) {
            for (let i = 1; i <= steps; i++) {
              path.push({
                x: state.player.x + Math.round((dx * i) / steps),
                y: state.player.y + Math.round((dy * i) / steps),
              });
            }
          }

          const effect: SpellVisualEffect = {
            spellId: action.spellId,
            spellName,
            type: spellDef?.type ?? 'damage',
            casterPos: { x: state.player.x, y: state.player.y },
            targetPos: { x: action.targetX, y: action.targetY },
            projectilePath: path,
            damage: spellResult.damage,
            char: getSpellChar(action.spellId),
          };

          if (mon.hp <= 0) {
            // Monster killed by spell
            state.killCount++;
            const xpGain = mon.def.experience;
            const goldDrop = mon.def.gold > 0 ? rng.rnd(mon.def.gold) : 0;
            const xpEvents = awardXP(state.player, xpGain, rng);
            events.push(...xpEvents);
            state.player.gold += goldDrop;
            targetCell.monster = null;
            events.push(`[CAST] ${spellName} → ${spellResult.damage} dmg → killed ${mon.def.name}`);
            events.push(`[KILL] ${mon.def.name} — ${xpGain} XP${goldDrop > 0 ? `, ${goldDrop} gold` : ''}`);
            return { description: `cast ${spellName} → killed ${mon.def.name}`, spellEffect: effect };
          } else {
            events.push(`[CAST] ${spellName} → ${spellResult.damage} dmg to ${mon.def.name}`);
            return { description: `cast ${spellName} → ${spellResult.damage} dmg to ${mon.def.name}`, spellEffect: effect };
          }
        }
      }

      // Buff/heal/utility spells with visual flash on caster
      if (spellResult.buffApplied) {
        events.push(`[CAST] ${spellName} — ${spellResult.buffApplied}`);
        const effect: SpellVisualEffect = {
          spellId: action.spellId,
          spellName,
          type: spellDef?.type ?? 'buff',
          casterPos: { x: state.player.x, y: state.player.y },
          char: getSpellChar(action.spellId),
        };
        return { description: `cast ${spellName}`, spellEffect: effect };
      }

      if (spellResult.healAmount) {
        events.push(`[CAST] ${spellName} — healed ${spellResult.healAmount} HP`);
        const effect: SpellVisualEffect = {
          spellId: action.spellId,
          spellName,
          type: 'heal',
          casterPos: { x: state.player.x, y: state.player.y },
          char: '+',
        };
        return { description: `cast ${spellName}`, spellEffect: effect };
      }

      // Generic successful cast (utility spells with no damage/buff/heal)
      events.push(`[CAST] ${spellName}`);
      return { description: `cast ${spellName}` };
    }

    case 'quaff': {
      const potionEvents = usePotion(state.player, action.inventorySlot, rng);
      events.push(...potionEvents);
      return { description: 'quaff potion' };
    }

    case 'read': {
      const scrollEvents = useScroll(state.player, action.inventorySlot, level, rng);
      events.push(...scrollEvents);
      return { description: 'read scroll' };
    }

    case 'pickup': {
      const pickupEvents = pickupItem(state);
      events.push(...pickupEvents);
      return { description: 'pickup item' };
    }

    case 'drop': {
      const slot = action.inventorySlot;
      const item = state.player.inventory[slot];
      if (item) {
        const name = getItemName(item.type, item.enchantment);
        state.player.inventory[slot] = null;
        // Item is destroyed, not placed on ground
        events.push(`Discarded ${name}`);
      }
      return { description: 'drop item' };
    }

    case 'swap': {
      // Destroy inventory item, pick up ground item
      const slot = action.inventorySlot;
      const cell = level.cells[state.player.x][state.player.y];
      const groundItem = cell.item;
      const invItem = state.player.inventory[slot];
      if (groundItem && invItem) {
        const droppedName = getItemName(invItem.type, invItem.enchantment);
        const pickedName = getItemName(groundItem.type, groundItem.enchantment);
        state.player.inventory[slot] = groundItem;
        cell.item = null; // ground item taken
        // dropped item is destroyed (not left on ground)
        events.push(`[LOOT] Discarded ${droppedName}, picked up ${pickedName}`);
      }
      return { description: 'swap item' };
    }

    case 'equip': {
      const equipEvents = equipItem(state.player, action.inventorySlot);
      events.push(...equipEvents);
      recalcStats(state.player);
      return { description: 'equip item' };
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
                return { description: `descend to floor ${state.player.currentLevel}` };
              }
            }
          }
        }
      }
      return { description: 'cannot descend' };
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
                return { description: `ascend to floor ${state.player.currentLevel}` };
              }
            }
          }
        }
      }
      return { description: 'cannot ascend' };
    }

    case 'interact': {
      const interactEvents = interactWithObject(state, rng);
      events.push(...interactEvents);
      return { description: 'interact with object' };
    }

    case 'wait': {
      return { description: 'wait' };
    }

    default: {
      return { description: 'unknown action' };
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
