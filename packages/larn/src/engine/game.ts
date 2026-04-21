/**
 * Main game loop for Caverns of Larn
 * Orchestrates turn-by-turn gameplay: agent AI, combat, monsters, status effects, etc.
 */

import { RNG } from './rng.js';
import { generateAllLevels } from './dungeon.js';
import { GameState, PlayerState, Level, RunResult, TurnLogEntry, ItemInstance, MAXX, MAXY, MAXLEVEL, TOTALLEVELS, MAXINVEN, SpellId, ObjectType } from './types.js';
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

/** Equipment loadout from town */
export interface AgentEquipment {
  weapon: import('./types.js').ItemInstance | null;
  armor: import('./types.js').ItemInstance | null;
  shield: import('./types.js').ItemInstance | null;
  ring: import('./types.js').ItemInstance | null;
}

/** A party member definition for multi-agent runs */
export interface PartyMemberDef {
  id: string;
  name: string;
  baseStats?: AgentBaseStats;
  equipment?: AgentEquipment;
}

/** Options for runGame */
export interface RunGameOptions {
  /** Store full map snapshots and player state each turn (needed for playback, costs memory) */
  storeSnapshots?: boolean;
  /** Village upgrade bonuses to apply at run start */
  upgradeBonuses?: UpgradeBonuses;
  /** Agent's persistent base stats (if provided, overrides default starting stats) — solo mode */
  agentBaseStats?: AgentBaseStats;
  /** Agent's town equipment to carry into the dungeon — solo mode */
  agentEquipment?: AgentEquipment;
  /** Party mode: 2-3 agents entering the same dungeon together */
  party?: PartyMemberDef[];
  /** Called on floor changes during simulation. Receives current floor and total floors. */
  onProgress?: (currentFloor: number, totalFloors: number, turnsElapsed: number) => void;
  /** Streaming mode: called with a chunk of log entries each time the floor changes, and on completion. */
  onChunk?: (entries: TurnLogEntry[], done: boolean, result?: RunResult) => void;
}

/**
 * Run a complete game simulation with given seed.
 * Supports solo (1 player) and party (2-3 players) modes.
 */
