import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import {
  AbilityEffect,
  BoardMinion,
  CCGCard,
  CrewMember,
  Department,
  EquippedWeapon,
  HeroPower,
  Keyword,
  MatchLogEntry,
  MatchLogKind,
  MatchState,
  MatchStatus,
  OutcomeBand,
  PlayerSide,
  EnemyArchetype,
  BattleOutcome,
} from '../types.js';
import { resolveChoice } from './resolve-outcome.js';

// ── Constants ─────────────────────────────────────────

export const STARTING_HULL = 30;
export const HAND_SIZE_MAX = 10;
export const BOARD_SIZE_MAX = 7;
export const MANA_MAX = 10;
export const STARTING_HAND_SIZE = 3;

// ── Deck + hero-power loading ─────────────────────────

interface CardDBFile {
  version: number;
  notes: string;
  cards: Record<string, CCGCard>;
  decks: Record<string, string[]>;
}

interface EnemyDBFile {
  version: number;
  notes: string;
  cards: Record<string, CCGCard>;
  archetypes: Record<string, EnemyArchetype>;
}

interface HeroPowerDBFile {
  version: number;
  notes: string;
  powers: Record<string, HeroPower>;
  enemyPowers: Record<string, HeroPower>;
}

let cardDB: Record<string, CCGCard> | null = null;
let playerDeckLists: Record<string, string[]> | null = null;
let enemyDeckLists: Record<string, EnemyArchetype> | null = null;
let heroPowerDB: Record<string, HeroPower> | null = null;

function loadAll(): void {
  if (cardDB && playerDeckLists && enemyDeckLists && heroPowerDB) return;
  const thisFile = fileURLToPath(import.meta.url);
  const dataDir = path.join(path.dirname(thisFile), '..', 'data');

  try {
    const decksFile = JSON.parse(fs.readFileSync(path.join(dataDir, 'battle-decks.json'), 'utf-8')) as CardDBFile;
    const enemyFile = JSON.parse(fs.readFileSync(path.join(dataDir, 'enemy-decks.json'), 'utf-8')) as EnemyDBFile;
    const powersFile = JSON.parse(fs.readFileSync(path.join(dataDir, 'hero-powers.json'), 'utf-8')) as HeroPowerDBFile;

    cardDB = { ...decksFile.cards, ...enemyFile.cards };
    playerDeckLists = decksFile.decks;
    enemyDeckLists = enemyFile.archetypes;
    heroPowerDB = { ...powersFile.powers, ...powersFile.enemyPowers };
    // Also index enemy hero powers by archetype id
    for (const [archId, arch] of Object.entries(enemyFile.archetypes)) {
      // map powersFile.enemyPowers[archetypeId] into heroPowerDB
      if (powersFile.enemyPowers[archId] && !heroPowerDB[arch.heroPowerId]) {
        heroPowerDB[arch.heroPowerId] = powersFile.enemyPowers[archId];
      }
    }
    // Index department→hero power
    for (const [dept, power] of Object.entries(powersFile.powers)) {
      heroPowerDB[dept] = power; // alias by dept name
    }
  } catch (err) {
    console.warn('[battle-engine] failed to load battle data:', err);
    cardDB = cardDB ?? {};
    playerDeckLists = playerDeckLists ?? {};
    enemyDeckLists = enemyDeckLists ?? {};
    heroPowerDB = heroPowerDB ?? {};
  }
}

export function _resetDataCache(): void {
  cardDB = null;
  playerDeckLists = null;
  enemyDeckLists = null;
  heroPowerDB = null;
}

export function getCard(id: string): CCGCard | undefined {
  loadAll();
  return cardDB![id];
}

export function getArchetype(id: string): EnemyArchetype | undefined {
  loadAll();
  return enemyDeckLists![id];
}

export function getHeroPower(idOrDept: string): HeroPower | undefined {
  loadAll();
  return heroPowerDB![idOrDept];
}

export function listArchetypeIds(): string[] {
  loadAll();
  return Object.keys(enemyDeckLists!);
}

export function getPlayerDeckIds(department: Department): string[] {
  loadAll();
  return playerDeckLists![department] ?? [];
}

// ── Deck filtering (tier + relationship gate) ─────────

