/**
 * Town state management — persistence via filesystem (through API server).
 * Falls back to localStorage if the API is unavailable.
 *
 * Pattern:
 *  - Initial load is async (fetchTownState) — must be awaited at page boot
 *  - After that, loadTownState() returns the cached in-memory state (sync)
 *  - saveTownState() writes to both the API (fire-and-forget) and localStorage (backup)
 */

import {
  TownState, AgentRecord, AgentStatus, AgentBaseStats, VillageUpgrade, UpgradeId,
  TavernQuest, ObjectType, RunHistoryEntry,
} from '../../engine/types.js';
import { DND_STORE_ITEMS } from '../../data/items.js';
import { generateEncounter } from './encounter-engine.js';

const STORAGE_KEY = 'larn:townState';  // localStorage fallback key
const API_URL = '/api/town';
const CURRENT_VERSION = 1;

/** Cached in-memory state — populated by fetchTownState() */
let _cached: TownState | null = null;

// ============================================================================
// DEFAULT STATE FACTORY
// ============================================================================

function createDefaultUpgrades(): VillageUpgrade[] {
  return [
    {
      id: UpgradeId.BLACKSMITH,
      name: 'Blacksmith',
      description: 'A forge for improving weapons and armor.',
      benefit: 'Each level gives agents +1 starting weapon enchantment.',
      maxLevel: 5,
      currentLevel: 0,
      baseCost: 500,
    },
    {
      id: UpgradeId.APOTHECARY,
      name: 'Apothecary',
      description: 'Brews potions for your agents.',
      benefit: 'Each level gives agents 1 free healing potion per run.',
      maxLevel: 5,
      currentLevel: 0,
      baseCost: 300,
    },
    {
      id: UpgradeId.TRAINING_GROUNDS,
      name: 'Training Grounds',
      description: 'Where agents spar and grow stronger.',
      benefit: 'Each level gives agents +5 starting HP.',
      maxLevel: 5,
      currentLevel: 0,
      baseCost: 400,
    },
    {
      id: UpgradeId.WATCHTOWER,
      name: 'Watchtower',
      description: 'Scouts the dungeon before entry.',
      benefit: 'Each level reveals more of floor 1 at run start.',
      maxLevel: 3,
      currentLevel: 0,
      baseCost: 600,
    },
    {
      id: UpgradeId.LIBRARY,
      name: 'Library',
      description: 'Ancient tomes of forgotten spells.',
      benefit: 'Each level gives agents +1 known spell.',
      maxLevel: 5,
      currentLevel: 0,
      baseCost: 800,
    },
    {
      id: UpgradeId.TAVERN_EXPANSION,
      name: 'Tavern Expansion',
      description: 'More room means more adventurers and quests.',
      benefit: 'Each level adds 1 quest slot to the board.',
      maxLevel: 3,
      currentLevel: 0,
      baseCost: 1000,
    },
    {
      id: UpgradeId.TREASURY_VAULT,
      name: 'Treasury Vault',
      description: 'Reinforced vault protects your gold.',
      benefit: 'Each level increases gold earned from runs by 10%.',
      maxLevel: 5,
      currentLevel: 0,
      baseCost: 750,
    },
    {
      id: UpgradeId.SHRINE,
      name: 'Shrine of Larn',
      description: 'A holy site that blesses your agents.',
      benefit: 'Each level gives agents +1 to a random stat.',
      maxLevel: 5,
      currentLevel: 0,
      baseCost: 1200,
    },
  ];
}

function createDefaultQuests(): TavernQuest[] {
  return [
    {
      id: 'q1',
      title: 'Clear the Kobold Den',
      description: 'Kobolds have infested the upper caves. Kill 5 of them.',
      reward: 100,
      requiredFloor: 1,
      target: 5,
      completed: false,
      type: 'kill',
    },
    {
      id: 'q2',
      title: 'Retrieve the Lost Scroll',
      description: 'A scholar lost a scroll of enlightenment on floor 3. Reach floor 3 to retrieve it.',
      reward: 250,
      requiredFloor: 3,
      target: 3,
      completed: false,
      type: 'collect',
    },
    {
      id: 'q3',
      title: 'Map the Deep Caves',
      description: 'Reach floor 5 of the dungeon.',
      reward: 500,
      requiredFloor: 5,
      target: 5,
      completed: false,
      type: 'explore',
    },
  ];
}

