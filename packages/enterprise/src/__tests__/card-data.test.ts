import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { RARITY_PRICES } from '../server/card-shop.js';

const thisFile = fileURLToPath(import.meta.url);
const dataPath = path.join(path.dirname(thisFile), '..', 'data', 'battle-decks.json');
const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as {
  cards: Record<string, any>;
};

const PURCHASABLE_IDS = [
  'sec-jr-tactical-analyst',
  'sec-ready-room-briefing',
  'sec-phaser-cycle',
  'sec-transporter-ambush',
  'sec-shield-escort',
  'sec-red-alert-drill',
  'sec-worf-fire-at-will',
  'sec-worf-boarding-party',
  'sec-worf-brace-for-impact',
  'sec-leg-picard',
  'sec-leg-worf',
  'sec-leg-riker',
  'sec-leg-data',
];

describe('Purchasable card data', () => {
  for (const id of PURCHASABLE_IDS) {
    it(`${id} exists and is properly flagged`, () => {
      const card = data.cards[id];
      expect(card, `missing ${id}`).toBeDefined();
      expect(card.purchasable).toBe(true);
      expect(typeof card.purchasePrice).toBe('number');
      expect(card.purchasePrice).toBe(RARITY_PRICES[card.rarity as keyof typeof RARITY_PRICES]);
      expect(card.department).toBe('Security');
    });
  }

  it('sec-boarding-team exists and is deckExclude', () => {
    const card = data.cards['sec-boarding-team'];
    expect(card, 'missing sec-boarding-team').toBeDefined();
    expect(card.deckExclude).toBe(true);
    expect(card.purchasable).toBeFalsy();
  });

  it('existing Security cards remain non-purchasable (regression check)', () => {
    const preexisting = ['sec-tactical-ensign', 'sec-security-detail', 'sec-phaser-bank', 'sec-worf'];
    for (const id of preexisting) {
      const card = data.cards[id];
      expect(card, `missing ${id}`).toBeDefined();
      expect(card.purchasable ?? false).toBe(false);
    }
  });
});
