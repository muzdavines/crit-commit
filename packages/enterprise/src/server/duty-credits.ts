import { CREDITS_PER_200_TOKENS, MAX_CREDITS_PER_REPORT } from '../constants.js';

export function calculateCreditsFromTokens(estimatedTokens: number): number {
  if (estimatedTokens <= 0) return 0;
  const raw = Math.floor(estimatedTokens / 200) * CREDITS_PER_200_TOKENS;
  return Math.min(raw, MAX_CREDITS_PER_REPORT);
}
