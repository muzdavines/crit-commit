/**
 * Town state management — persistence via localStorage.
 * Handles loading, saving, and initializing the town hub state.
 */

import {
  TownState, AgentRecord, AgentStatus, VillageUpgrade, UpgradeId,
  TavernQuest, ObjectType, RunHistoryEntry,
} from '../../engine/types.js';
import { DND_STORE_ITEMS } from '../../data/items.js';

const STORAGE_KEY = 'larn:townState';
const CURRENT_VERSION = 1;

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
      completed: false,
      type: 'kill',
    },
    {
      id: 'q2',
      title: 'Retrieve the Lost Scroll',
      description: 'A scholar lost a scroll of enlightenment on floor 3.',
      reward: 250,
      requiredFloor: 3,
      completed: false,
      type: 'collect',
    },
    {
      id: 'q3',
      title: 'Map the Deep Caves',
      description: 'Explore at least 80% of floor 5.',
      reward: 500,
      requiredFloor: 5,
      completed: false,
      type: 'explore',
    },
  ];
}

function createDefaultShopInventory() {
  // Pull from DND store data, marking each with price and stock
  return DND_STORE_ITEMS
    .filter(si => si.available > 0)
    .map(si => ({
      type: si.objType as ObjectType,
      enchantment: si.arg,
      price: si.cost * 10,
      stock: si.available,
    }));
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
      equipment: { weapon: null, armor: null, shield: null },
      inventory: new Array(26).fill(null),
      lastRunTime: 0,
      runHistory: [],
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
      equipment: { weapon: null, armor: null, shield: null },
      inventory: new Array(26).fill(null),
      lastRunTime: 0,
      runHistory: [],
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
      equipment: { weapon: null, armor: null, shield: null },
      inventory: new Array(26).fill(null),
      lastRunTime: 0,
      runHistory: [],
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
// PERSISTENCE
// ============================================================================

export function loadTownState(): TownState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultTownState();
    const state = JSON.parse(raw) as TownState;
    if (state.version !== CURRENT_VERSION) {
      // Future: migration logic here
      return createDefaultTownState();
    }
    // Auto-recover agents: RECOVERING → IDLE after some time,
    // and IN_DUNGEON → IDLE if stuck (page refresh, etc.)
    const now = Date.now();
    for (const agent of state.agents) {
      if (agent.status === AgentStatus.RECOVERING) {
        // Recover after 30 seconds (short for gameplay purposes)
        if (now - agent.lastRunTime > 30_000) {
          agent.status = AgentStatus.IDLE;
        }
      } else if (agent.status === AgentStatus.IN_DUNGEON) {
        // If not currently on the dungeon page, they're stuck — reset them.
        // Check: are we on the dungeon page with this agent?
        const onDungeonPage = typeof window !== 'undefined'
          && window.location.search.includes(`agent=${agent.id}`);
        if (!onDungeonPage) {
          agent.status = AgentStatus.IDLE;
        }
      }
    }
    return state;
  } catch {
    return createDefaultTownState();
  }
}

export function saveTownState(state: TownState): void {
  state.lastSaved = Date.now();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetTownState(): TownState {
  localStorage.removeItem(STORAGE_KEY);
  return createDefaultTownState();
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

  agent.runsCompleted++;
  agent.monstersKilled += result.monstersKilled;
  agent.totalGoldEarned += result.goldCollected;
  agent.deepestFloor = Math.max(agent.deepestFloor, result.floorsReached);
  agent.lastRunTime = result.timestamp;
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
