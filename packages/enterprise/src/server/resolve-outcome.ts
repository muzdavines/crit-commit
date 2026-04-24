import {
  Choice,
  CrewMember,
  Difficulty,
  OutcomeBand,
  Rank,
  Relationship,
} from '../types.js';

// ── Difficulty → numeric DC ───────────────────────────

const DC_BY_DIFFICULTY: Record<Difficulty, number> = {
  easy: 5,
  medium: 10,
  hard: 15,
  very_hard: 20,
};

const RANK_BONUS: Record<Rank, number> = {
  [Rank.ENSIGN]: 0,
  [Rank.LT_JG]: 1,
  [Rank.LIEUTENANT]: 2,
  [Rank.LT_COMMANDER]: 3,
  [Rank.COMMANDER]: 4,
};

export const CRIT_SUCCESS_CHANCE = 0.03;
export const CRIT_FAILURE_CHANCE = 0.02;

// ── Factor breakdown ──────────────────────────────────

export interface FactorBreakdown {
  skill: { name: string | null; level: number; bonus: number };
  reputation: { lean: string | null; score: number; bonus: number };
  relationship: { npcId: string | null; npcName: string | null; score: number; bonus: number };
  rank: { rank: Rank; bonus: number };
  difficulty: { label: Difficulty; dc: number };
  expectedMargin: number;
}

// ── Core helpers ──────────────────────────────────────

function skillBonus(crew: CrewMember, skill: string | null | undefined): { level: number; bonus: number } {
  if (!skill) return { level: 0, bonus: 0 };
  const level = crew.skills?.[skill] ?? 0;
  return { level, bonus: level * 2 };
}

function reputationBonus(
  crew: CrewMember,
  leans: string | null | undefined,
): { score: number; bonus: number } {
  if (!leans) return { score: 0, bonus: 0 };
  const rep = (crew.reputation as Record<string, number> | undefined)?.[leans] ?? 0;
  if (rep >= 5) return { score: rep, bonus: 2 };
  if (rep <= -5) return { score: rep, bonus: -1 };
  return { score: rep, bonus: 0 };
}

function relationshipBonus(
  crew: CrewMember,
  npcId: string | null | undefined,
): { npcName: string | null; score: number; bonus: number } {
  if (!npcId) return { npcName: null, score: 0, bonus: 0 };
  const rel: Relationship | undefined = crew.relationships?.find((r) => r.npcId === npcId);
  if (!rel) return { npcName: null, score: 0, bonus: 0 };
  const score = (rel.respect ?? 0) + (rel.trust ?? 0);
  const raw = Math.floor(score / 5);
  const clamped = Math.max(-3, Math.min(3, raw));
  return { npcName: rel.npcName, score, bonus: clamped };
}

function rankBonus(crew: CrewMember): number {
  return RANK_BONUS[crew.rank] ?? 0;
}

function dcFor(choice: Choice): number {
  return DC_BY_DIFFICULTY[choice.dc ?? 'medium'];
}

/** Pure factor breakdown — no randomness. Used for badges, factor tooltips, numeric overlay. */
export function factorBreakdown(crew: CrewMember, choice: Choice): FactorBreakdown {
  const skill = skillBonus(crew, choice.skill ?? null);
  const rep = reputationBonus(crew, choice.leans ?? null);
  const rel = relationshipBonus(crew, choice.involvesNpc ?? null);
  const rank = rankBonus(crew);
  const dc = dcFor(choice);
  // 1d20 average = 10.5 — round to 11 for integer-friendly badge thresholds
  const expectedMargin = 11 + skill.bonus + rep.bonus + rel.bonus + rank - dc;
  return {
    skill: { name: choice.skill ?? null, level: skill.level, bonus: skill.bonus },
    reputation: { lean: choice.leans ?? null, score: rep.score, bonus: rep.bonus },
    relationship: { npcId: choice.involvesNpc ?? null, npcName: rel.npcName, score: rel.score, bonus: rel.bonus },
    rank: { rank: crew.rank, bonus: rank },
    difficulty: { label: choice.dc ?? 'medium', dc },
    expectedMargin,
  };
}

// ── Badge ─────────────────────────────────────────────

export type Badge = 'Routine' | 'Solid' | 'Uncertain' | 'Long shot' | 'Desperate';

export function badgeFor(expectedMargin: number): Badge {
  if (expectedMargin >= 8) return 'Routine';
  if (expectedMargin >= 3) return 'Solid';
  if (expectedMargin >= -2) return 'Uncertain';
  if (expectedMargin >= -7) return 'Long shot';
  return 'Desperate';
}

// ── Band lookup ───────────────────────────────────────

export function bandForMargin(margin: number): Exclude<OutcomeBand, 'CRIT_SUCCESS' | 'CRIT_FAILURE'> {
  if (margin >= 10) return 'SUCCESS';
  if (margin >= 0) return 'PARTIAL';
  if (margin >= -9) return 'SILVER_LINING';
  return 'FAILURE';
}

// ── Dice ──────────────────────────────────────────────

