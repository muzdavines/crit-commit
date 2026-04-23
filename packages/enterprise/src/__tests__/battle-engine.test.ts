import { describe, it, expect, beforeAll } from 'vitest';
import {
  initBattleState,
  cardToChoice,
  applyOutcome,
  advancePhase,
  computeOutcome,
  availableCards,
  drawHand,
  outcomeForBand,
  HAND_SIZE,
} from '../server/battle-engine.js';
import { createCrewMember, Department, BattleCard, BattleState, PHASE_ORDER } from '../types.js';

function mkCard(overrides: Partial<BattleCard> = {}): BattleCard {
  return {
    id: 'test-card',
    name: 'Test Card',
    department: Department.SECURITY,
    tier: 1,
    skill: 'Tactical',
    phases: ['contact'],
    dc: 'medium',
    leans: null,
    tags: [],
    outcomes: {
      success: { text: 'ok', effects: { enemyHull: 10 }, consequences: ['bold+1'] },
      partial: { text: 'mixed', effects: { enemyHull: 5, shield: -3 }, consequences: [] },
      silverLining: { text: 'silver', effects: { shield: -2, nextPhaseBuff: { damageBonus: 4, label: 'spotted' } }, consequences: ['skill_Tactical+1'] },
      failure: { text: 'fail', effects: { shield: -8, hull: -2 }, consequences: ['reprimand'] },
    },
    ...overrides,
  };
}

function mkState(): BattleState {
  return initBattleState({
    crewId: 'c1',
    department: Department.SECURITY,
    enemy: { name: 'Warbird', classification: 'Romulan Warbird', description: 'dangerous', hull: 100, hullMax: 100 },
    setting: 'Neutral Zone',
    directives: {
      approach: 'Stand ready',
      contact: 'Return fire',
      climax: 'Hit their core',
      aftermath: 'Assess damage',
    },
  });
}

describe('initBattleState', () => {
  it('initializes with full shields/hull and approach phase', () => {
    const s = mkState();
    expect(s.phase).toBe('approach');
    expect(s.shield).toBe(100);
    expect(s.hull).toBe(100);
    expect(s.enemy.hull).toBe(100);
    expect(s.log).toEqual([]);
    expect(s.casualties).toBe(0);
  });
});

describe('cardToChoice', () => {
  it('maps a card to a Choice with per-band text and consequences', () => {
    const card = mkCard();
    const ch = cardToChoice(card);
    expect(ch.skill).toBe('Tactical');
    expect(ch.dc).toBe('medium');
    expect(ch.successText).toBe('ok');
    expect(ch.successConsequences).toEqual(['bold+1']);
    expect(ch.partialText).toBe('mixed');
    expect(ch.silverLiningText).toBe('silver');
    expect(ch.failureText).toBe('fail');
    expect(ch.failureConsequences).toEqual(['reprimand']);
  });
});