function createDefaultShopInventory() {
  return DND_STORE_ITEMS
    .filter(si => si.available > 0)
    .map(si => ({
      type: si.objType as ObjectType,
      enchantment: si.arg,
      price: si.cost * 10,
      stock: si.available,
      maxStock: si.available,
    }));
}

/**
 * Restock the shop — each item has a chance to regain 1 stock, up to maxStock.
 * Called after each dungeon run (adventurers bring trade to town).
 */
function restockShop(state: TownState): void {
  for (const item of state.shopInventory) {
    const max = (item as any).maxStock ?? item.stock;
    if (item.stock < max) {
      // 50% chance to restock each depleted item per run
      if (Math.random() < 0.5) {
        item.stock = Math.min(item.stock + 1, max);
      }
    }
  }
}

function defaultBaseStats(): AgentBaseStats {
  return {
    hp: 10,
    hpMax: 10,
    spells: 30,
    spellsMax: 30,
    strength: 12,
    intelligence: 12,
    wisdom: 12,
    constitution: 12,
    dexterity: 12,
    charisma: 12,
  };
}

function createStarterAgents(): AgentRecord[] {
  return [
    {
      id: 'agent-01',
      name: 'Thorin',
      class: 'Warrior',
      level: 1,
      experience: 0,
      totalGoldEarned: 0,
      monstersKilled: 0,
      runsCompleted: 0,
      deepestFloor: 0,
      status: AgentStatus.IDLE,
      equipment: { weapon: null, armor: null, shield: null, ring: null },
      inventory: new Array(26).fill(null),
      lastRunTime: 0,
      runHistory: [],
      baseStats: defaultBaseStats(),
      encounterLog: [],
    },
    {
      id: 'agent-02',
      name: 'Elara',
      class: 'Scout',
      level: 1,
      experience: 0,
      totalGoldEarned: 0,
      monstersKilled: 0,
      runsCompleted: 0,
      deepestFloor: 0,
      status: AgentStatus.IDLE,
      equipment: { weapon: null, armor: null, shield: null, ring: null },
      inventory: new Array(26).fill(null),
      lastRunTime: 0,
      runHistory: [],
      baseStats: defaultBaseStats(),
      encounterLog: [],
    },
    {
      id: 'agent-03',
      name: 'Grimshaw',
      class: 'Mage',
      level: 1,
      experience: 0,
      totalGoldEarned: 0,
      monstersKilled: 0,
      runsCompleted: 0,
      deepestFloor: 0,
      status: AgentStatus.IDLE,
      equipment: { weapon: null, armor: null, shield: null, ring: null },
      inventory: new Array(26).fill(null),
      lastRunTime: 0,
      runHistory: [],
      baseStats: defaultBaseStats(),
      encounterLog: [],
    },
  ];
}

export function createDefaultTownState(): TownState {
  return {
    version: CURRENT_VERSION,
    treasury: 200,
    townLevel: 1,
    agents: createStarterAgents(),
    upgrades: createDefaultUpgrades(),
    quests: createDefaultQuests(),
    hallOfRecords: {
      totalRuns: 0,
      totalKills: 0,
      totalGold: 0,
      bestRun: null,
      deathLog: [],
    },
    shopInventory: createDefaultShopInventory(),
    lastSaved: Date.now(),
  };
}

// ============================================================================
// MIGRATION / RECOVERY
// ============================================================================