function rollD20(rng: () => number = Math.random): number {
  return 1 + Math.floor(rng() * 20);
}

// ── Resolve ───────────────────────────────────────────

export interface ResolveResult {
  band: OutcomeBand;
  margin: number;
  roll: number;
  factors: FactorBreakdown;
  /** A plain-English explanation of the biggest factors. */
  summary: string;
}

/**
 * Resolve a choice for a crew member. Returns the outcome band, the actual margin rolled,
 * and a factor breakdown. RNG can be injected for tests.
 */
export function resolveChoice(
  crew: CrewMember,
  choice: Choice,
  rng: () => number = Math.random,
): ResolveResult {
  const factors = factorBreakdown(crew, choice);
  const roll = rollD20(rng);
  const margin =
    roll +
    factors.skill.bonus +
    factors.reputation.bonus +
    factors.relationship.bonus +
    factors.rank.bonus -
    factors.difficulty.dc;

  // Natural 20 → automatic CRIT_SUCCESS. Natural 1 → automatic CRIT_FAILURE.
  // These override the band computation so the dramatic moments always land.
  let band: OutcomeBand;
  if (roll === 20) {
    band = 'CRIT_SUCCESS';
  } else if (roll === 1) {
    band = 'CRIT_FAILURE';
  } else {
    const baseBand = bandForMargin(margin);
    band = baseBand;
    // Non-nat crits are rarer, tail-only upgrades/downgrades.
    if (baseBand === 'SUCCESS' && rng() < CRIT_SUCCESS_CHANCE) {
      band = 'CRIT_SUCCESS';
    } else if (baseBand === 'FAILURE' && rng() < CRIT_FAILURE_CHANCE) {
      band = 'CRIT_FAILURE';
    }
  }

  return { band, margin, roll, factors, summary: factorSummary(factors) };
}

// ── Band → consequences / narrative selection ─────────

/**
 * Pick the narrative branch text + consequences to apply for a given band.
 * If the choice lacks per-band fields, falls back to flat `text` / `consequences`.
 */
export function branchFor(
  choice: Choice,
  band: OutcomeBand,
): { text: string; consequences: string[] } {
  const mapping: Record<OutcomeBand, { text?: string; cons?: string[] }> = {
    CRIT_SUCCESS: { text: choice.successText, cons: choice.successConsequences },
    SUCCESS: { text: choice.successText, cons: choice.successConsequences },
    PARTIAL: { text: choice.partialText, cons: choice.partialConsequences },
    SILVER_LINING: { text: choice.silverLiningText, cons: choice.silverLiningConsequences },
    FAILURE: { text: choice.failureText, cons: choice.failureConsequences },
    CRIT_FAILURE: { text: choice.failureText, cons: choice.failureConsequences },
  };
  const picked = mapping[band];
  const text = picked.text ?? choice.text;
  let cons = picked.cons ?? choice.consequences ?? [];

  // Crit amplifier: duplicate positive/negative effects on crit tails.
  if (band === 'CRIT_SUCCESS') {
    cons = [...cons, 'commendation'];
  } else if (band === 'CRIT_FAILURE') {
    cons = [...cons, 'reprimand'];
  }
  return { text, consequences: cons };
}

// ── Numeric probability overlay ───────────────────────

/**
 * Monte-carlo the band distribution for the opt-in numeric overlay.
 * Cheap: a few thousand iterations, runs client-side in ~1ms.
 */
export function bandProbabilities(
  crew: CrewMember,
  choice: Choice,
  iterations = 4000,
): Record<OutcomeBand, number> {
  const counts: Record<OutcomeBand, number> = {
    CRIT_SUCCESS: 0,
    SUCCESS: 0,
    PARTIAL: 0,
    SILVER_LINING: 0,
    FAILURE: 0,
    CRIT_FAILURE: 0,
  };
  for (let i = 0; i < iterations; i++) {
    const result = resolveChoice(crew, choice);
    counts[result.band]++;
  }
  const result = { ...counts };
  for (const k of Object.keys(result) as OutcomeBand[]) {
    result[k] = result[k] / iterations;
  }
  return result;
}

// ── Plain-English factor summary ──────────────────────

function factorSummary(f: FactorBreakdown): string {
  const parts: string[] = [];
  if (f.skill.name) parts.push(`${f.skill.name} Lv ${f.skill.level}`);
  if (f.reputation.lean && f.reputation.bonus > 0) parts.push(`${f.reputation.lean} reputation`);
  if (f.reputation.lean && f.reputation.bonus < 0) parts.push(`${f.reputation.lean} mismatch`);
  if (f.relationship.npcName && f.relationship.bonus > 0) {
    parts.push(`${f.relationship.npcName} trusts you`);
  } else if (f.relationship.npcName && f.relationship.bonus < 0) {
    parts.push(`${f.relationship.npcName} distrusts you`);
  }
  if (f.rank.bonus > 0) parts.push(`${f.rank.rank} rank`);
  parts.push(`${f.difficulty.label.replace('_', ' ')} DC`);
  return parts.join(' · ');
}
