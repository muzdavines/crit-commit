import { describe, it, expect } from 'vitest';
import {
  resolveChoice,
  factorBreakdown,
  bandForMargin,
  badgeFor,
  branchFor,
  bandProbabilities,
} from '../server/resolve-outcome.js';
import { createCrewMember, Department, Rank, Choice, OutcomeBand } from '../types.js';

// Seeded RNG helper — returns a generator that yields the provided values in sequence,
// then cycles back to 0.5 for any extras (avoids crit tails).
function seq(...vals: number[]): () => number {
  let i = 0;
  return () => (i < vals.length ? vals[i++] : 0.5);
}

function mkCrew(department: Department = Department.SECURITY) {
  return createCrewMember('crew-test', 'Test Ensign', department);
}

function mkChoice(overrides: Partial<Choice> = {}): Choice {
  return {
    id: 'A',
    text: 'do the thing',
    tags: [],
    consequences: [],
    dc: 'medium',
    skill: 'Tactical',
    leans: null,
    involvesNpc: null,
    successText: 'success narr',
    successConsequences: ['bold+1'],
    partialText: 'partial narr',
    partialConsequences: ['bold+1', 'reprimand'],
    silverLiningText: 'silver narr',
    silverLiningConsequences: ['skill_Tactical+1'],
    failureText: 'failure narr',
    failureConsequences: ['bold-1'],
    ...overrides,
  };
}

describe('bandForMargin', () => {
  it('returns SUCCESS at +10', () => expect(bandForMargin(10)).toBe('SUCCESS'));
  it('returns SUCCESS at large positive', () => expect(bandForMargin(30)).toBe('SUCCESS'));
  it('returns PARTIAL at 0', () => expect(bandForMargin(0)).toBe('PARTIAL'));
  it('returns PARTIAL at +9', () => expect(bandForMargin(9)).toBe('PARTIAL'));
  it('returns SILVER_LINING at -1', () => expect(bandForMargin(-1)).toBe('SILVER_LINING'));
  it('returns SILVER_LINING at -9', () => expect(bandForMargin(-9)).toBe('SILVER_LINING'));
  it('returns FAILURE at -10', () => expect(bandForMargin(-10)).toBe('FAILURE'));
  it('returns FAILURE at large negative', () => expect(bandForMargin(-30)).toBe('FAILURE'));
});

describe('badgeFor', () => {
  it('Routine at +8', () => expect(badgeFor(8)).toBe('Routine'));
  it('Routine at +20', () => expect(badgeFor(20)).toBe('Routine'));
  it('Solid at +3', () => expect(badgeFor(3)).toBe('Solid'));
  it('Solid at +7', () => expect(badgeFor(7)).toBe('Solid'));
  it('Uncertain at 0', () => expect(badgeFor(0)).toBe('Uncertain'));
  it('Uncertain at -2', () => expect(badgeFor(-2)).toBe('Uncertain'));
  it('Long shot at -3', () => expect(badgeFor(-3)).toBe('Long shot'));
  it('Long shot at -7', () => expect(badgeFor(-7)).toBe('Long shot'));
  it('Desperate at -8', () => expect(badgeFor(-8)).toBe('Desperate'));
  it('Desperate at -20', () => expect(badgeFor(-20)).toBe('Desperate'));
});