export function cardAvailableTo(card: CCGCard, crew: CrewMember): boolean {
  // Tier gate by *highest* department-skill level
  const skills = crew.skills || {};
  const highestSkill = Math.max(0, ...Object.values(skills));
  if (card.tier === 2 && highestSkill < 2) return false;
  if (card.tier === 3 && highestSkill < 4) return false;

  // Relationship gate
  if (card.requiresRelationship) {
    const req = card.requiresRelationship;
    const rel = (crew.relationships ?? []).find((r) => r.npcId === req.npcId);
    if (!rel) return false;
    if (req.respect !== undefined && (rel.respect ?? 0) < req.respect) return false;
    if (req.trust !== undefined && (rel.trust ?? 0) < req.trust) return false;
    if (req.friendship !== undefined && (rel.friendship ?? 0) < req.friendship) return false;
  }
  return true;
}

const DECK_SIZE = 20;

function rarityCopyCap(rarity: string): number {
  return rarity === 'legendary' ? 1 : 2;
}

const RARITY_ORDER: Record<string, number> = {
  legendary: 0,
  epic: 1,
  rare: 2,
  common: 3,
};

/**
 * Resolve a department deck list into concrete CCGCard[] for a given crew.
 *
 * Phase 1 — seed owned cards first (rarity-capped, deckExclude skipped).
 *   Owned cards bypass tier gating — ownership implies the card was purchased.
 *   Seeding order: legendary → epic → rare → common.
 *
 * Phase 2 — fill remaining slots from the preset department deck list.
 *   Each slot either uses the card (if tier-available) or substitutes with
 *   a common neutral stand-in. deckExclude cards are never drafted here.
 *
 * Final deck is always trimmed to exactly DECK_SIZE (20).
 */
export function buildPlayerDeck(crew: CrewMember, department: Department): CCGCard[] {
  loadAll();

  // ── Phase 1: seed owned cards ──────────────────────────────────────────
  const ownedCards = crew.ownedCards ?? {};

  // Sort owned card entries by rarity priority (legendary first)
  const ownedEntries = Object.entries(ownedCards).sort(([aId], [bId]) => {
    const aCard = cardDB![aId];
    const bCard = cardDB![bId];
    const aOrder = aCard ? (RARITY_ORDER[aCard.rarity] ?? 99) : 99;
    const bOrder = bCard ? (RARITY_ORDER[bCard.rarity] ?? 99) : 99;
    return aOrder - bOrder;
  });

  const out: CCGCard[] = [];
  for (const [id, ownedCount] of ownedEntries) {
    const card = cardDB![id];
    if (!card) continue;
    if (card.deckExclude) continue;
    const cap = rarityCopyCap(card.rarity);
    const copies = Math.min(ownedCount, cap);
    for (let i = 0; i < copies; i++) {
      out.push({ ...card });
    }
  }

  // Track how many of each id we've already seeded so the fill phase knows
  // how many more copies are still available from the preset list.
  const seededCounts: Record<string, number> = {};
  for (const card of out) {
    seededCounts[card.id] = (seededCounts[card.id] ?? 0) + 1;
  }

  // ── Phase 2: fill remaining slots from preset deck list ────────────────
  const presetIds = getPlayerDeckIds(department);
  // Count how many times each id appears in the preset so we can track remaining slots.
  const presetCountsRemaining: Record<string, number> = {};
  for (const id of presetIds) {
    presetCountsRemaining[id] = (presetCountsRemaining[id] ?? 0) + 1;
  }

  for (const id of presetIds) {
    if (out.length >= DECK_SIZE) break;

    const card = cardDB![id];
    if (!card) continue;
    if (card.deckExclude) continue;

    // Skip preset slots that are already covered by owned-card seeding.
    if ((seededCounts[id] ?? 0) > 0) {
      seededCounts[id]--;
      continue;
    }

    if (cardAvailableTo(card, crew)) {
      out.push({ ...card });
    } else {
      // Substitute with a tier-1 common stand-in
      const sub = cardDB!['sec-tactical-ensign'];
      if (sub) out.push({ ...sub });
    }
  }

  // ── Trim defensively ──────────────────────────────────────────────────
  return out.slice(0, DECK_SIZE);
}

export function buildEnemyDeck(archetypeId: string): CCGCard[] {
  loadAll();
  const arch = enemyDeckLists![archetypeId];
  if (!arch) return [];
  return arch.deckIds.map((id) => ({ ...cardDB![id]! })).filter(Boolean);
}

// ── Shuffling ─────────────────────────────────────────

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ── Match initialization ──────────────────────────────

export interface InitMatchInput {
  crew: CrewMember;
  archetypeId: string;
  setting?: string;
  rng?: () => number;
}

let instanceCounter = 0;
function nextInstanceId(): string {
  instanceCounter++;
  return `m${Date.now().toString(36)}-${instanceCounter}`;
}