function migrateAndRecover(state: TownState): TownState {
  // Auto-migrate agents: add baseStats/ring if missing (pre-v2 saves)
  for (const agent of state.agents) {
    if (!agent.baseStats) {
      agent.baseStats = defaultBaseStats();
    }
    // Add ring slot if missing (pre-ring saves)
    if (agent.equipment && !('ring' in agent.equipment)) {
      (agent.equipment as any).ring = null;
    }
    // Add encounter log if missing
    if (!agent.encounterLog) {
      agent.encounterLog = [];
    }
  }

  // Add maxStock to shop items if missing (pre-restock saves)
  for (const item of state.shopInventory) {
    if (!(item as any).maxStock) {
      const original = DND_STORE_ITEMS.find(si => si.objType === item.type && si.arg === item.enchantment);
      item.maxStock = original?.available ?? Math.max(item.stock, 1);
    }
  }

  // Auto-recover agents: RECOVERING → IDLE after some time,
  // and IN_DUNGEON → IDLE if stuck (page refresh, etc.)
  const now = Date.now();
  for (const agent of state.agents) {
    if (agent.status === AgentStatus.RECOVERING) {
      if (now - agent.lastRunTime > 30_000) {
        agent.status = AgentStatus.IDLE;
      }
    } else if (agent.status === AgentStatus.IN_DUNGEON) {
      const onDungeonPage = typeof window !== 'undefined'
        && window.location.search.includes(`agent=${agent.id}`);
      if (!onDungeonPage) {
        agent.status = AgentStatus.IDLE;
      }
    }
  }

  return state;
}

function parseState(raw: string | null): TownState {
  if (!raw || raw === 'null') return createDefaultTownState();
  try {
    const state = JSON.parse(raw) as TownState;
    if (state.version !== CURRENT_VERSION) {
      return createDefaultTownState();
    }
    return migrateAndRecover(state);
  } catch {
    return createDefaultTownState();
  }
}

// ============================================================================
// PERSISTENCE — async initial load, sync after that
// ============================================================================

/**
 * Fetch town state from the API server (or fall back to localStorage).
 * MUST be called once at page boot before any loadTownState() calls.
 */
export async function fetchTownState(): Promise<TownState> {
  try {
    const res = await fetch(API_URL);
    if (res.ok) {
      const raw = await res.text();
      const state = parseState(raw);
      _cached = state;

      // Also migrate any old localStorage data to file on first load
      const oldLocal = localStorage.getItem(STORAGE_KEY);
      if (oldLocal && (!raw || raw === 'null')) {
        // Migrate from localStorage to file
        const localState = parseState(oldLocal);
        _cached = localState;
        saveTownState(localState);
        localStorage.removeItem(STORAGE_KEY);
      }

      return _cached;
    }
  } catch {
    // API not available — fall back to localStorage
  }

  // Fallback: localStorage
  const raw = localStorage.getItem(STORAGE_KEY);
  _cached = parseState(raw);
  return _cached;
}

/**
 * Get town state synchronously from the in-memory cache.
 * If fetchTownState() hasn't been called yet, falls back to localStorage.
 */
export function loadTownState(): TownState {
  if (_cached) return _cached;

  // Fallback for code that runs before fetchTownState() completes
  const raw = localStorage.getItem(STORAGE_KEY);
  _cached = parseState(raw);
  return _cached;
}

/**
 * Save town state to the API server (fire-and-forget) and localStorage backup.
 */
export function saveTownState(state: TownState): void {
  state.lastSaved = Date.now();
  _cached = state;

  const json = JSON.stringify(state);

  // Fire-and-forget POST to API
  fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: json,
  }).catch(() => {
    // API unavailable — localStorage is the backup
  });

  // Always keep localStorage as a fallback
  try {
    localStorage.setItem(STORAGE_KEY, json);
  } catch {
    // localStorage full or unavailable
  }
}

/**
 * Reset town state (delete save, return fresh defaults).
 */
export function resetTownState(): TownState {
  const fresh = createDefaultTownState();
  _cached = fresh;

  // Delete from API
  fetch(API_URL, { method: 'DELETE' }).catch(() => {});

  // Delete from localStorage
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}

  saveTownState(fresh);
  return fresh;
}

// ============================================================================
// STATE MUTATIONS
// ============================================================================

/**
 * Record a completed dungeon run for an agent.
 */