describe('factorBreakdown', () => {
  it('new ensign, Lv1 skill, medium DC → expected margin +3', () => {
    const crew = mkCrew();
    const choice = mkChoice(); // Tactical Lv 1 = +2, medium DC = 10
    const f = factorBreakdown(crew, choice);
    expect(f.expectedMargin).toBe(11 + 2 + 0 + 0 + 0 - 10); // = 3
    expect(f.skill.level).toBe(1);
    expect(f.skill.bonus).toBe(2);
    expect(f.rank.bonus).toBe(0);
    expect(f.difficulty.dc).toBe(10);
  });

  it('Lv 5 skill → +10 skill bonus', () => {
    const crew = mkCrew();
    crew.skills.Tactical = 5;
    const choice = mkChoice();
    const f = factorBreakdown(crew, choice);
    expect(f.skill.bonus).toBe(10);
  });

  it('reputation match adds +2 when rep ≥ 5', () => {
    const crew = mkCrew();
    crew.reputation.bold = 6;
    const choice = mkChoice({ leans: 'bold' });
    const f = factorBreakdown(crew, choice);
    expect(f.reputation.bonus).toBe(2);
  });

  it('reputation mismatch gives -1 when rep ≤ -5', () => {
    const crew = mkCrew();
    crew.reputation.bold = -6;
    const choice = mkChoice({ leans: 'bold' });
    const f = factorBreakdown(crew, choice);
    expect(f.reputation.bonus).toBe(-1);
  });

  it('neutral rep → 0 bonus', () => {
    const crew = mkCrew();
    crew.reputation.bold = 3;
    const choice = mkChoice({ leans: 'bold' });
    expect(factorBreakdown(crew, choice).reputation.bonus).toBe(0);
  });

  it('relationship bonus floors (respect+trust)/5, clamped ±3', () => {
    const crew = mkCrew();
    crew.relationships.push({
      npcId: 'worf',
      npcName: 'Worf',
      respect: 8,
      trust: 6,
      friendship: 0,
      lastInteraction: '',
    });
    const choice = mkChoice({ involvesNpc: 'worf' });
    // (8+6)/5 = 2.8 → floor 2
    expect(factorBreakdown(crew, choice).relationship.bonus).toBe(2);
  });

  it('relationship clamps to +3 when huge', () => {
    const crew = mkCrew();
    crew.relationships.push({
      npcId: 'worf',
      npcName: 'Worf',
      respect: 10,
      trust: 10,
      friendship: 0,
      lastInteraction: '',
    });
    const choice = mkChoice({ involvesNpc: 'worf' });
    expect(factorBreakdown(crew, choice).relationship.bonus).toBe(3);
  });

  it('relationship clamps to -3 when very negative', () => {
    const crew = mkCrew();
    crew.relationships.push({
      npcId: 'worf',
      npcName: 'Worf',
      respect: -10,
      trust: -10,
      friendship: 0,
      lastInteraction: '',
    });
    const choice = mkChoice({ involvesNpc: 'worf' });
    expect(factorBreakdown(crew, choice).relationship.bonus).toBe(-3);
  });

  it('rank bonus scales with rank', () => {
    const crew = mkCrew();
    crew.rank = Rank.LIEUTENANT;
    const f = factorBreakdown(crew, mkChoice());
    expect(f.rank.bonus).toBe(2);
  });

  it('no skill (null) → 0 skill bonus', () => {
    const crew = mkCrew();
    const choice = mkChoice({ skill: null });
    expect(factorBreakdown(crew, choice).skill.bonus).toBe(0);
  });

  it('missing DC defaults to medium', () => {
    const crew = mkCrew();
    const choice = mkChoice({ dc: undefined });
    expect(factorBreakdown(crew, choice).difficulty.dc).toBe(10);
  });
});

describe('resolveChoice — deterministic bands via seeded RNG', () => {
  // 2d10: rng()*10 floored + 1 each. To get roll=11: d1=6, d2=5 → rng values 0.51, 0.41.
  // Then any RNG call after is for crit roll.
  const avgRoll = seq(0.51, 0.41, 0.99); // roll=11, crit skipped

  it('average roll + Lv1 skill + medium DC → PARTIAL', () => {
    const crew = mkCrew();
    const choice = mkChoice();
    const r = resolveChoice(crew, choice, seq(0.51, 0.41, 0.99));
    expect(r.roll).toBe(11);
    // margin = 11 + 2 + 0 + 0 + 0 - 10 = 3 → PARTIAL
    expect(r.margin).toBe(3);
    expect(r.band).toBe('PARTIAL');
  });

  it('max roll + Lv5 skill → SUCCESS (crit skipped)', () => {
    const crew = mkCrew();
    crew.skills.Tactical = 5;
    const choice = mkChoice();
    // d1=10 (rng 0.95), d2=10 (rng 0.95) → roll=20, crit miss at 0.99
    const r = resolveChoice(crew, choice, seq(0.95, 0.95, 0.99));
    expect(r.roll).toBe(20);
    // margin = 20 + 10 - 10 = 20 → SUCCESS
    expect(r.band).toBe('SUCCESS');
  });

  it('SUCCESS upgrades to CRIT_SUCCESS when crit roll < 3%', () => {
    const crew = mkCrew();
    crew.skills.Tactical = 5;
    const choice = mkChoice();
    // roll 20, then crit-success RNG 0.01 < 0.03 → upgrade
    const r = resolveChoice(crew, choice, seq(0.95, 0.95, 0.01));
    expect(r.band).toBe('CRIT_SUCCESS');
  });

  it('min roll + Lv1 skill → FAILURE', () => {
    const crew = mkCrew();
    const choice = mkChoice({ dc: 'hard' });
    // d1=1 (rng 0.0), d2=1 (rng 0.0) → roll=2
    const r = resolveChoice(crew, choice, seq(0.0, 0.0, 0.99));
    expect(r.roll).toBe(2);
    // margin = 2 + 2 - 15 = -11 → FAILURE
    expect(r.band).toBe('FAILURE');
  });

  it('FAILURE downgrades to CRIT_FAILURE when crit roll < 2%', () => {
    const crew = mkCrew();
    const choice = mkChoice({ dc: 'hard' });
    // roll 2, crit-fail RNG 0.01 < 0.02 → downgrade
    const r = resolveChoice(crew, choice, seq(0.0, 0.0, 0.01));
    expect(r.band).toBe('CRIT_FAILURE');
  });

  it('PARTIAL never crits (crit only triggers on SUCCESS/FAILURE base bands)', () => {
    const crew = mkCrew();
    const choice = mkChoice();
    // roll 11, margin = 3, base PARTIAL, even with 0.01 crit roll it stays
    const r = resolveChoice(crew, choice, seq(0.51, 0.41, 0.01));
    expect(r.band).toBe('PARTIAL');
  });
});