export function initMatch(input: InitMatchInput): MatchState {
  loadAll();
  const rng = input.rng ?? Math.random;
  const arch = enemyDeckLists![input.archetypeId];
  if (!arch) throw new Error(`Unknown enemy archetype: ${input.archetypeId}`);

  const playerDeck = shuffle(buildPlayerDeck(input.crew, input.crew.department), rng);
  const enemyDeck = shuffle(buildEnemyDeck(input.archetypeId), rng);

  const playerHeroPower = heroPowerDB![input.crew.department as string];
  const enemyHeroPower = heroPowerDB![arch.heroPowerId];

  if (!playerHeroPower) throw new Error(`No hero power for department ${input.crew.department}`);
  if (!enemyHeroPower) throw new Error(`No hero power for archetype ${input.archetypeId}`);

  // Starting hands
  const playerHand = playerDeck.splice(0, STARTING_HAND_SIZE);
  const enemyHand = enemyDeck.splice(0, STARTING_HAND_SIZE);

  const player: PlayerSide = {
    heroName: 'USS Enterprise',
    department: input.crew.department,
    hull: STARTING_HULL, hullMax: STARTING_HULL,
    armor: 0,
    mana: 1, maxMana: 1,
    bonusManaThisTurn: 0,
    deck: playerDeck,
    hand: playerHand,
    board: [],
    weapon: null,
    heroPower: playerHeroPower,
    heroPowerUsedThisTurn: false,
    fatigueDamage: 0,
  };

  const enemy: PlayerSide = {
    heroName: arch.name,
    department: 'enemy',
    hull: STARTING_HULL, hullMax: STARTING_HULL,
    armor: 0,
    mana: 0, maxMana: 0,      // enemy hasn't had a turn yet
    bonusManaThisTurn: 0,
    deck: enemyDeck,
    hand: enemyHand,
    board: [],
    weapon: null,
    heroPower: enemyHeroPower,
    heroPowerUsedThisTurn: false,
    fatigueDamage: 0,
  };

  const state: MatchState = {
    crewId: input.crew.id,
    player,
    enemy,
    turn: 'player',
    turnNumber: 1,
    status: 'in_progress',
    enemyArchetype: arch.name,
    setting: input.setting ?? 'Open space',
    log: [],
    startedAt: Date.now(),
  };

  log(state, 'system', 'match_start', `Red alert. ${arch.name} detected. Player draws ${STARTING_HAND_SIZE}, enemy draws ${STARTING_HAND_SIZE}.`);
  log(state, 'player', 'turn_start', `Turn ${state.turnNumber}: Your move. Mana ${player.mana}/${player.maxMana}.`);
  return state;
}

// ── Logging ───────────────────────────────────────────

function log(state: MatchState, side: 'player' | 'enemy' | 'system', kind: MatchLogKind, text: string, data?: any): void {
  state.log.push({ turn: state.turnNumber, side, kind, text, data });
}

// ── Side accessors ────────────────────────────────────

function sideOf(state: MatchState, side: 'player' | 'enemy'): PlayerSide {
  return side === 'player' ? state.player : state.enemy;
}
function otherSide(state: MatchState, side: 'player' | 'enemy'): PlayerSide {
  return side === 'player' ? state.enemy : state.player;
}
function otherTag(side: 'player' | 'enemy'): 'player' | 'enemy' {
  return side === 'player' ? 'enemy' : 'player';
}

// ── Draw + fatigue ────────────────────────────────────

export function drawCard(state: MatchState, side: 'player' | 'enemy'): void {
  const s = sideOf(state, side);
  if (s.deck.length === 0) {
    s.fatigueDamage += 1;
    damageHero(state, side, s.fatigueDamage);
    log(state, side, 'fatigue', `${s.heroName} takes ${s.fatigueDamage} fatigue damage (deck empty).`);
    return;
  }
  if (s.hand.length >= HAND_SIZE_MAX) {
    // Burn a card (standard Hearthstone behavior)
    const burned = s.deck.shift()!;
    log(state, side, 'draw', `${s.heroName}'s hand is full — burned ${burned.name}.`);
    return;
  }
  const card = s.deck.shift()!;
  s.hand.push(card);
  log(state, side, 'draw', `${s.heroName} draws ${card.name}.`);
}

// ── Damage + heal ─────────────────────────────────────

