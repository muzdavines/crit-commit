/**
 * Core types and constants for the Larn roguelike dungeon crawler.
 * Based on the classic "Caverns of Larn" C implementation.
 */

import { RNG } from './rng.js';

// ============================================================================
// DUNGEON DIMENSIONS
// ============================================================================

export const MAXX = 67; // dungeon width
export const MAXY = 17; // dungeon height
export const MAXLEVEL = 11; // levels 0-10 (dungeon proper)
export const MAXVLEVEL = 3; // levels 11-13 (volcano)
export const TOTALLEVELS = MAXLEVEL + MAXVLEVEL + 1; // 14 total (0-13)

// ============================================================================
// MONSTER CONSTANTS
// ============================================================================

export const MAXMONST = 56; // regular monsters (1-56)
export const MAXDEMON = 7; // demon lords (57-63), plus demon prince (64)

// ============================================================================
// INVENTORY & EQUIPMENT
// ============================================================================

export const MAXINVEN = 26; // a-z inventory slots

// ============================================================================
// SPELLS
// ============================================================================

export const SPNUM = 38; // number of spells

// ============================================================================
// POSITION
// ============================================================================

export interface Position {
  x: number;
  y: number;
}

// ============================================================================
// OBJECT TYPES (larncons.h: OALTAR through OPUDDLE)
// ============================================================================

export enum ObjectType {
  // Terrain and structures
  OALTAR = 1,
  OTHRONE = 2,
  OORB = 3,
  OPIT = 4,
  OSTAIRSUP = 5,
  OELEVATORUP = 6,
  OFOUNTAIN = 7,
  OSTATUE = 8,
  OTELEPORTER = 9,
  OSCHOOL = 10,
  OMIRROR = 11,
  ODNDSTORE = 12,
  OSTAIRSDOWN = 13,
  OELEVATORDOWN = 14,
  OBANK2 = 15,
  OBANK = 16,
  ODEADFOUNTAIN = 17,
  OGOLDPILE = 18,
  OOPENDOOR = 19,
  OCLOSEDDOOR = 20,
  OWALL = 21,

  // Special items
  OLARNEYE = 22,

  // Armor
  OPLATE = 23,
  OCHAIN = 24,
  OLEATHER = 25,

  // Weapons
  OSWORDofSLASHING = 26,
  OHAMMER = 27,
  OSWORD = 28,
  O2SWORD = 29,
  OSPEAR = 30,
  ODAGGER = 31,

  // Rings
  ORINGOFEXTRA = 32,
  OREGENRING = 33,
  OPROTRING = 34,
  OENERGYRING = 35,
  ODEXRING = 36,
  OSTRRING = 37,
  OCLEVERRING = 38,
  ODAMRING = 39,

  // Other equipment
  OBELT = 40,

  // Consumables
  OSCROLL = 41,
  OPOTION = 42,
  OBOOK = 43,
  OCHEST = 44,
  OAMULET = 45,

  // Quest items
  OORBOFDRAGON = 46,
  OSPIRITSCARAB = 47,
  OCUBEofUNDEAD = 48,
  ONOTHEFT = 49,

  // Gems
  ODIAMOND = 50,
  ORUBY = 51,
  OEMERALD = 52,
  OSAPPHIRE = 53,

  // Special locations
  OENTRANCE = 54,
  OVOLDOWN = 55,
  OVOLUP = 56,

  // More weapons
  OBATTLEAXE = 57,
  OLONGSWORD = 58,
  OHSWORD = 59,

  // Rings (continued)
  ORING = 60,
  OSTUDLEATHER = 61,
  OSPLINT = 62,
  OPLATEARMOR = 63,
  OSSPLATE = 64,

  // More weapons
  OLANCE = 65,

  // Traps
  OTRAPARROW = 66,
  OTRAPARROWIV = 67,

  // Armor (continued)
  OSHIELD = 68,

  // Special
  OHOME = 69,
  OMAXGOLD = 70,
  OKGOLD = 71,
  ODGOLD = 72,

  // More traps and special
  OIVDARTRAP = 73,
  ODARTRAP = 74,
  OTRAPDOOR = 75,
  OIVTRAPDOOR = 76,
  OTRADEPOST = 77,
  OIVTELETRAP = 78,
  ODEADTHRONE = 79,
  OANNIHILATION = 80,
  OTHRONE2 = 81,
  OLRS = 82,
  OCOOKIE = 83,
  OURN = 84,
  OBRASSLAMP = 85,
  OHANDofFEAR = 86,
  OSPHTAILSMAN = 87,
  OWWAND = 88,
  OPSTAFF = 89,

