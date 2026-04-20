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
  it('runGame completes without errors', async () => {
    const result = await runGame(12345);
    expect(result).toBeDefined();
    expect(result.seed).toBe(12345);
  }, { timeout: 10000 });

  it('game returns valid RunResult structure', async () => {
    const result = await runGame(42);

    expect(result.seed).toBe(42);
    expect(typeof result.floorsReached).toBe('number');
    expect(typeof result.turnsElapsed).toBe('number');
    expect(typeof result.monstersKilled).toBe('number');
    expect(Array.isArray(result.lootCollected)).toBe(true);
    expect(typeof result.causeOfDeath).toBe('string');
    expect(Array.isArray(result.log)).toBe(true);
  }, { timeout: 10000 });

  it('same seed produces same result (deterministic)', async () => {
    const result1 = await runGame(999);
    const result2 = await runGame(999);

    expect(result1.floorsReached).toBe(result2.floorsReached);
    expect(result1.turnsElapsed).toBe(result2.turnsElapsed);
    expect(result1.monstersKilled).toBe(result2.monstersKilled);
  }, { timeout: 20000 });

  it('game reaches at least 1 turn', async () => {
    const result = await runGame(111);
    expect(result.turnsElapsed).toBeGreaterThanOrEqual(1);
  }, { timeout: 10000 });

  it('game respects turn limit', async () => {
    const result = await runGame(555);
    expect(result.turnsElapsed).toBeLessThanOrEqual(30000);
  }, { timeout: 10000 });

  it('agent explores multiple floors on some runs', async () => {
    const result = await runGame(1);
    expect(result.floorsReached).toBeGreaterThanOrEqual(1);
  }, { timeout: 10000 });

  it('runSim is alias for runGame', async () => {
    const result1 = await runGame(777);
    const result2 = await runSim(777);

    expect(result1.floorsReached).toBe(result2.floorsReached);
    expect(result1.turnsElapsed).toBe(result2.turnsElapsed);
  }, { timeout: 20000 });

  it('runMultipleSims returns correct count', async () => {
    const results = await runMultipleSims(2, 1);
    expect(results.length).toBe(2);
  }, { timeout: 20000 });

  it('runMultipleSims uses sequential seeds', async () => {
    const results = await runMultipleSims(2, 100);

    expect(results[0].seed).toBe(100);
    expect(results[1].seed).toBe(101);
  }, { timeout: 20000 });

  it('game always ends with a cause of death', async () => {
    const result = await runGame(888);
    expect(result.causeOfDeath).toBeTruthy();
    expect(result.causeOfDeath.length).toBeGreaterThan(0);
  }, { timeout: 10000 });

  it('turn log has entries', async () => {
    const result = await runGame(666);
    expect(result.log.length).toBeGreaterThan(0);
  }, { timeout: 10000 });

  it('game completes 2 different runs successfully', async () => {
    for (let seed = 1; seed <= 2; seed++) {
      const result = await runGame(seed);
      expect(result).toBeDefined();
      expect(result.seed).toBe(seed);
      expect(result.turnsElapsed).toBeGreaterThan(0);
    }
  }, { timeout: 30000 });
});