export function damageHero(state: MatchState, side: 'player' | 'enemy', amount: number): void {
  if (amount <= 0) return;
  const s = sideOf(state, side);
  let remaining = amount;
  // Armor soaks first
  if (s.armor > 0) {
    const absorbed = Math.min(s.armor, remaining);
    s.armor -= absorbed;
    remaining -= absorbed;
  }
  if (remaining > 0) {
    s.hull -= remaining;
  }
  log(state, side, 'damage', `${s.heroName} takes ${amount} damage (hull ${Math.max(0, s.hull)}/${s.hullMax}, armor ${s.armor}).`);
  checkGameOver(state);
}

export function healHero(state: MatchState, side: 'player' | 'enemy', amount: number): void {
  if (amount <= 0) return;
  const s = sideOf(state, side);
  const before = s.hull;
  s.hull = Math.min(s.hullMax, s.hull + amount);
  log(state, side, 'effect', `${s.heroName} restores ${s.hull - before} hull.`);
}

export function damageMinion(state: MatchState, side: 'player' | 'enemy', m: BoardMinion, amount: number): void {
  if (amount <= 0) return;
  if (m.keywords.includes('shielded') && !m.shieldedUsed) {
    m.shieldedUsed = true;
    // Still consumes the shield even if amount > 1
    log(state, side, 'effect', `${m.name}'s shield absorbs the hit.`);
    return;
  }
  m.health -= amount;
  log(state, side, 'damage', `${m.name} takes ${amount} damage (${Math.max(0, m.health)}/${m.healthMax} hp).`);
}

export function healMinion(m: BoardMinion, amount: number): void {
  if (amount <= 0) return;
  m.health = Math.min(m.healthMax, m.health + amount);
}

// ── Board cleanup (deaths + LastWords) ────────────────

function cleanupDeaths(state: MatchState): void {
  for (const side of ['player', 'enemy'] as const) {
    const s = sideOf(state, side);
    const survivors: BoardMinion[] = [];
    for (const m of s.board) {
      if (m.health <= 0) {
        const card = getCard(m.cardId);
        log(state, side, 'destroy', `${m.name} is destroyed.`);
        if (card?.lastWords) {
          applyEffect(state, side, card.lastWords, undefined);
        }
      } else {
        survivors.push(m);
      }
    }
    s.board = survivors;
  }
}

// ── Game-over check ───────────────────────────────────

function checkGameOver(state: MatchState): void {
  if (state.status !== 'in_progress') return;
  const p = state.player.hull <= 0;
  const e = state.enemy.hull <= 0;
  if (p && e) {
    state.status = 'draw';
    log(state, 'system', 'game_over', 'Both vessels crippled — mutual disengagement.');
  } else if (p) {
    state.status = 'defeat';
    log(state, 'system', 'game_over', 'The Enterprise disengages under fire. DEFEAT.');
  } else if (e) {
    state.status = 'victory';
    log(state, 'system', 'game_over', `${state.enemy.heroName} is disabled. VICTORY.`);
  }
}

// ── Effect resolution ─────────────────────────────────

/** Resolve a single AbilityEffect. `casterSide` is who triggered it. `chosenTarget` is a minion instance id (for targeted effects). */
export function applyEffect(
  state: MatchState,
  casterSide: 'player' | 'enemy',
  effect: AbilityEffect,
  chosenTarget?: string,
  rng: () => number = Math.random,
): void {
  switch (effect.kind) {
    case 'compound': {
      for (const e of effect.effects) applyEffect(state, casterSide, e, chosenTarget, rng);
      return;
    }
    case 'damage': {
      resolveDamageTarget(state, casterSide, effect.target, effect.amount, chosenTarget, rng);
      return;
    }
    case 'heal': {
      resolveHealTarget(state, casterSide, effect.target, effect.amount, chosenTarget);
      return;
    }
    case 'draw': {
      for (let i = 0; i < effect.count; i++) drawCard(state, casterSide);
      return;
    }
    case 'buff': {
      resolveBuffTarget(state, casterSide, effect.target, effect.attack ?? 0, effect.health ?? 0, chosenTarget);
      return;
    }
    case 'armor': {
      const s = sideOf(state, casterSide);
      s.armor += effect.amount;
      log(state, casterSide, 'effect', `${s.heroName} gains ${effect.amount} armor (now ${s.armor}).`);
      return;
    }
    case 'gain_mana': {
      const s = sideOf(state, casterSide);
      if (effect.thisTurnOnly) {
        s.bonusManaThisTurn += effect.amount;
        s.mana += effect.amount;
      } else {
        s.maxMana = Math.min(MANA_MAX, s.maxMana + effect.amount);
        s.mana += effect.amount;
      }
      log(state, casterSide, 'effect', `${s.heroName} gains ${effect.amount} mana${effect.thisTurnOnly ? ' this turn' : ''}.`);
      return;
    }
    case 'destroy': {
      resolveDestroyTarget(state, casterSide, effect.target, chosenTarget, rng);
      return;
    }
    case 'give_keyword': {
      resolveKeywordTarget(state, casterSide, effect.target, effect.keyword, chosenTarget);
      return;
    }
    case 'summon': {
      const card = getCard(effect.cardId);
      if (!card || card.type !== 'minion') return;
      for (let i = 0; i < effect.count; i++) {
        const s = sideOf(state, casterSide);
        if (s.board.length >= BOARD_SIZE_MAX) break;
        s.board.push(newBoardMinion(card));
        log(state, casterSide, 'effect', `${card.name} is summoned.`);
      }
      return;
    }
  }
  cleanupDeaths(state);
}