  // Legendary weapons
  OVORPAL = 90,
  OSLAYER = 91,

  // Armor (continued)
  OELVENCHAIN = 92,

  // Misc
  OPUDDLE = 93,

  // Dungeon shrine (grants temporary run buffs)
  OSHRINE = 94,

  // Pseudo-types for game logic
  OFLOOR = 0,
  OMONSTER = -1,
}

// ============================================================================
// MONSTER TYPES
// ============================================================================

export enum MonsterType {
  // Level 1
  BAT = 1,
  GNOME = 2,
  HOBGOBLIN = 3,
  JACKAL = 4,
  KOBOLD = 5,

  // Level 2
  ORC = 6,
  SNAKE = 7,
  CENTIPEDE = 8,
  JACULI = 9,
  TROGLODYTE = 10,
  ANT = 11,

  // Level 3
  EYE = 12,
  LEPRECHAUN = 13,
  NYMPH = 14,
  QUASIT = 15,
  RUSTMONSTER = 16,
  ZOMBIE = 17,

  // Level 4
  ASSASSINBUG = 18,
  BUGBEAR = 19,
  HELLHOUND = 20,
  ICELIZARD = 21,
  CENTAUR = 22,

  // Level 5
  TROLL = 23,
  YETI = 24,
  WHITEDRAGON = 25,
  ELF = 26,
  CUBE = 27,

  // Level 6
  METAMORPH = 28,
  VORTEX = 29,
  ZILLER = 30,
  VIOLETFUNGI = 31,
  WRAITH = 32,
  FORVALAKA = 33,

  // Level 7
  LAMANOBE = 34,
  OSEQUIP = 35,
  ROTHE = 36,
  XORN = 37,
  VAMPIRE = 38,
  INVISIBLESTALKER = 39,

  // Level 8
  POLTERGEIST = 40,
  DISENCHANTRESS = 41,
  SHAMBLINGMOUND = 42,
  YELLOWMOLD = 43,
  UMBERHULK = 44,

  // Level 9
  GNOMEKING = 45,
  MIMIC = 46,
  WATERLORD = 47,
  BRONZEDRAGON = 48,
  GREENDRAGON = 49,
  PURPLEWORM = 50,
  XVART = 51,

  // Level 10
  SPIRITNAGA = 52,
  SILVERDRAGON = 53,
  PLATINUMDRAGON = 54,
  GREENURCHIN = 55,
  REDDRAGON = 56,

  // Demon lords and prince
  DEMONLORD = 57,
  DEMONPRINCE = 64,
}

// ============================================================================
// SPELL IDS (38 spells)
// ============================================================================

export enum SpellId {
  // Group 1: Low-level utility
  PROTECTION = 0,
  MAGICMISSILE = 1,
  DEXTERITY = 2,
  SLEEP = 3,
  CHARMMONSTER = 4,
  SONICSPEAR = 5,

  // Group 2: Utility and healing
  WEB = 6,
  STRENGTH = 7,
  ENLIGHTENMENT = 8,
  HEALING = 9,
  CUREBLINDNESS = 10,
  CREATEMONSTER = 11,
  PHANTASMALFORCES = 12,
  INVISIBILITY = 13,

  // Group 3: Offensive spells
  FIREBALL = 14,
  COLD = 15,
  POLYMORPH = 16,
  CANCELLATION = 17,
  HASTESELF = 18,
  CLOUDKILL = 19,
  VAPORIZEROCK = 20,

  // Group 4: High-level offensive
  DEHYDRATION = 21,
  LIGHTNING = 22,
  DRAINLIFE = 23,
  INVULNERABILITY = 24,
  FLOOD = 25,
  FINGEROFHDEATH = 26,

  // Group 5: Control and summon
  SCAREMONSTER = 27,
  HOLDMONSTER = 28,
  TIMESTOP = 29,
  TELEPORTAWAY = 30,
  MAGICFIRE = 31,

  // Group 6: Ultimate spells
  SPHEREOFANNIHILATION = 32,
  GENOCIDE = 33,
  SUMMONDEMON = 34,
  WALKTHROUGHWALLS = 35,
  ALTERREALITY = 36,
  PERMANENCE = 37,
}