export function recordRunResult(
  state: TownState,
  agentId: string,
  result: RunHistoryEntry,
): void {
  const agent = state.agents.find(a => a.id === agentId);
  if (!agent) return;

  agent.runsCompleted = (agent.runsCompleted ?? 0) + 1;
  agent.monstersKilled = (agent.monstersKilled ?? 0) + result.monstersKilled;
  agent.totalGoldEarned = (agent.totalGoldEarned ?? 0) + result.goldCollected;
  agent.deepestFloor = Math.max(agent.deepestFloor ?? 0, result.floorsReached);
  agent.lastRunTime = result.timestamp;
  if (!agent.runHistory) agent.runHistory = [];
  agent.runHistory.push(result);
  agent.status = result.causeOfDeath === 'victory' ? AgentStatus.IDLE : AgentStatus.RECOVERING;

  // Update treasury
  state.treasury += result.goldCollected;

  // Update hall of records
  state.hallOfRecords.totalRuns++;
  state.hallOfRecords.totalKills += result.monstersKilled;
  state.hallOfRecords.totalGold += result.goldCollected;

  if (!state.hallOfRecords.bestRun || result.floorsReached > state.hallOfRecords.bestRun.floorsReached) {
    state.hallOfRecords.bestRun = result;
  }

  if (result.causeOfDeath !== 'victory') {
    state.hallOfRecords.deathLog.push({
      agentName: agent.name,
      cause: result.causeOfDeath,
      floor: result.floorsReached,
      timestamp: result.timestamp,
    });
  }

  // Check quest completion for assigned quests
  for (const quest of state.quests) {
    if (quest.completed || quest.assignedAgent !== agentId) continue;

    let completed = false;
    switch (quest.type) {
      case 'kill':
        // Kill quests: check if this run's kills meet the target
        completed = result.monstersKilled >= (quest.target ?? 5);
        break;
      case 'collect':
      case 'explore':
        // Explore/collect quests: check if agent reached the required floor
        completed = result.floorsReached >= (quest.target ?? quest.requiredFloor);
        break;
      case 'boss':
        // Boss quests: must reach the required floor (boss is on that floor)
        completed = result.floorsReached >= quest.requiredFloor && result.causeOfDeath === 'victory';
        break;
    }

    if (completed) {
      quest.completed = true;
      state.treasury += quest.reward;
      // Award XP to the agent who completed it
      agent.experience += Math.floor(quest.reward / 2);
    }
  }

  // Generate a story encounter from the run results
  const encounterSeed = {
    floorReached: result.floorsReached,
    monstersKilled: result.monstersKilled,
    goldCollected: result.goldCollected,
    causeOfDeath: result.causeOfDeath,
    agentLevel: agent.level,
    agentClass: agent.class,
  };
  const encounter = generateEncounter(encounterSeed, agent);
  if (encounter) {
    agent.pendingEncounter = encounter;
  }

  // Restock the shop — adventurers bring trade to town
  restockShop(state);

  // Check town level up (every 1000 total gold)
  state.townLevel = Math.max(1, Math.floor(state.hallOfRecords.totalGold / 1000) + 1);

  saveTownState(state);
}

/**
 * Purchase a village upgrade.
 */
export function purchaseUpgrade(state: TownState, upgradeId: UpgradeId): string | null {
  const upgrade = state.upgrades.find(u => u.id === upgradeId);
  if (!upgrade) return 'Upgrade not found';
  if (upgrade.currentLevel >= upgrade.maxLevel) return 'Already at max level';

  const cost = upgrade.baseCost * (upgrade.currentLevel + 1);
  if (state.treasury < cost) return `Not enough gold (need ${cost})`;

  state.treasury -= cost;
  upgrade.currentLevel++;
  saveTownState(state);
  return null; // success
}

/**
 * Buy an item from the shop for an agent.
 */
export function buyShopItem(
  state: TownState,
  agentId: string,
  shopIndex: number,
): string | null {
  const agent = state.agents.find(a => a.id === agentId);
  if (!agent) return 'Agent not found';

  const shopItem = state.shopInventory[shopIndex];
  if (!shopItem) return 'Item not found';
  if (shopItem.stock <= 0) return 'Out of stock';
  if (state.treasury < shopItem.price) return `Not enough gold (need ${shopItem.price})`;

  // Find empty inventory slot
  const emptySlot = agent.inventory.findIndex(i => !i);
  if (emptySlot === -1) return 'Agent inventory full';

  agent.inventory[emptySlot] = { type: shopItem.type, enchantment: shopItem.enchantment };
  state.treasury -= shopItem.price;
  shopItem.stock--;
  saveTownState(state);
  return null;
}