function resolveDamageTarget(
  state: MatchState,
  casterSide: 'player' | 'enemy',
  target: (AbilityEffect & { kind: 'damage' })['target'],
  amount: number,
  chosenTarget: string | undefined,
  rng: () => number,
): void {
  switch (target) {
    case 'enemy_hero':
      damageHero(state, otherTag(casterSide), amount);
      break;
    case 'friendly_hero':
      damageHero(state, casterSide, amount);
      break;
    case 'chosen_minion': {
      const m = findMinion(state, chosenTarget);
      if (m) damageMinion(state, m.side, m.minion, amount);
      break;
    }
    case 'any_minion': {
      // 'any' can be minion OR hero depending on what chosenTarget points to
      if (chosenTarget === 'player_hero') damageHero(state, 'player', amount);
      else if (chosenTarget === 'enemy_hero') damageHero(state, 'enemy', amount);
      else {
        const m = findMinion(state, chosenTarget);
        if (m) damageMinion(state, m.side, m.minion, amount);
      }
      break;
    }
    case 'all_enemy_minions': {
      const enemies = sideOf(state, otherTag(casterSide)).board.slice();
      for (const m of enemies) damageMinion(state, otherTag(casterSide), m, amount);
      break;
    }
    case 'random_enemy_minion': {
      const enemies = sideOf(state, otherTag(casterSide)).board;
      if (enemies.length === 0) break;
      const pick = enemies[Math.floor(rng() * enemies.length)];
      damageMinion(state, otherTag(casterSide), pick, amount);
      break;
    }
  }
  cleanupDeaths(state);
}

function resolveHealTarget(
  state: MatchState,
  casterSide: 'player' | 'enemy',
  target: (AbilityEffect & { kind: 'heal' })['target'],
  amount: number,
  chosenTarget: string | undefined,
): void {
  switch (target) {
    case 'friendly_hero':
      healHero(state, casterSide, amount);
      break;
    case 'friendly_minion':
    case 'chosen_minion': {
      if (chosenTarget === `${casterSide}_hero`) healHero(state, casterSide, amount);
      else {
        const m = findMinion(state, chosenTarget);
        if (m) { healMinion(m.minion, amount); log(state, casterSide, 'effect', `${m.minion.name} is healed ${amount}.`); }
      }
      break;
    }
    case 'all_friendly_minions': {
      const s = sideOf(state, casterSide);
      for (const m of s.board) healMinion(m, amount);
      log(state, casterSide, 'effect', `All friendly minions healed ${amount}.`);
      break;
    }
  }
}

function resolveBuffTarget(
  state: MatchState,
  casterSide: 'player' | 'enemy',
  target: (AbilityEffect & { kind: 'buff' })['target'],
  atk: number,
  hp: number,
  chosenTarget: string | undefined,
): void {
  const apply = (m: BoardMinion) => {
    m.attack += atk;
    m.health += hp;
    m.healthMax += hp;
    log(state, casterSide, 'effect', `${m.name} gains +${atk}/+${hp}.`);
  };
  switch (target) {
    case 'self':
      // only meaningful when called from a minion protocol — stashed target
      break;
    case 'friendly_minion': {
      const m = findMinion(state, chosenTarget);
      if (m) apply(m.minion);
      break;
    }
    case 'all_friendly_minions': {
      const s = sideOf(state, casterSide);
      for (const m of s.board) apply(m);
      break;
    }
  }
}