describe('applyOutcome', () => {
  it('SUCCESS band damages enemy, dings shields lightly', () => {
    const s = mkState();
    const card = mkCard();
    applyOutcome(s, card, 'SUCCESS', 12);
    expect(s.enemy.hull).toBe(90);
    // success has no shield effect in fixture
    expect(s.shield).toBe(100);
    expect(s.log).toHaveLength(1);
    expect(s.log[0].band).toBe('SUCCESS');
  });

  it('CRIT_SUCCESS amplifies effects 1.5x', () => {
    const s = mkState();
    const card = mkCard();
    applyOutcome(s, card, 'CRIT_SUCCESS', 20);
    expect(s.enemy.hull).toBe(100 - 15); // 10 * 1.5 = 15
  });

  it('FAILURE absorbs hull damage through shields first', () => {
    const s = mkState();
    const card = mkCard();
    applyOutcome(s, card, 'FAILURE', -12);
    // shield -8, then hull takes -2 but shield has 92 → all absorbed
    expect(s.shield).toBe(100 - 8 - 2);
    expect(s.hull).toBe(100);
  });

  it('hull takes damage when shield is 0', () => {
    const s = mkState();
    s.shield = 0;
    const card = mkCard();
    applyOutcome(s, card, 'FAILURE', -12);
    expect(s.shield).toBe(0);
    expect(s.hull).toBe(98);
  });

  it('SILVER_LINING stashes a pending buff for next phase', () => {
    const s = mkState();
    const card = mkCard();
    applyOutcome(s, card, 'SILVER_LINING', -3);
    expect(s.pendingBuff.damageBonus).toBe(4);
    expect(s.pendingBuff.labels).toContain('spotted');
  });

  it('pending buff adds to enemy damage on next card and is consumed', () => {
    const s = mkState();
    const setup = mkCard({ id: 'setup' });
    applyOutcome(s, setup, 'SILVER_LINING', -3);
    expect(s.pendingBuff.damageBonus).toBe(4);

    const attacker = mkCard({ id: 'attack' });
    applyOutcome(s, attacker, 'SUCCESS', 12);
    // base enemyHull 10 + pendingBuff 4 = 14
    expect(s.enemy.hull).toBe(100 - 14);
    // buff consumed
    expect(s.pendingBuff.damageBonus).toBe(0);
  });

  it('CRIT_FAILURE amplifies failure effects', () => {
    const s = mkState();
    s.shield = 0;
    const card = mkCard();
    applyOutcome(s, card, 'CRIT_FAILURE', -25);
    // failure: shield -8 (absorbed zero since shield=0), hull -2 → amplify 1.5x → hull -3
    expect(s.hull).toBe(97);
  });

  it('clamps enemy hull at 0 and own hull at 0', () => {
    const s = mkState();
    s.enemy.hull = 5;
    s.hull = 3;
    s.shield = 0;
    const bigHit = mkCard({
      outcomes: {
        ...mkCard().outcomes,
        success: { text: 'boom', effects: { enemyHull: 50 }, consequences: [] },
        failure: { text: 'dead', effects: { hull: -50 }, consequences: [] },
      },
    });
    applyOutcome(s, bigHit, 'SUCCESS', 30);
    expect(s.enemy.hull).toBe(0);
  });

  it('clamps at zero — hull cannot go negative', () => {
    const s = mkState();
    s.hull = 3;
    s.shield = 0;
    const huge = mkCard({
      outcomes: {
        ...mkCard().outcomes,
        failure: { text: 'x', effects: { hull: -50 }, consequences: [] },
      },
    });
    applyOutcome(s, huge, 'FAILURE', -30);
    expect(s.hull).toBe(0);
  });
});

describe('advancePhase', () => {
  it('cycles approach → contact → climax → aftermath then null', () => {
    const s = mkState();
    expect(advancePhase(s)).toBe('contact');
    expect(advancePhase(s)).toBe('climax');
    expect(advancePhase(s)).toBe('aftermath');
    expect(advancePhase(s)).toBeNull();
    expect(s.phase).toBe('aftermath');
  });
});

describe('computeOutcome', () => {
  it('victory when enemy hull hits 0', () => {
    const s = mkState();
    s.enemy.hull = 0;
    const r = computeOutcome(s);
    expect(r.status).toBe('victory');
    expect(r.evalDelta).toBeGreaterThan(0);
  });

  it('defeat when own hull hits 0', () => {
    const s = mkState();
    s.hull = 0;
    const r = computeOutcome(s);
    expect(r.status).toBe('defeat');
    expect(r.evalDelta).toBeLessThan(0);
    expect(r.consequences).toContain('reprimand');
  });

  it('disengage at end with hull > 20% and enemy still alive', () => {
    const s = mkState();
    s.hull = 50;
    const r = computeOutcome(s);
    expect(r.status).toBe('disengage');
    expect(r.evalDelta).toBe(2);
  });

  it('defeat when hull is below 20% at end (bruising defeat)', () => {
    const s = mkState();
    s.hull = 10;
    s.enemy.hull = 30;
    const r = computeOutcome(s);
    expect(r.status).toBe('defeat');
  });

  it('casualty penalty applied at 5+', () => {
    const s = mkState();
    s.enemy.hull = 0;
    s.casualties = 6;
    const r = computeOutcome(s);
    // base victory reward would be +5 to +15, casualty -3
    expect(r.evalDelta).toBeGreaterThan(0);
    expect(r.evalDelta).toBeLessThan(13);
  });

  it('commendation on clean victory (>50% total remaining)', () => {
    const s = mkState();
    s.enemy.hull = 0;
    s.shield = 80;
    s.hull = 80;
    const r = computeOutcome(s);
    expect(r.consequences).toContain('commendation');
  });
});

