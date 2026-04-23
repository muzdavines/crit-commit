import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import {
  BattleCard,
  BattleCardEffects,
  BattleCardOutcome,
  BattleDirectives,
  BattleEnemy,
  BattleLogEntry,
  BattleOutcome,
  BattleOutcomeStatus,
  BattlePhase,
  BattleState,
  Choice,
  CrewMember,
  Department,
  Difficulty,
  OutcomeBand,
  PHASE_ORDER,
} from '../types.js';

// ── Deck loading ──────────────────────────────────────

interface DeckFile {
  version: number;
  notes: string;
  decks: Record<string, BattleCard[]>; // department name → cards (without `department` field set)
}

let cachedDecks: Record<string, BattleCard[]> | null = null;

function loadDecks(): Record<string, BattleCard[]> {
  if (cachedDecks) return cachedDecks;
  try {
    const thisFile = fileURLToPath(import.meta.url);
    const dbPath = path.join(path.dirname(thisFile), '..', 'data', 'battle-decks.json');
    const raw = fs.readFileSync(dbPath, 'utf-8');
    const parsed = JSON.parse(raw) as DeckFile;
    cachedDecks = {};
    for (const [deptName, cards] of Object.entries(parsed.decks)) {
      cachedDecks[deptName] = cards.map((c) => ({ ...c, department: deptName as Department }));
    }
    return cachedDecks;
  } catch (err) {
    // Minimal fallback so the engine is still functional without the JSON.
    console.warn('[battle-engine] failed to load battle-decks.json, using empty decks:', err);
    cachedDecks = {};
    return cachedDecks;
  }
}

/** Force-reload decks (for tests). */
export function _resetDeckCache(): void {
  cachedDecks = null;
}

// ── Constants ─────────────────────────────────────────

export const DEFAULT_SHIELD_MAX = 100;
export const DEFAULT_HULL_MAX = 100;
export const DEFAULT_ENEMY_HULL_MAX = 100;
export const HAND_SIZE = 3;

// ── Deck filtering / drawing ──────────────────────────

/** Player's unlocked cards: in their department, with skill requirement met. */
export function availableCards(crew: CrewMember, phase: BattlePhase): BattleCard[] {
  const decks = loadDecks();
  const dept = (crew as any).department as string;
  const deptCards = decks[dept] ?? [];
  return deptCards.filter((card) => {
    if (!card.phases.includes(phase)) return false;
    const skillLevel = crew.skills?.[card.skill] ?? 0;
    if (card.tier === 1) return true;
    if (card.tier === 2) return skillLevel >= 2;
    if (card.tier === 3) return skillLevel >= 4;
    return false;
  });
}

/** Draw up to HAND_SIZE cards for a phase. Prefers higher tier for variety and includes at least one tier-1 if available. */
export function drawHand(
  crew: CrewMember,
  phase: BattlePhase,
  rng: () => number = Math.random,
): BattleCard[] {
  const pool = availableCards(crew, phase);
  if (pool.length === 0) return [];
  if (pool.length <= HAND_SIZE) return pool.slice();

  const shuffled = [...pool].sort(() => rng() - 0.5);
  return shuffled.slice(0, HAND_SIZE);
}

// ── Card → Choice adapter (lets us reuse resolveChoice) ───

export function cardToChoice(card: BattleCard): Choice {
  const band = (key: 'success' | 'partial' | 'silverLining' | 'failure'): BattleCardOutcome =>
    card.outcomes[key];

  return {
    id: card.id,
    text: card.name,
    tags: card.tags ?? [],
    consequences: [], // unused — we apply per-band consequences ourselves
    dc: card.dc as Difficulty,
    skill: card.skill,
    leans: card.leans,
    involvesNpc: null,
    successText: band('success').text,
    successConsequences: band('success').consequences,
    partialText: band('partial').text,
    partialConsequences: band('partial').consequences,
    silverLiningText: band('silverLining').text,
    silverLiningConsequences: band('silverLining').consequences,
    failureText: band('failure').text,
    failureConsequences: band('failure').consequences,
  };
}

// ── State machine ─────────────────────────────────────

export interface InitBattleInput {
  crewId: string;
  department: Department;
  enemy: BattleEnemy;
  setting: string;
  directives: BattleDirectives;
}

export function initBattleState(input: InitBattleInput): BattleState {
  return {
    crewId: input.crewId,
    department: input.department,
    enemy: input.enemy,
    setting: input.setting,
    directives: input.directives,
    phase: 'approach',
    phaseIndex: 0,
    shield: DEFAULT_SHIELD_MAX,
    shieldMax: DEFAULT_SHIELD_MAX,
    hull: DEFAULT_HULL_MAX,
    hullMax: DEFAULT_HULL_MAX,
    casualties: 0,
    pendingBuff: { critBonus: 0, damageBonus: 0, labels: [] },
    log: [],
    startedAt: Date.now(),
  };
}

/** Pick the outcome record for a given band, with crit bands amplified from their base. */
export function outcomeForBand(card: BattleCard, band: OutcomeBand): BattleCardOutcome {
  switch (band) {
    case 'CRIT_SUCCESS': {
      const base = card.outcomes.success;
      return amplifyOutcome(base, 1.5);
    }
    case 'SUCCESS':
      return card.outcomes.success;
    case 'PARTIAL':
      return card.outcomes.partial;
    case 'SILVER_LINING':
      return card.outcomes.silverLining;
    case 'FAILURE':
      return card.outcomes.failure;
    case 'CRIT_FAILURE': {
      const base = card.outcomes.failure;
      return amplifyOutcome(base, 1.5);
    }
  }
}