function resolveDestroyTarget(
  state: MatchState,
  casterSide: 'player' | 'enemy',
  target: (AbilityEffect & { kind: 'destroy' })['target'],
  chosenTarget: string | undefined,
  rng: () => number,
): void {
  switch (target) {
    case 'chosen_minion': {
      const m = findMinion(state, chosenTarget);
      if (m) { m.minion.health = 0; cleanupDeaths(state); }
      break;
    }
    case 'random_enemy_minion': {
      const enemies = sideOf(state, otherTag(casterSide)).board;
      if (enemies.length === 0) break;
      const pick = enemies[Math.floor(rng() * enemies.length)];
      pick.health = 0;
      cleanupDeaths(state);
      break;
    }
  }
}

function resolveKeywordTarget(
  state: MatchState,
  casterSide: 'player' | 'enemy',
  target: 'self' | 'friendly_minion',
  keyword: Keyword,
  chosenTarget: string | undefined,
): void {
  if (target === 'friendly_minion') {
    const m = findMinion(state, chosenTarget);
    if (m && !m.minion.keywords.includes(keyword)) {
      m.minion.keywords.push(keyword);
      log(state, casterSide, 'effect', `${m.minion.name} gains ${keyword}.`);
    }
  }
}

function findMinion(state: MatchState, instanceId: string | undefined): { minion: BoardMinion; side: 'player' | 'enemy' } | null {
  if (!instanceId) return null;
  for (const side of ['player', 'enemy'] as const) {
    const s = sideOf(state, side);
    const m = s.board.find((x) => x.instanceId === instanceId);
    if (m) return { minion: m, side };
  }
  return null;
}

// ── Minion creation ───────────────────────────────────

export function newBoardMinion(card: CCGCard): BoardMinion {
  return {
    instanceId: nextInstanceId(),
    cardId: card.id,
    name: card.name,
    attack: card.attack ?? 0,
    health: card.health ?? 1,
    healthMax: card.health ?? 1,
    keywords: card.keywords ? [...card.keywords] : [],
    shieldedUsed: false,
    summoningSick: !(card.keywords ?? []).includes('rapid_deploy'),
    attacksThisTurn: 0,
  };
}

// ── Card play actions ─────────────────────────────────

export interface PlayCardResult {
  ok: boolean;
  error?: string;
  /** If the card was a Skill Check, the rolled band (for UI display). */
  skillCheckBand?: OutcomeBand;
  skillCheckRoll?: number;
  skillCheckMargin?: number;
}

export interface PlayCardInput {
  state: MatchState;
  side: 'player' | 'enemy';
  /** Index into side.hand */
  cardIndex: number;
  /** For targeted effects: "player_hero" | "enemy_hero" | a board minion instanceId */
  target?: string;
  /** For skill-check cards: the crew, so resolver has attributes. */
  crew?: CrewMember;
  rng?: () => number;
}

export function playCard(input: PlayCardInput): PlayCardResult {
  const { state, side, cardIndex, target, crew, rng } = input;
  const s = sideOf(state, side);
  const card = s.hand[cardIndex];
  if (!card) return { ok: false, error: 'card_not_in_hand' };
  if (card.cost > s.mana) return { ok: false, error: 'not_enough_mana' };

  const needsTarget = cardNeedsTarget(card);
  if (needsTarget && !target) return { ok: false, error: 'target_required' };

  if (card.type === 'minion' && s.board.length >= BOARD_SIZE_MAX) {
    return { ok: false, error: 'board_full' };
  }

  // Commit the play
  s.mana -= card.cost;
  s.hand.splice(cardIndex, 1);

  if (card.type === 'minion') {
    const m = newBoardMinion(card);
    s.board.push(m);
    log(state, side, 'play_minion', `${s.heroName} plays ${card.name} (${m.attack}/${m.health}).`);
    // Protocol (battlecry) triggers AFTER the minion is on the board
    if (card.protocol) {
      // "self" target means the minion itself
      const protocolTarget = card.protocol.kind === 'buff' && card.protocol.target === 'self'
        ? m.instanceId
        : target;
      applyEffect(state, side, card.protocol, protocolTarget, rng);
    }
    cleanupDeaths(state);
    return { ok: true };
  }

  if (card.type === 'weapon') {
    s.weapon = {
      name: card.name,
      attack: card.weaponAttack ?? 0,
      durability: card.weaponDurability ?? 1,
    };
    log(state, side, 'equip_weapon', `${s.heroName} equips ${card.name} (${s.weapon.attack}/${s.weapon.durability}).`);
    return { ok: true };
  }

  // Spell or skill-check card
  if (card.skillCheck) {
    if (!crew) return { ok: false, error: 'skill_check_needs_crew' };
    const sc = card.skillCheck;
    // Build a faux Choice for resolveChoice
    const r = resolveChoice(crew, {
      id: card.id, text: card.name, tags: [], consequences: [],
      dc: sc.dc,
      skill: sc.skill,
      leans: sc.leans ?? null,
    }, rng);
    log(state, side, 'skill_check', `${card.name} → ${r.band} (roll ${r.roll}, margin ${r.margin}).`);
    const effect = sc.outcomes[r.band];
    if (effect) applyEffect(state, side, effect, target, rng);
    cleanupDeaths(state);
    return { ok: true, skillCheckBand: r.band, skillCheckRoll: r.roll, skillCheckMargin: r.margin };
  }

  if (card.spell) {
    log(state, side, 'play_spell', `${s.heroName} casts ${card.name}.`);
    applyEffect(state, side, card.spell, target, rng);
    cleanupDeaths(state);
    return { ok: true };
  }

  return { ok: false, error: 'unknown_card_type' };
}

