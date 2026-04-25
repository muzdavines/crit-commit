import { CCGCard, CrewMember } from '../types.js';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RARITY_PRICES: Record<Rarity, number> = {
  common: 40,
  rare: 100,
  epic: 250,
  legendary: 600,
};

export type CanBuyReason =
  | 'not_for_sale'
  | 'insufficient_credits'
  | 'already_at_cap';

export interface CanBuyResult {
  ok: boolean;
  reason?: CanBuyReason;
}

/**
 * Max copies a crew may own of a given card. Hearthstone convention —
 * legendaries cap at 1, everything else at 2.
 */
export function copyCap(card: CCGCard): number {
  return card.rarity === 'legendary' ? 1 : 2;
}

/**
 * Pure check: can this crewmember buy this card right now?
 */
export function canBuy(crew: CrewMember, card: CCGCard): CanBuyResult {
  if (!card.purchasable || typeof card.purchasePrice !== 'number') {
    return { ok: false, reason: 'not_for_sale' };
  }
  if (crew.dutyCredits < card.purchasePrice) {
    return { ok: false, reason: 'insufficient_credits' };
  }
  const owned = (crew.ownedCards ?? {})[card.id] ?? 0;
  if (owned >= copyCap(card)) {
    return { ok: false, reason: 'already_at_cap' };
  }
  return { ok: true };
}

/**
 * Mutating purchase. On success, deducts credits and increments owned count.
 * On failure, returns the same reason shape as canBuy and leaves crew untouched.
 */
export function buyCard(crew: CrewMember, card: CCGCard): CanBuyResult {
  const check = canBuy(crew, card);
  if (!check.ok) return check;

  crew.dutyCredits -= card.purchasePrice!;
  if (!crew.ownedCards) crew.ownedCards = {};
  crew.ownedCards[card.id] = (crew.ownedCards[card.id] ?? 0) + 1;
  return { ok: true };
}
