import { describe, it, expect } from 'vitest';
import { canBuy, buyCard, RARITY_PRICES } from '../server/card-shop.js';
import { createCrewMember, Department, CCGCard } from '../types.js';

function mkPurchasable(overrides: Partial<CCGCard> = {}): CCGCard {
  return {
    id: 'sec-test-card',
    name: 'Test Card',
    type: 'spell',
    cost: 2,
    department: Department.SECURITY,
    tier: 1,
    rarity: 'common',
    text: 'A test card.',
    purchasable: true,
    purchasePrice: 40,
    ...overrides,
  };
}

describe('RARITY_PRICES', () => {
  it('matches the agreed ladder', () => {
    expect(RARITY_PRICES.common).toBe(40);
    expect(RARITY_PRICES.rare).toBe(100);
    expect(RARITY_PRICES.epic).toBe(250);
    expect(RARITY_PRICES.legendary).toBe(600);
  });
});

describe('canBuy', () => {
  it('returns ok for an affordable, unowned purchasable card', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.dutyCredits = 40;
    expect(canBuy(crew, mkPurchasable())).toEqual({ ok: true });
  });

  it('rejects non-purchasable cards', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.dutyCredits = 1000;
    const notForSale = { ...mkPurchasable(), purchasable: false };
    expect(canBuy(crew, notForSale)).toEqual({ ok: false, reason: 'not_for_sale' });
  });

  it('rejects when credits are insufficient', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.dutyCredits = 39;
    expect(canBuy(crew, mkPurchasable())).toEqual({ ok: false, reason: 'insufficient_credits' });
  });

  it('rejects a legendary already owned (1-of cap)', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.dutyCredits = 10000;
    crew.ownedCards['sec-test-card'] = 1;
    const legendary = mkPurchasable({ rarity: 'legendary', purchasePrice: 600 });
    expect(canBuy(crew, legendary)).toEqual({ ok: false, reason: 'already_at_cap' });
  });

  it('rejects a non-legendary already at 2-of cap', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.dutyCredits = 10000;
    crew.ownedCards['sec-test-card'] = 2;
    expect(canBuy(crew, mkPurchasable())).toEqual({ ok: false, reason: 'already_at_cap' });
  });

  it('allows a second copy of a non-legendary', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.dutyCredits = 10000;
    crew.ownedCards['sec-test-card'] = 1;
    expect(canBuy(crew, mkPurchasable())).toEqual({ ok: true });
  });
});

describe('buyCard', () => {
  it('deducts credits and increments owned count on success', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.dutyCredits = 100;
    const r = buyCard(crew, mkPurchasable());
    expect(r.ok).toBe(true);
    expect(crew.dutyCredits).toBe(60);
    expect(crew.ownedCards['sec-test-card']).toBe(1);
  });

  it('does not mutate crew when canBuy fails', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.dutyCredits = 10;
    const before = { credits: crew.dutyCredits, owned: { ...crew.ownedCards } };
    const r = buyCard(crew, mkPurchasable());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('insufficient_credits');
    expect(crew.dutyCredits).toBe(before.credits);
    expect(crew.ownedCards).toEqual(before.owned);
  });

  it('legendary purchase caps at 1 copy', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.dutyCredits = 10000;
    const legendary = mkPurchasable({ rarity: 'legendary', purchasePrice: 600 });
    expect(buyCard(crew, legendary).ok).toBe(true);
    expect(crew.ownedCards['sec-test-card']).toBe(1);
    const second = buyCard(crew, legendary);
    expect(second).toEqual({ ok: false, reason: 'already_at_cap' });
    expect(crew.ownedCards['sec-test-card']).toBe(1);
  });
});