export function cardNeedsTarget(card: CCGCard): boolean {
  if (card.targeted) return true;
  // Skill checks with a targeted outcome: we just require a target for 'chosen_minion' outcomes
  if (card.skillCheck) {
    for (const effect of Object.values(card.skillCheck.outcomes)) {
      if (effectNeedsTarget(effect)) return true;
    }
  }
  if (card.type === 'minion' && card.protocol && effectNeedsTarget(card.protocol)) {
    // self-targeting doesn't need a player target
    if (card.protocol.kind === 'buff' && card.protocol.target === 'self') return false;
    return true;
  }
  if (card.spell && effectNeedsTarget(card.spell)) return true;
  return false;
}

function effectNeedsTarget(e: AbilityEffect): boolean {
  if (e.kind === 'compound') return e.effects.some(effectNeedsTarget);
  if (e.kind === 'damage') return e.target === 'chosen_minion' || e.target === 'any_minion';
  if (e.kind === 'heal') return e.target === 'chosen_minion' || e.target === 'friendly_minion';
  if (e.kind === 'buff') return e.target === 'friendly_minion';
  if (e.kind === 'destroy') return e.target === 'chosen_minion';
  if (e.kind === 'give_keyword') return e.target === 'friendly_minion';
  return false;
}

// ── Attack ────────────────────────────────────────────

export interface AttackInput {
  state: MatchState;
  attackerSide: 'player' | 'enemy';
  /** Minion instance id OR 'hero' for hero weapon attack */
  attackerId: string;
  /** Minion instance id OR 'hero' */
  targetId: string;
}

export interface AttackResult {
  ok: boolean;
  error?: string;
}

export function attack(input: AttackInput): AttackResult {
  const { state, attackerSide, attackerId, targetId } = input;
  const atkSide = sideOf(state, attackerSide);
  const defSide = sideOf(state, otherTag(attackerSide));

  // Resolve attacker
  let attackerAtk: number;
  let attackerMinion: BoardMinion | null = null;
  if (attackerId === 'hero') {
    if (!atkSide.weapon) return { ok: false, error: 'no_weapon' };
    attackerAtk = atkSide.weapon.attack;
  } else {
    const m = atkSide.board.find((x) => x.instanceId === attackerId);
    if (!m) return { ok: false, error: 'attacker_not_found' };
    if (m.summoningSick && !m.keywords.includes('rapid_deploy')) return { ok: false, error: 'summoning_sick' };
    if (m.attacksThisTurn >= 1) return { ok: false, error: 'already_attacked' };
    if (m.attack <= 0) return { ok: false, error: 'zero_attack' };
    attackerMinion = m;
    attackerAtk = m.attack;
  }

  // Intercept rule: if the defender has any Intercept minions, target must be one of them (unless attacker is "stealth" — not implemented yet)
  const intercepts = defSide.board.filter((m) => m.keywords.includes('intercept'));
  if (intercepts.length > 0) {
    const targetIsIntercept = targetId !== 'hero' && intercepts.some((m) => m.instanceId === targetId);
    if (!targetIsIntercept) return { ok: false, error: 'must_target_intercept' };
  }

  // Resolve target
  if (targetId === 'hero') {
    damageHero(state, otherTag(attackerSide), attackerAtk);
    log(state, attackerSide, 'attack', `${attackerMinion?.name ?? atkSide.heroName} attacks ${defSide.heroName} for ${attackerAtk}.`);
  } else {
    const target = defSide.board.find((x) => x.instanceId === targetId);
    if (!target) return { ok: false, error: 'target_not_found' };
    // Both take damage: target takes attacker.atk, attacker takes target.atk
    log(state, attackerSide, 'attack', `${attackerMinion?.name ?? atkSide.heroName} attacks ${target.name}.`);
    damageMinion(state, otherTag(attackerSide), target, attackerAtk);
    if (attackerMinion) {
      damageMinion(state, attackerSide, attackerMinion, target.attack);
    }
  }

  // Weapon durability
  if (attackerId === 'hero' && atkSide.weapon) {
    atkSide.weapon.durability -= 1;
    if (atkSide.weapon.durability <= 0) {
      log(state, attackerSide, 'destroy', `${atkSide.heroName}'s ${atkSide.weapon.name} is used up.`);
      atkSide.weapon = null;
    }
  }

  if (attackerMinion) attackerMinion.attacksThisTurn += 1;
  cleanupDeaths(state);
  checkGameOver(state);
  return { ok: true };
}