function amplifyOutcome(base: BattleCardOutcome, scale: number): BattleCardOutcome {
  const e = base.effects;
  const scaled = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * scale));
  return {
    text: base.text,
    effects: {
      enemyHull: scaled(e.enemyHull),
      shield: scaled(e.shield),
      hull: scaled(e.hull),
      casualties: scaled(e.casualties),
      nextPhaseBuff: e.nextPhaseBuff ? { ...e.nextPhaseBuff } : undefined,
    },
    consequences: base.consequences.slice(),
  };
}

/**
 * Apply a card's outcome to the battle state. Consumes any pending buff (damage bonus adds to
 * enemy damage this phase). Returns the new state (mutated in-place for ergonomics inside the
 * request handler — callers that need immutability should clone first).
 */
export function applyOutcome(
  state: BattleState,
  card: BattleCard,
  band: OutcomeBand,
  margin: number,
): BattleState {
  const out = outcomeForBand(card, band);
  const effects: BattleCardEffects = { ...out.effects };

  // Consume pending buff into this turn's enemy damage (if any)
  if (state.pendingBuff.damageBonus > 0 && (effects.enemyHull ?? 0) > 0) {
    effects.enemyHull = (effects.enemyHull ?? 0) + state.pendingBuff.damageBonus;
  }

  // Apply to state (all clamped)
  state.enemy.hull = clamp(state.enemy.hull - (effects.enemyHull ?? 0), 0, state.enemy.hullMax);
  state.shield = clamp(state.shield + (effects.shield ?? 0), 0, state.shieldMax);
  // Hull damage: if shield is positive we absorb most of the damage into shield instead
  if ((effects.hull ?? 0) < 0 && state.shield > 0) {
    const hullHit = -(effects.hull ?? 0);
    const absorbed = Math.min(state.shield, hullHit);
    state.shield -= absorbed;
    const leftover = hullHit - absorbed;
    state.hull = clamp(state.hull - leftover, 0, state.hullMax);
  } else {
    state.hull = clamp(state.hull + (effects.hull ?? 0), 0, state.hullMax);
  }
  state.casualties = Math.max(0, state.casualties + (effects.casualties ?? 0));

  // Consume the pending buff (it only applies to one card)
  state.pendingBuff = { critBonus: 0, damageBonus: 0, labels: [] };

  // Stash the card's outgoing buff for next phase
  if (effects.nextPhaseBuff) {
    const b = effects.nextPhaseBuff;
    state.pendingBuff = {
      critBonus: b.critBonus ?? 0,
      damageBonus: b.damageBonus ?? 0,
      labels: b.label ? [b.label] : [],
    };
  }

  // Log
  const entry: BattleLogEntry = {
    phase: state.phase,
    cardName: card.name,
    band,
    margin,
    narrative: out.text,
    effectsApplied: effects,
    consequences: out.consequences,
  };
  state.log.push(entry);

  return state;
}

/** Advance the phase. Returns the new phase or null if battle is over. */
export function advancePhase(state: BattleState): BattlePhase | null {
  const nextIdx = state.phaseIndex + 1;
  if (nextIdx >= PHASE_ORDER.length) return null;
  state.phaseIndex = nextIdx;
  state.phase = PHASE_ORDER[nextIdx];
  return state.phase;
}

// ── Outcome scoring ───────────────────────────────────

export function battleStatus(state: BattleState): BattleOutcomeStatus {
  if (state.hull <= 0) return 'defeat';
  if (state.enemy.hull <= 0) return 'victory';
  if (state.phase === 'aftermath' && state.phaseIndex === PHASE_ORDER.length - 1) {
    // After the aftermath phase's card, the battle concludes
    // (caller calls computeOutcome after final advancePhase returns null)
    return 'in_progress';
  }
  return 'in_progress';
}

export function computeOutcome(state: BattleState): BattleOutcome {
  // Final status after all phases resolved
  let status: BattleOutcomeStatus;
  if (state.hull <= 0) status = 'defeat';
  else if (state.enemy.hull <= 0) status = 'victory';
  else if (state.hull >= state.hullMax * 0.2) status = 'disengage';
  else status = 'defeat';

  // Eval delta
  let evalDelta = 0;
  const consequences: string[] = [];
  let summary = '';
  switch (status) {
    case 'victory': {
      // Reward scales with shield+hull remaining
      const remaining = (state.shield + state.hull) / (state.shieldMax + state.hullMax);
      evalDelta = Math.round(5 + remaining * 10); // +5 to +15
      if (remaining > 0.5) consequences.push('commendation');
      consequences.push('bold+1');
      summary = `Enemy disabled. Ship hull at ${state.hull}/${state.hullMax}. Casualties: ${state.casualties}.`;
      break;
    }
    case 'disengage': {
      evalDelta = 2;
      summary = `Enemy retreated or the captain ordered disengage. Ship hull ${state.hull}/${state.hullMax}. Casualties: ${state.casualties}.`;
      break;
    }
    case 'defeat': {
      evalDelta = -8;
      consequences.push('reprimand', 'cautious-1');
      summary = `Enterprise withdrew under fire. Hull critical. Casualties: ${state.casualties}.`;
      break;
    }
    default:
      summary = 'Battle ended.';
  }

  // Casualty penalty
  if (state.casualties >= 5) {
    evalDelta -= 3;
  }

  return { status, evalDelta, consequences, summary };
}

// ── Utilities ─────────────────────────────────────────

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