// ============================================================================
// SPECIAL ATTACKS (monster attack types)
// ============================================================================

export enum SpecialAttack {
  NONE = 0,
  STUN = 2,
  STEAL = 4,
  DRAIN = 6,
  SWALLOW = 7,
  CHARM = 8,
  PETRIFY = 9,
  CONFUSE = 10,
  BLIND = 11,
  HALLUCINATE = 12,
  COLDBREATH = 14,
  FIREBREATH = 15,
  POISONGAS = 16,
}

// ============================================================================
// EQUIPMENT SLOTS
// ============================================================================

export enum EquipSlot {
  WEAPON = 0,
  ARMOR = 1,
  SHIELD = 2,
  RING_LEFT = 3,
  RING_RIGHT = 4,
  AMULET = 5,
}

// ============================================================================
// MONSTER DEFINITION (static data)
// ============================================================================

export interface MonsterDef {
  type: MonsterType;
  name: string;
  level: number;
  armorClass: number;
  damage: number; // base damage die result
  attack: SpecialAttack; // special attack type
  intelligence: number; // 3-28 (affects behavior)
  gold: number; // gold to drop on death
  hitpoints: number; // max hp
  experience: number; // exp on kill
  stealth?: boolean; // true for ROTHE, POLTERGEIST, VAMPIRE
  halfSpeed?: boolean; // true for TROGLODYTE, HOBGOBLIN, METAMORPH, XVART, INVISIBLESTALKER, ICELIZARD
}

// ============================================================================
// MONSTER INSTANCE (live in dungeon)
// ============================================================================

export interface MonsterInstance {
  def: MonsterDef;
  hp: number; // current hit points
  x: number;
  y: number;
  awake: boolean; // stealth monsters: false until detected
}

// ============================================================================
// ITEM DEFINITION
// ============================================================================

export interface ItemDef {
  type: ObjectType;
  name: string;
  value?: number; // base gold value
}

// ============================================================================
// ITEM INSTANCE (in world or inventory)
// ============================================================================

export interface ItemInstance {
  type: ObjectType;
  enchantment: number; // +N modifier (can be negative for cursed items)
}

// ============================================================================
// DUNGEON CELL
// ============================================================================

export interface Cell {
  object: ObjectType; // what's on the floor (wall, floor, stairs, etc.)
  objectArg: number; // argument/enchantment for the object (e.g., trap type)
  monster: MonsterInstance | null; // monster on this cell, if any
  item: ItemInstance | null; // item on this cell, if any
  known: boolean; // has player seen this cell
}

// ============================================================================
// DUNGEON LEVEL
// ============================================================================

export interface Level {
  cells: Cell[][];
  levelNumber: number; // 0-13
  visited: boolean;
  seed?: number; // for regeneration
}

// ============================================================================
// SPHERE OF ANNIHILATION (animated special object)
// ============================================================================

export interface SphereInstance {
  x: number;
  y: number;
  level: number;
  direction: number; // 0-7 (8 compass directions)
  lifetime: number; // turns remaining before dissipation
}

// ============================================================================
// PLAYER CHARACTER STATE
// ============================================================================

export interface PlayerState {
  // Identity (for party mode)
  id: string;           // agent ID or 'player-0' default
  name: string;         // display name
  partyIndex: number;   // 0-based position in party

  // Position
  x: number;
  y: number;
  currentLevel: number; // 0-13

  // Party sync
  waitingAtStairs: boolean; // true when this player wants to descend but waiting for party

  // Base stats (1-18 typical range)
  strength: number;
  intelligence: number;
  wisdom: number;
  constitution: number;
  dexterity: number;
  charisma: number;

  // Derived combat stats
  hp: number;
  hpMax: number;
  spells: number; // current mana
  spellsMax: number;

  // Progression
  experience: number;
  level: number; // character level (1-100)
  gold: number;

  // Computed armor values (from equipment and effects)
  armorClass: number;
  weaponClass: number;

  // Equipment
  weapon: ItemInstance | null;
  armor: ItemInstance | null;
  shield: ItemInstance | null;

  // Inventory (26 slots: a-z)
  inventory: (ItemInstance | null)[];

