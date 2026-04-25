import { describe, it, expect } from 'vitest';
import { parseOutcomeResponse, buildOutcomeUserTurn, OutcomeFactors } from '../server/outcome-prompts.js';

describe('parseOutcomeResponse', () => {
  it('extracts text + consequences from standard format', () => {
    const input = `The Cardassian's shoulders stiffen — you've struck a nerve. He concedes the manifest discrepancy but will remember this conversation.
CONSEQUENCES: direct+1, rel_gul_evek_respect+1, rel_gul_evek_trust-1`;
    const r = parseOutcomeResponse(input);
    expect(r.text).toBe("The Cardassian's shoulders stiffen — you've struck a nerve. He concedes the manifest discrepancy but will remember this conversation.");
    expect(r.consequences).toEqual(['direct+1', 'rel_gul_evek_respect+1', 'rel_gul_evek_trust-1']);
  });

  it('handles multi-paragraph prose', () => {
    const input = `You grip the console.

The ship shudders.
CONSEQUENCES: cautious+1`;
    const r = parseOutcomeResponse(input);
    expect(r.text).toBe('You grip the console.\n\nThe ship shudders.');
    expect(r.consequences).toEqual(['cautious+1']);
  });

  it('returns empty consequences when missing', () => {
    const input = `The attempt fizzles out with little drama.`;
    const r = parseOutcomeResponse(input);
    expect(r.text).toBe('The attempt fizzles out with little drama.');
    expect(r.consequences).toEqual([]);
  });

  it('tolerates extra whitespace around CONSEQUENCES line', () => {
    const input = `A close call.

  CONSEQUENCES:  bold+1 ,  commendation
`;
    const r = parseOutcomeResponse(input);
    expect(r.text).toBe('A close call.');
    expect(r.consequences).toEqual(['bold+1', 'commendation']);
  });

  it('strips leading/trailing markdown bold wrappers on the prose', () => {
    const input = `**You made it.** The attempt succeeds.
CONSEQUENCES: direct+1`;
    const r = parseOutcomeResponse(input);
    expect(r.text).toContain('made it.');
    expect(r.consequences).toEqual(['direct+1']);
  });

  it('handles lowercase "consequences:" label gracefully (case-insensitive)', () => {
    const input = `Short result here.
consequences: bold-1`;
    const r = parseOutcomeResponse(input);
    expect(r.consequences).toEqual(['bold-1']);
  });
});

describe('buildOutcomeUserTurn', () => {
  const baseFactors: OutcomeFactors = {
    skill: { name: 'Tactical', level: 3, bonus: 6 },
    reputation: { lean: 'bold', score: 5, bonus: 2 },
    relationship: { npcId: 'worf', npcName: 'Worf', score: 8, bonus: 1 },
    rank: { rank: 'Ensign', bonus: 0 },
    difficulty: { label: 'hard', dc: 15 },
    expectedMargin: 5,
  };

  it('includes the choice id, text, and band label', () => {
    const out = buildOutcomeUserTurn({
      choiceId: 'A',
      choiceText: 'Confront him',
      band: 'PARTIAL',
      margin: 3,
      roll: 9,
      factors: baseFactors,
    });
    expect(out).toContain('CHOICE A');
    expect(out).toContain('Confront him');
    expect(out).toContain('PARTIAL SUCCESS');
    expect(out).toContain('1d20 = 9');
    expect(out).toContain('margin +3');
  });

  it('lists only non-zero modifiers in the breakdown', () => {
    const lean: OutcomeFactors = {
      ...baseFactors,
      reputation: { lean: null, score: 0, bonus: 0 },
      relationship: { npcId: null, npcName: null, score: 0, bonus: 0 },
      rank: { rank: 'Ensign', bonus: 0 },
    };
    const out = buildOutcomeUserTurn({
      choiceId: 'B',
      choiceText: 'X',
      band: 'SUCCESS',
      margin: 10,
      roll: 15,
      factors: lean,
    });
    // Only skill + DC should appear
    expect(out).toContain('Tactical Lv 3 (+6)');
    expect(out).toContain('hard DC 15');
    expect(out).not.toContain('rep');
    expect(out).not.toContain('Worf');
  });

  it('shows CRITICAL SUCCESS / CRITICAL FAILURE labels', () => {
    const critSucc = buildOutcomeUserTurn({
      choiceId: 'A', choiceText: 'x', band: 'CRIT_SUCCESS', margin: 20, roll: 20, factors: baseFactors,
    });
    expect(critSucc).toContain('CRITICAL SUCCESS');

    const critFail = buildOutcomeUserTurn({
      choiceId: 'A', choiceText: 'x', band: 'CRIT_FAILURE', margin: -15, roll: 2, factors: baseFactors,
    });
    expect(critFail).toContain('CRITICAL FAILURE');
    expect(critFail).toContain('margin -15');
  });

  it('adds a Natural 20 drama hint on roll=20', () => {
    const out = buildOutcomeUserTurn({
      choiceId: 'A', choiceText: 'x', band: 'CRIT_SUCCESS', margin: 10, roll: 20, factors: baseFactors,
    });
    expect(out).toContain('Natural 20');
    expect(out).toContain('exceptional');
  });

  it('adds a Natural 1 drama hint on roll=1', () => {
    const out = buildOutcomeUserTurn({
      choiceId: 'B', choiceText: 'x', band: 'CRIT_FAILURE', margin: -9, roll: 1, factors: baseFactors,
    });
    expect(out).toContain('Natural 1');
    expect(out).toContain('catastrophic');
  });

  it('does NOT add drama hint on non-natural rolls', () => {
    const out = buildOutcomeUserTurn({
      choiceId: 'A', choiceText: 'x', band: 'SUCCESS', margin: 10, roll: 15, factors: baseFactors,
    });
    expect(out).not.toContain('Natural 20');
    expect(out).not.toContain('Natural 1');
  });
});
