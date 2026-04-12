import { describe, it, expect } from 'vitest';
import { RNG } from '../engine/rng.js';

describe('RNG', () => {
  it('same seed produces same sequence', () => {
    const rng1 = new RNG(42);
    const rng2 = new RNG(42);

    for (let i = 0; i < 100; i++) {
      expect(rng1.rnd(100)).toBe(rng2.rnd(100));
    }
  });

  it('rnd(max) always returns 1..max', () => {
    const rng = new RNG(12345);
    for (let i = 0; i < 1000; i++) {
      const val = rng.rnd(6);
      expect(val).toBeGreaterThanOrEqual(1);
      expect(val).toBeLessThanOrEqual(6);
    }
  });

  it('rnd0(max) always returns 0..max-1', () => {
    const rng = new RNG(54321);
    for (let i = 0; i < 1000; i++) {
      const val = rng.rnd0(6);
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThanOrEqual(5);
    }
  });

  it('distribution is roughly uniform over 10000 rolls', () => {
    const rng = new RNG(999);
    const max = 6;
    const counts = new Array(max).fill(0);

    for (let i = 0; i < 10000; i++) {
      counts[rng.rnd0(max)]++;
    }

    // Each bucket should have roughly 10000/6 ≈ 1667 entries
    // Allow ±20% variance
    const expected = 10000 / max;
    const tolerance = expected * 0.2;

    counts.forEach((count) => {
      expect(count).toBeGreaterThan(expected - tolerance);
      expect(count).toBeLessThan(expected + tolerance);
    });
  });

  it('different seeds produce different sequences', () => {
    const rng1 = new RNG(111);
    const rng2 = new RNG(222);

    let same = 0;
    for (let i = 0; i < 100; i++) {
      if (rng1.rnd(100) === rng2.rnd(100)) {
        same++;
      }
    }

    // Should have very few collisions (expect ~10% by chance)
    expect(same).toBeLessThan(30);
  });

  it('getState and setState preserve state', () => {
    const rng = new RNG(777);
    const val1 = rng.rnd(100);
    const val2 = rng.rnd(100);

    const state = rng.getState();

    const rng2 = new RNG(999);
    rng2.setState(state);

    expect(rng2.rnd(100)).toBe(rng.rnd(100));
  });

  it('handles edge case: rnd(1) always returns 1', () => {
    const rng = new RNG(100);
    for (let i = 0; i < 100; i++) {
      expect(rng.rnd(1)).toBe(1);
    }
  });

  it('handles edge case: rnd0(1) always returns 0', () => {
    const rng = new RNG(200);
    for (let i = 0; i < 100; i++) {
      expect(rng.rnd0(1)).toBe(0);
    }
  });
});