  // Status effect timers (0 = inactive)
  protectionTime: number;
  dexCount: number;
  strCount: number;
  blindCount: number;
  confuse: number;
  invisibility: number;
  hasteself: number;
  scaremonst: number;
  holdmonst: number;
  fireResistance: number;
  cancellation: number;
  giantStr: number;
  heroism: number;
  globe: number; // invulnerability
  halfDam: number; // take 50% damage
  itching: number;
  clumsiness: number;
  timeStop: number;
  seeinvisible: number;

  // Spell knowledge
  spellKnowledge: boolean[]; // 38 entries

  // Regeneration counters
  regenCounter: number;
  energyCounter: number;
}

// ============================================================================
// GAME STATE
// ============================================================================

export interface GameState {
  seed: number; // initial seed for reproducibility
  levels: (Level | null)[]; // 14 levels (index 0-13)

  /** The currently active player (swapped each sub-turn in party mode).
   *  Always points to the same object as players[activePlayerIdx]. */
  player: PlayerState;
  /** All party members. Length 1 for solo, 2-3 for party runs. */
  players: PlayerState[];
  /** Index into players[] for the currently acting player. */
  activePlayerIdx: number;

  turnCount: number;
  rng: RNG;

  // Active spheres of annihilation
  spheres: SphereInstance[];

  // Run statistics (aggregate across party)
  killCount: number;
}

// ============================================================================
// TURN LOG ENTRY (for replay/visualization)
// ============================================================================

export interface TurnLogEntry {
  turn: number;
  /** Primary player position (players[0] for backward compat) */
  playerPos: Position;
  playerHP: number;
  playerMana: number;
  playerLevel: number;
  currentFloor: number;
  action: string; // human-readable action description
  events: string[]; // combat results, pickups, etc.
  mapSnapshot?: any[][]; // optional full map state (uses any for lightweight snapshots)
  playerState?: Record<string, any>; // optional full player stats for HUD rendering

  /** Party mode: positions of ALL players on this turn (for rendering multiple characters) */
  partyPositions?: Array<{ id: string; name: string; x: number; y: number; hp: number; hpMax: number; waitingAtStairs: boolean }>;
  /** Which player acted this sub-turn (undefined = solo mode / round summary) */
  actingPlayerId?: string;
}

// ============================================================================
// RUN RESULT (complete game outcome)
// ============================================================================

export interface RunResult {
  seed: number;
  floorsReached: number;
  turnsElapsed: number;
  monstersKilled: number;
  goldCollected: number;
  lootCollected: ItemInstance[];
  causeOfDeath: string;
  log: TurnLogEntry[];

  /** Party mode: per-player breakdown */
  partyResults?: Array<{
    id: string;
    name: string;
    finalLevel: number;
    monstersKilled: number;
    goldCollected: number;
    causeOfDeath: string;
    floorsReached: number;
  }>;
}

// ============================================================================
// TOWN STATE (persistent hub)
// ============================================================================

export enum AgentStatus {
  IDLE = 'idle',
  IN_DUNGEON = 'in_dungeon',
  RECOVERING = 'recovering',
  DEAD = 'dead',
}

export interface AgentBaseStats {
  hp: number;
  hpMax: number;
  spells: number;
  spellsMax: number;
  strength: number;
  intelligence: number;
  wisdom: number;
  constitution: number;
  dexterity: number;
  charisma: number;
  level?: number;
  experience?: number;
}

export interface AgentRecord {
  id: string;
  name: string;
  class: string;                 // Warrior, Mage, Scout, etc.
  level: number;
  experience: number;
  totalGoldEarned: number;
  monstersKilled: number;
  runsCompleted: number;
  deepestFloor: number;
  status: AgentStatus;
  equipment: {
    weapon: ItemInstance | null;
    armor: ItemInstance | null;
    shield: ItemInstance | null;
    ring: ItemInstance | null;
  };
  inventory: (ItemInstance | null)[];
  lastRunTime: number;
  runHistory: RunHistoryEntry[];
  /** Base stats that persist between runs (only changed by meta-game progression) */
  baseStats: AgentBaseStats;
  /** Pending story encounter waiting for player to resolve (null if none) */
  pendingEncounter?: StoryEncounter | null;
  /** Log of past encounter choices — kept to last 15 for Claude context */
  encounterLog: EncounterLogEntry[];
}

// ============================================================================
// STORY ENCOUNTERS (choose-your-own-adventure events between runs)
// ============================================================================