// ── Hero power ────────────────────────────────────────

export interface HeroPowerInput {
  state: MatchState;
  side: 'player' | 'enemy';
  target?: string;
  crew?: CrewMember; // unused for now; reserved in case hero powers become skill-checked
  rng?: () => number;
}

export function activateHeroPower(input: HeroPowerInput): { ok: boolean; error?: string } {
  const { state, side, target, rng } = input;
  const s = sideOf(state, side);
  if (s.heroPowerUsedThisTurn) return { ok: false, error: 'already_used' };
  if (s.mana < s.heroPower.cost) return { ok: false, error: 'not_enough_mana' };
  if (s.heroPower.targeted && !target) return { ok: false, error: 'target_required' };

  s.mana -= s.heroPower.cost;
  s.heroPowerUsedThisTurn = true;
  log(state, side, 'hero_power', `${s.heroName} uses ${s.heroPower.name}.`);
  applyEffect(state, side, s.heroPower.effect, target, rng);
  cleanupDeaths(state);
  checkGameOver(state);
  return { ok: true };
}

// ── End turn ──────────────────────────────────────────

export function endTurn(state: MatchState): void {
  const currentSide = state.turn;
  const current = sideOf(state, currentSide);
  current.bonusManaThisTurn = 0;

  // Flip side
  state.turn = otherTag(currentSide);
  const next = sideOf(state, state.turn);
  // Only increment the turn counter when it cycles back to player
  if (state.turn === 'player') state.turnNumber += 1;

  // Ramp their mana
  next.maxMana = Math.min(MANA_MAX, next.maxMana + 1);
  next.mana = next.maxMana;
  next.heroPowerUsedThisTurn = false;

  // Remove summoning sickness + reset attack counters on the side whose turn is starting
  for (const m of next.board) {
    m.summoningSick = false;
    m.attacksThisTurn = 0;
  }

  // Draw
  drawCard(state, state.turn);
  log(state, state.turn, 'turn_start', `Turn ${state.turnNumber}: ${next.heroName}'s move. Mana ${next.mana}/${next.maxMana}.`);
}

// ── Outcome scoring (end-of-match) ────────────────────

export function computeOutcome(state: MatchState): BattleOutcome {
  const p = state.player;
  const e = state.enemy;
  let status: MatchStatus = state.status;

  // If somehow in_progress passed in, resolve now
  if (status === 'in_progress') {
    if (e.hull <= 0) status = 'victory';
    else if (p.hull <= 0) status = 'defeat';
    else status = 'draw';
  }

  let evalDelta = 0;
  const consequences: string[] = [];
  let summary = '';

  if (status === 'victory') {
    const remaining = (p.hull + p.armor) / p.hullMax;
    evalDelta = Math.round(5 + remaining * 10); // +5 to +15
    if (remaining >= 0.5) consequences.push('commendation');
    consequences.push('bold+1');
    summary = `Victory vs ${state.enemyArchetype}. Hull ${p.hull}/${p.hullMax}, turn ${state.turnNumber}.`;
  } else if (status === 'defeat') {
    evalDelta = -8;
    consequences.push('reprimand', 'cautious-1');
    summary = `Defeat vs ${state.enemyArchetype}. Turn ${state.turnNumber}.`;
  } else {
    // draw or disengage
    evalDelta = 2;
    consequences.push('cautious+1');
    summary = `Disengaged vs ${state.enemyArchetype}. Hull ${p.hull}/${p.hullMax}, turn ${state.turnNumber}.`;
  }

  return { status: status as any, evalDelta, consequences, summary };
}