describe('availableCards + drawHand', () => {
  it('returns tier-1 cards for a fresh crew', () => {
    const crew = createCrewMember('c1', 'Test', Department.SECURITY);
    const cards = availableCards(crew, 'contact');
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      expect(c.tier).toBe(1);
    }
  });

  it('unlocks tier 2 at skill level 2', () => {
    const crew = createCrewMember('c1', 'Test', Department.SECURITY);
    crew.skills.Tactical = 3;
    const cards = availableCards(crew, 'contact');
    const tiers = new Set(cards.map((c) => c.tier));
    expect(tiers.has(1)).toBe(true);
    expect(tiers.has(2)).toBe(true);
  });

  it('unlocks tier 3 at skill level 4', () => {
    const crew = createCrewMember('c1', 'Test', Department.SECURITY);
    crew.skills.Tactical = 5;
    const cards = availableCards(crew, 'climax');
    const tiers = new Set(cards.map((c) => c.tier));
    expect(tiers.has(3)).toBe(true);
  });

  it('drawHand returns up to HAND_SIZE cards', () => {
    const crew = createCrewMember('c1', 'Test', Department.SECURITY);
    crew.skills.Tactical = 5;
    const hand = drawHand(crew, 'contact');
    expect(hand.length).toBeGreaterThan(0);
    expect(hand.length).toBeLessThanOrEqual(HAND_SIZE);
  });

  it('drawHand respects phase filter', () => {
    const crew = createCrewMember('c1', 'Test', Department.SECURITY);
    crew.skills.Tactical = 5;
    const hand = drawHand(crew, 'approach');
    for (const card of hand) {
      expect(card.phases).toContain('approach');
    }
  });
});

describe('outcomeForBand', () => {
  it('returns base outcome for non-crit bands', () => {
    const card = mkCard();
    expect(outcomeForBand(card, 'SUCCESS').effects.enemyHull).toBe(10);
    expect(outcomeForBand(card, 'PARTIAL').effects.enemyHull).toBe(5);
  });

  it('scales crit bands 1.5x', () => {
    const card = mkCard();
    expect(outcomeForBand(card, 'CRIT_SUCCESS').effects.enemyHull).toBe(15);
  });
});

describe('battle flow integration', () => {
  it('plays a full 4-phase battle and scores', () => {
    const s = mkState();
    const card = mkCard({ phases: ['approach', 'contact', 'climax', 'aftermath'] });

    applyOutcome(s, card, 'SUCCESS', 12);
    advancePhase(s);
    applyOutcome(s, card, 'SUCCESS', 12);
    advancePhase(s);
    applyOutcome(s, card, 'SUCCESS', 12);
    advancePhase(s);
    applyOutcome(s, card, 'SUCCESS', 12);
    const done = advancePhase(s); // should be null
    expect(done).toBeNull();

    // 4 x 10 enemy damage = 40 damage
    expect(s.enemy.hull).toBe(60);
    expect(s.log).toHaveLength(4);

    const outcome = computeOutcome(s);
    expect(outcome.status).toBe('disengage');
  });
});