/** A choice the player can make during a story encounter */
export interface EncounterChoice {
  id: string;
  label: string;           // e.g. "Fight the beast", "Bargain with it", "Flee"
  approach: 'brave' | 'cautious' | 'clever' | 'charismatic';
  /** Stat check: if present, success depends on agent stat vs difficulty */
  skillCheck?: { stat: 'strength' | 'intelligence' | 'wisdom' | 'dexterity' | 'charisma'; difficulty: number };
  /** Outcomes for success and failure (failure only used if skillCheck present) */
  successOutcome: EncounterOutcome;
  failureOutcome?: EncounterOutcome;
}

/** Mechanical effect of a choice */
export interface EncounterOutcome {
  text: string;            // narrative result text
  gold?: number;           // + or - gold to treasury
  xp?: number;             // + XP to agent
  hpBonus?: number;        // permanent base stat change
  manaBonus?: number;
  statBonus?: { stat: 'strength' | 'intelligence' | 'wisdom' | 'constitution' | 'dexterity' | 'charisma'; amount: number };
  /** Named NPC or faction introduced — stored for future callbacks */
  introduces?: string;
  /** Unlock a quest ID */
  unlocksQuest?: string;
  /** A curse or blessing tag that affects next run */
  runModifier?: { type: 'blessing' | 'curse'; name: string; description: string };
}

/** A pending encounter waiting for the player to resolve */
export interface StoryEncounter {
  id: string;
  title: string;
  storyText: string;       // 3-5 sentence narrative
  choices: EncounterChoice[];
  /** Context that generated this encounter */
  seed: EncounterSeed;
  /** Set once the player makes a choice */
  chosenId?: string;
  resolvedText?: string;
}

/** Compact context used to generate encounters */
export interface EncounterSeed {
  floorReached: number;
  monstersKilled: number;
  goldCollected: number;
  causeOfDeath: string;
  agentLevel: number;
  agentClass: string;
  /** Notable items found during the run */
  notableLoot?: string[];
}

/** Compressed log of a past encounter for narrative continuity */
export interface EncounterLogEntry {
  id: string;
  title: string;
  /** 1-2 sentence summary of what happened */
  summary: string;
  choiceApproach: 'brave' | 'cautious' | 'clever' | 'charismatic';
  /** Named NPCs or factions introduced */
  npcsIntroduced: string[];
  /** Any active run modifiers from this encounter */
  runModifier?: { type: 'blessing' | 'curse'; name: string };
  timestamp: number;
}

// ============================================================================

export interface RunHistoryEntry {
  seed: number;
  floorsReached: number;
  turnsElapsed: number;
  monstersKilled: number;
  goldCollected: number;
  causeOfDeath: string;
  timestamp: number;
}

export enum UpgradeId {
  BLACKSMITH = 'blacksmith',
  APOTHECARY = 'apothecary',
  TRAINING_GROUNDS = 'training_grounds',
  WATCHTOWER = 'watchtower',
  LIBRARY = 'library',
  TAVERN_EXPANSION = 'tavern_expansion',
  TREASURY_VAULT = 'treasury_vault',
  SHRINE = 'shrine',
}

export interface VillageUpgrade {
  id: UpgradeId;
  name: string;
  description: string;
  benefit: string;
  maxLevel: number;
  currentLevel: number;
  baseCost: number;            // cost multiplied by (currentLevel + 1)
}

export interface TavernQuest {
  id: string;
  title: string;
  description: string;
  reward: number;
  requiredFloor: number;
  /** For kill quests: number of kills needed. For explore: floor to reach. */
  target?: number;
  assignedAgent?: string;
  completed: boolean;
  type: 'kill' | 'collect' | 'explore' | 'boss';
}

export interface TownState {
  version: number;              // schema version for migrations
  treasury: number;
  townLevel: number;
  agents: AgentRecord[];
  upgrades: VillageUpgrade[];
  quests: TavernQuest[];
  hallOfRecords: {
    totalRuns: number;
    totalKills: number;
    totalGold: number;
    bestRun: RunHistoryEntry | null;
    deathLog: { agentName: string; cause: string; floor: number; timestamp: number }[];
  };
  shopInventory: { type: ObjectType; enchantment: number; price: number; stock: number; maxStock: number }[];
  lastSaved: number;
}
