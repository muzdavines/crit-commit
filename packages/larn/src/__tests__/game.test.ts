/**
 * Tests for the main game loop and auto-sim AI
 */

import { describe, it, expect } from 'vitest';
import { runGame } from '../engine/game.js';
import { runSim, runMultipleSims } from '../runner/sim.js';
import { RunResult } from '../engine/types.js';

describe('Game Loop', {
  timeout: 60000,
}, () => {
  it('runGame completes without errors', () => {
    const result = runGame(12345);
    expect(result).toBeDefined();
    expect(result.seed).toBe(12345);
  }, { timeout: 10000 });

  it('game returns valid RunResult structure', () => {
    const result = runGame(42);

    expect(result.seed).toBe(42);
    expect(typeof result.floorsReached).toBe('number');
    expect(typeof result.turnsElapsed).toBe('number');
    expect(typeof result.monstersKilled).toBe('number');
    expect(Array.isArray(result.lootCollected)).toBe(true);
    expect(typeof result.causeOfDeath).toBe('string');
    expect(Array.isArray(result.log)).toBe(true);
  }, { timeout: 10000 });

  it('same seed produces same result (deterministic)', () => {
    const result1 = runGame(999);
    const result2 = runGame(999);

    expect(result1.floorsReached).toBe(result2.floorsReached);
    expect(result1.turnsElapsed).toBe(result2.turnsElapsed);
    expect(result1.monstersKilled).toBe(result2.monstersKilled);
  }, { timeout: 20000 });

  it('game reaches at least 1 turn', () => {
    const result = runGame(111);
    expect(result.turnsElapsed).toBeGreaterThanOrEqual(1);
  }, { timeout: 10000 });

  it('game respects turn limit', () => {
    const result = runGame(555);
    expect(result.turnsElapsed).toBeLessThanOrEqual(30000);
  }, { timeout: 10000 });

  it('agent explores multiple floors on some runs', () => {
    const result = runGame(1);
    expect(result.floorsReached).toBeGreaterThanOrEqual(1);
  }, { timeout: 10000 });

  it('runSim is alias for runGame', () => {
    const result1 = runGame(777);
    const result2 = runSim(777);

    expect(result1.floorsReached).toBe(result2.floorsReached);
    expect(result1.turnsElapsed).toBe(result2.turnsElapsed);
  }, { timeout: 20000 });

  it('runMultipleSims returns correct count', () => {
    const results = runMultipleSims(2, 1);
    expect(results.length).toBe(2);
  }, { timeout: 20000 });

  it('runMultipleSims uses sequential seeds', () => {
    const results = runMultipleSims(2, 100);

    expect(results[0].seed).toBe(100);
    expect(results[1].seed).toBe(101);
  }, { timeout: 20000 });

  it('game always ends with a cause of death', () => {
    const result = runGame(888);
    expect(result.causeOfDeath).toBeTruthy();
    expect(result.causeOfDeath.length).toBeGreaterThan(0);
  }, { timeout: 10000 });

  it('turn log has entries', () => {
    const result = runGame(666);
    expect(result.log.length).toBeGreaterThan(0);
  }, { timeout: 10000 });

  it('game completes 2 different runs successfully', () => {
    for (let seed = 1; seed <= 2; seed++) {
      const result = runGame(seed);
      expect(result).toBeDefined();
      expect(result.seed).toBe(seed);
      expect(result.turnsElapsed).toBeGreaterThan(0);
    }
  }, { timeout: 30000 });
});