describe('branchFor', () => {
  it('returns success branch for SUCCESS band', () => {
    const choice = mkChoice();
    const { text, consequences } = branchFor(choice, 'SUCCESS');
    expect(text).toBe('success narr');
    expect(consequences).toEqual(['bold+1']);
  });

  it('CRIT_SUCCESS returns success text but appends commendation', () => {
    const choice = mkChoice();
    const { text, consequences } = branchFor(choice, 'CRIT_SUCCESS');
    expect(text).toBe('success narr');
    expect(consequences).toContain('commendation');
    expect(consequences).toContain('bold+1');
  });

  it('CRIT_FAILURE returns failure text + appends reprimand', () => {
    const choice = mkChoice();
    const { text, consequences } = branchFor(choice, 'CRIT_FAILURE');
    expect(text).toBe('failure narr');
    expect(consequences).toContain('reprimand');
    expect(consequences).toContain('bold-1');
  });

  it('falls back to text + flat consequences when per-band fields missing (legacy choice)', () => {
    const legacy: Choice = {
      id: 'A',
      text: 'legacy text',
      tags: [],
      consequences: ['cautious+1'],
      // no per-band fields
    };
    const r = branchFor(legacy, 'PARTIAL');
    expect(r.text).toBe('legacy text');
    expect(r.consequences).toEqual(['cautious+1']);
  });
});

describe('bandProbabilities', () => {
  it('returns distribution that sums to ~1', () => {
    const crew = mkCrew();
    const choice = mkChoice();
    const probs = bandProbabilities(crew, choice, 2000);
    const sum = Object.values(probs).reduce((a, b) => a + b, 0);
    expect(sum).toBeGreaterThan(0.99);
    expect(sum).toBeLessThan(1.01);
  });

  it('high-skill crew has higher success rate than low-skill', () => {
    const weakCrew = mkCrew();
    const strongCrew = mkCrew();
    strongCrew.skills.Tactical = 5;
    const choice = mkChoice();

    const weak = bandProbabilities(weakCrew, choice, 3000);
    const strong = bandProbabilities(strongCrew, choice, 3000);

    const weakWin = weak.CRIT_SUCCESS + weak.SUCCESS;
    const strongWin = strong.CRIT_SUCCESS + strong.SUCCESS;
    expect(strongWin).toBeGreaterThan(weakWin);
  });

  it('crit tails roughly match configured rates over large samples', () => {
    const crew = mkCrew();
    crew.skills.Tactical = 5;
    const easyChoice = mkChoice({ dc: 'easy' });
    const probs = bandProbabilities(crew, easyChoice, 20000);
    // On an easy DC with Lv5 skill, nearly all rolls land SUCCESS; crit tail should be ~3%.
    // Allow wide tolerance — this is statistical.
    const critRate = probs.CRIT_SUCCESS / (probs.CRIT_SUCCESS + probs.SUCCESS);
    expect(critRate).toBeGreaterThan(0.015);
    expect(critRate).toBeLessThan(0.045);
  });
});