export async function runGame(seed: number, options?: RunGameOptions): Promise<RunResult> {
  const rng = new RNG(seed);
  resetInteractionTracking();

  // Build party members
  const partyDefs = options?.party ?? [{
    id: 'player-0',
    name: 'Hero',
    baseStats: options?.agentBaseStats,
    equipment: options?.agentEquipment,
  }];

  const players: PlayerState[] = partyDefs.map((def, idx) =>
    createInitialPlayer(def.id, def.name, idx, def.baseStats, def.equipment)
  );

  // Initialize game state — player pointer starts at players[0]
  const state: GameState = {
    seed,
    levels: generateAllLevels(rng) as (Level | null)[],
    player: players[0],
    players,
    activePlayerIdx: 0,
    turnCount: 0,
    rng,
    spheres: [],
    killCount: 0,
  };

  // Per-player kill counters for party results
  const playerKills: number[] = players.map(() => 0);

  // Place all players at/near entrance on level 1
  const level1 = state.levels[1];
  if (level1) {
    // Find entrance
    let entranceX = -1, entranceY = -1;
    for (let x = 0; x < MAXX; x++) {
      for (let y = 0; y < MAXY; y++) {
        if (level1.cells[x][y].object === ObjectType.OENTRANCE) {
          entranceX = x;
          entranceY = y;
          break;
        }
      }
      if (entranceX >= 0) break;
    }

    // Fallback: find empty floor tile
    if (entranceX < 0) {
      for (let x = 0; x < MAXX; x++) {
        for (let y = 0; y < MAXY; y++) {
          if (level1.cells[x][y].object === ObjectType.OFLOOR && !level1.cells[x][y].monster) {
            entranceX = x;
            entranceY = y;
            break;
          }
        }
        if (entranceX >= 0) break;
      }
    }

    // Place each player near the entrance — spread them out slightly
    for (let pi = 0; pi < players.length; pi++) {
      if (pi === 0) {
        players[pi].x = entranceX;
        players[pi].y = entranceY;
      } else {
        // Find an adjacent open cell for additional party members
        const placed = placeNear(level1, entranceX, entranceY, players, pi);
        if (!placed) {
          // Fallback: same tile (shouldn't happen with typical maps)
          players[pi].x = entranceX;
          players[pi].y = entranceY;
        }
      }
      players[pi].currentLevel = 1;
    }
  }

  // Recalculate stats for all players
  for (const p of players) recalcStats(p);

  const storeSnapshots = options?.storeSnapshots ?? false;
  const upgradeBonuses = options?.upgradeBonuses;
  const isPartyMode = players.length > 1;

  // Game loop
  const log: TurnLogEntry[] = [];
  let pendingChunk: TurnLogEntry[] = [];
  let lastChunkFloor = players[0].currentLevel;
  const streaming = !!options?.onChunk;
  const upgradeEvents: string[] = [];
  let causeOfDeath = 'unknown';

  // Apply village upgrade bonuses to all players
  if (upgradeBonuses) {
    for (const p of players) {
      const events = applyUpgradeBonuses(p, upgradeBonuses, rng);
      upgradeEvents.push(...events);
      recalcStats(p);
    }
  }

  // Reveal around each player's starting position
  {
    const startLevel = state.levels[players[0].currentLevel];
    if (startLevel) {
      const revealRadius = upgradeBonuses?.revealRadius ?? 3;
      for (const p of players) {
        applyWatchtowerReveal(startLevel, p.x, p.y, revealRadius);
      }
    }
  }

  // Helper: check if any party member is still alive
  const anyAlive = () => players.some(p => p.hp > 0);

  let lastReportedFloor = players[0].currentLevel;

  while (state.turnCount < MAX_TURNS && anyAlive()) {
    state.turnCount++;

    // Yield to browser every 200 turns to prevent "page unresponsive"
    if (state.turnCount % 200 === 0) {
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
    const level = state.levels[players[0].currentLevel];
    if (!level) break;

    const turnEvents: string[] = [];

    // Inject upgrade events into the first turn
    if (state.turnCount === 1 && upgradeEvents.length > 0) {
      turnEvents.push(...upgradeEvents);
    }

    let roundAction = '';

    // ── PLAYER SUB-TURNS ──────────────────────────────────
    // Each living player takes one action per round, in order.
    for (let pi = 0; pi < players.length; pi++) {
      const p = players[pi];
      if (p.hp <= 0) continue; // Dead players don't act

      // Swap the active player pointer — all existing code reads state.player
      state.activePlayerIdx = pi;
      state.player = p;

      const action = agentDecideAction(state);
      const actionResult = executeAction(state, action, rng, turnEvents);

      // Track kills per player
      if (actionResult.description.startsWith('killed') || actionResult.description.includes('→ killed')) {
        playerKills[pi]++;
      }

      const playerLevel = state.levels[p.currentLevel];
      if (playerLevel) revealAroundPlayer(playerLevel, p.x, p.y);

      // Status effects per player
      const statusEvents = tickStatusEffects(p, rng);
      turnEvents.push(...statusEvents);

      if (pi === 0) {
        roundAction = actionResult.description;
      }

      // Attach spell effect from first player's action
      if (pi === 0 && actionResult.spellEffect) {
        (turnEvents as any).__spellEffect = actionResult.spellEffect;
      }
    }

    // ── STAIR SYNC CHECK ──────────────────────────────────
    // If all alive players are waiting at stairs, descend everyone together
    if (isPartyMode) {
      const alive = players.filter(p => p.hp > 0);
      const allWaiting = alive.length > 0 && alive.every(p => p.waitingAtStairs);
      if (allWaiting) {
        const floorBefore = alive[0].currentLevel;
        if (floorBefore < TOTALLEVELS - 1) {
          const newFloor = floorBefore + 1;
          const newLevel = state.levels[newFloor];
          if (newLevel) {
            // Find stairs up on new level for placement
            let stairUpX = -1, stairUpY = -1;
            for (let x = 0; x < MAXX; x++) {
              for (let y = 0; y < MAXY; y++) {
                if (newLevel.cells[x][y].object === ObjectType.OSTAIRSUP) {
                  stairUpX = x;
                  stairUpY = y;
                  break;
                }
              }
              if (stairUpX >= 0) break;
            }

            // Move all alive players to the new floor
            for (let pi = 0; pi < alive.length; pi++) {
              alive[pi].currentLevel = newFloor;
              alive[pi].waitingAtStairs = false;
              if (pi === 0) {
                alive[pi].x = stairUpX >= 0 ? stairUpX : alive[pi].x;
                alive[pi].y = stairUpY >= 0 ? stairUpY : alive[pi].y;
              } else {
                // Place near the stairs
                if (stairUpX >= 0) {
                  const placed = placeNear(newLevel, stairUpX, stairUpY, players, players.indexOf(alive[pi]));
                  if (!placed) {
                    alive[pi].x = stairUpX;
                    alive[pi].y = stairUpY;
                  }
                }
              }
            }
            // Reveal around each player on the new floor
            for (const p of alive) {
              revealAroundPlayer(newLevel, p.x, p.y);
            }
            turnEvents.push(`[FLOOR] Party descended to floor ${newFloor}`);
          }
        }
      }
    }

    // ── MONSTER PHASE ─────────────────────────────────────
    // Monsters move once per round, then attack all adjacent players
    moveMonsters(state, rng);

    // Process monster attacks against ALL living players
    for (let pi = 0; pi < players.length; pi++) {
      const p = players[pi];
      if (p.hp <= 0) continue;
      state.activePlayerIdx = pi;
      state.player = p;
      processMonsterAttacks(state, rng, turnEvents);
    }

    // Reset pointer to player 0 for log entries
    state.activePlayerIdx = 0;
    state.player = players[0];

    // Check for escape
    if (players[0].currentLevel >= TOTALLEVELS) {
      causeOfDeath = 'escaped the dungeon';
      break;
    }

    // ── LOG THE ROUND ─────────────────────────────────────
    const primary = players[0];
    const logEntry: TurnLogEntry = {
      turn: state.turnCount,
      playerPos: { x: primary.x, y: primary.y },
      playerHP: primary.hp,
      playerMana: primary.spells,
      playerLevel: primary.level,
      currentFloor: primary.currentLevel,
      action: roundAction,
      events: turnEvents,
    };

    // Attach spell visual effect
    if ((turnEvents as any).__spellEffect) {
      (logEntry as any).spellEffect = (turnEvents as any).__spellEffect;
      delete (turnEvents as any).__spellEffect;
    }

    // Party positions for multi-player rendering
    if (isPartyMode) {
      logEntry.partyPositions = players.map(p => ({
        id: p.id,
        name: p.name,
        x: p.x,
        y: p.y,
        hp: p.hp,
        hpMax: p.hpMax,
        waitingAtStairs: p.waitingAtStairs,
      }));
    }

    if (storeSnapshots) {
      if (state.turnCount % 5 === 1 || state.turnCount === 1) {
        logEntry.mapSnapshot = copyMapSnapshot(level);
      }
      logEntry.playerState = {
        hpMax: primary.hpMax,
        spellsMax: primary.spellsMax,
        experience: primary.experience,
        gold: primary.gold,
        armorClass: primary.armorClass,
        weaponClass: primary.weaponClass,
        strength: primary.strength,
        intelligence: primary.intelligence,
        wisdom: primary.wisdom,
        constitution: primary.constitution,
        dexterity: primary.dexterity,
        charisma: primary.charisma,
        weapon: primary.weapon,
        armor: primary.armor,
        shield: primary.shield,
        protectionTime: primary.protectionTime,
        dexCount: primary.dexCount,
        strCount: primary.strCount,
        hasteself: primary.hasteself,
        invisibility: primary.invisibility,
        fireResistance: primary.fireResistance,
        giantStr: primary.giantStr,
        heroism: primary.heroism,
        globe: primary.globe,
        blindCount: primary.blindCount,
        confuse: primary.confuse,
        halfDam: primary.halfDam,
        inventory: primary.inventory.map(i => i ? { ...i } : null),
      };
    }

    // Report progress on floor changes
    if (options?.onProgress) {
      const currentFloor = players[0].currentLevel;
      if (currentFloor !== lastReportedFloor) {
        lastReportedFloor = currentFloor;
        options.onProgress(currentFloor, TOTALLEVELS, state.turnCount);
      }
    }

    if (streaming) {
      pendingChunk.push(logEntry);
      // Flush chunk on floor change
      const currentFloor = players[0].currentLevel;
      if (currentFloor !== lastChunkFloor) {
        lastChunkFloor = currentFloor;
        options!.onChunk!(pendingChunk, false);
        pendingChunk = [];
      }
    } else {
      log.push(logEntry);
    }

    // Check if all dead
    if (!anyAlive()) {
      causeOfDeath = 'party wiped';
      break;
    }

    // Check if primary player died (for backward-compat causeOfDeath)
    if (players[0].hp <= 0 && !isPartyMode) {
      causeOfDeath = 'hit by a monster';
      break;
    }
  }

  if (!anyAlive() && causeOfDeath === 'unknown') {
    causeOfDeath = 'defeat';
  }

  // Aggregate results
  const totalGold = players.reduce((sum, p) => sum + p.gold, 0);
  const maxFloor = Math.max(...players.map(p => p.currentLevel));
  const allLoot = players.flatMap(p => p.inventory.filter(item => item !== null) as ItemInstance[]);

  const result: RunResult = {
    seed,
    floorsReached: maxFloor,
    turnsElapsed: state.turnCount,
    monstersKilled: state.killCount,
    goldCollected: totalGold,
    lootCollected: allLoot,
    causeOfDeath,
    log: streaming ? [] : log, // In streaming mode, entries were already flushed via onChunk
  };

  // Party breakdown
  if (isPartyMode) {
    result.partyResults = players.map((p, i) => ({
      id: p.id,
      name: p.name,
      finalLevel: p.level,
      monstersKilled: playerKills[i],
      goldCollected: p.gold,
      causeOfDeath: p.hp <= 0 ? 'killed' : 'survived',
      floorsReached: p.currentLevel,
    }));
  }

  // Flush remaining chunk in streaming mode
  if (streaming && pendingChunk.length > 0) {
    options!.onChunk!(pendingChunk, true, result);
  } else if (streaming) {
    options!.onChunk!([], true, result);
  }

  return result;
}

/** Place a player near a target position, avoiding occupied cells */
function placeNear(level: Level, cx: number, cy: number, players: PlayerState[], playerIdx: number): boolean {
  const occupied = new Set(players.filter((_, i) => i !== playerIdx && players[i].x >= 0).map(p => `${p.x},${p.y}`));
  // Search in expanding rings
  for (let r = 1; r <= 5; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue; // only ring edge
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || nx >= MAXX || ny < 0 || ny >= MAXY) continue;
        const cell = level.cells[nx][ny];
        if (cell.object !== ObjectType.OWALL && cell.object !== ObjectType.OPIT &&
            !cell.monster && !occupied.has(`${nx},${ny}`)) {
          players[playerIdx].x = nx;
          players[playerIdx].y = ny;
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Create initial player state.
 * If agentBaseStats is provided, uses those as the starting stats (from persistent agent).
 * All in-run stat gains are temporary and will be reset when the run ends.
 */
function createInitialPlayer(
  id: string, name: string, partyIndex: number,
  agentBaseStats?: AgentBaseStats, agentEquipment?: AgentEquipment,
): PlayerState {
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
    id,
    name,
    partyIndex,

    x: 0,
    y: 0,
    currentLevel: 1,

    waitingAtStairs: false,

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
        // Party mode: wait for everyone at the stairs
        if (state.players.length > 1) {
          state.player.waitingAtStairs = true;
          events.push(`${state.player.name} is waiting at the stairs...`);
          return { description: `${state.player.name} waits at stairs` };
        }

        // Solo mode: descend immediately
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
