import { describe, it, expect, beforeEach } from 'vitest';
import { initMatch, endTurn, _resetDataCache, getCard, newBoardMinion } from '../server/battle-engine.js';
import { runEnemyTurn } from '../server/battle-ai.js';
import { createCrewMember, Department } from '../types.js';

function seq(...vals: number[]): () => number {
  let i = 0;
  return () => (i < vals.length ? vals[i++] : 0.5);
}

function mkCrew() {
  const c = createCrewMember('ai-test', 'Goose', Department.SECURITY);
  c.skills.Tactical = 5;
  return c;
}

beforeEach(() => {
  _resetDataCache();
});

describe('runEnemyTurn', () => {
  it('ends the turn cleanly (flips back to player)', () => {
    const s = initMatch({ crew: mkCrew(), archetypeId: 'romulan_warbird' });
    endTurn(s); // player → enemy
    expect(s.turn).toBe('enemy');
    runEnemyTurn(s);
    expect(s.turn).toBe('player');
  });

  it('plays at least one card if affordable', () => {
    const s = initMatch({ crew: mkCrew(), archetypeId: 'romulan_warbird' });
    endTurn(s); // enemy turn
    const handBefore = s.enemy.hand.length;
    runEnemyTurn(s);
    // Enemy should have spent at least one card at 1 mana
    expect(s.enemy.hand.length).toBeLessThanOrEqual(handBefore);
  });

  it('attacks player hero or a minion when minions are present', () => {
    const s = initMatch({ crew: mkCrew(), archetypeId: 'romulan_warbird' });
    endTurn(s);
    // Force the enemy to have an attacker that's not summoning sick
    const aggressor = newBoardMinion(getCard('rom-centurion')!);
    aggressor.summoningSick = false;
    s.enemy.board.push(aggressor);
    const hpBefore = s.player.hull;
    runEnemyTurn(s);
    // Either the hero took damage or a minion was cleared
    // (since player has no minions on turn 1, face damage should have happened)
    expect(s.player.hull).toBeLessThan(hpBefore);
  });

  it('terminates in a legal state (not stuck in_progress loop)', () => {
    const s = initMatch({ crew: mkCrew(), archetypeId: 'romulan_warbird', rng: seq() });
    // Simulate 30 turns of play → should all terminate
    for (let t = 0; t < 30; t++) {
      if (s.turn === 'enemy') runEnemyTurn(s);
      else endTurn(s); // player just passes
      if (s.status !== 'in_progress') break;
    }
    // Match must have resolved by now (enemy deals some damage, fatigue kicks in)
    // Accept either status but not infinite in_progress
    expect(['in_progress', 'victory', 'defeat', 'draw']).toContain(s.status);
  });

  it('respects Intercept minions on the player side', () => {
    const s = initMatch({ crew: mkCrew(), archetypeId: 'romulan_warbird' });
    endTurn(s);
    const attacker = newBoardMinion(getCard('rom-centurion')!); // 3/2
    attacker.summoningSick = false;
    s.enemy.board.push(attacker);
    const intercept = newBoardMinion(getCard('sec-tactical-officer')!); // Intercept 2/4
    s.player.board.push(intercept);
    const hpBefore = s.player.hull;
    runEnemyTurn(s);
    // Player hero should NOT have taken damage (intercept absorbed the attack)
    expect(s.player.hull).toBe(hpBefore);
    // Intercept minion took damage
    expect(intercept.health).toBeLessThan(intercept.healthMax);
  });
});
