import { describe, it, expect } from 'vitest';
import { calculateCreditsFromTokens } from '../server/duty-credits.js';

describe('Duty Credits', () => {
  it('awards 1 credit per 200 tokens', () => {
    expect(calculateCreditsFromTokens(200)).toBe(1);
    expect(calculateCreditsFromTokens(400)).toBe(2);
    expect(calculateCreditsFromTokens(1000)).toBe(5);
  });
  it('rounds down partial credits', () => {
    expect(calculateCreditsFromTokens(199)).toBe(0);
    expect(calculateCreditsFromTokens(350)).toBe(1);
  });
  it('caps at 25', () => {
    expect(calculateCreditsFromTokens(100000)).toBe(25);
  });
  it('handles zero and negative', () => {
    expect(calculateCreditsFromTokens(0)).toBe(0);
    expect(calculateCreditsFromTokens(-100)).toBe(0);
  });
});
