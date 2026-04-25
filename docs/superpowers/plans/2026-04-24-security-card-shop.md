# Security Card Shop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Requisitions shop to the officer view where a deployed crewmember spends duty credits on 13 new Security cards that automatically appear in future Space Battle decks.

**Architecture:** Data-first. 14 new card entries (13 purchasable + 1 summon-only token) are appended to `battle-decks.json`. A new `ownedCards: Record<string, number>` field on `CrewMember` tracks purchases, persisted via the existing `/api/crew` endpoint. The existing `buildPlayerDeck` function is extended to seed owned cards at the top of the 20-card deck and to skip any card flagged `deckExclude`. A new `[6] Requisitions` screen in `game.html` renders the shop grid and drives purchase flow through a shared pure module (`src/server/card-shop.ts`) that validates `canBuy` / `buyCard` semantics. No battle-engine mechanic changes — every new card effect uses `AbilityEffect` variants that already exist.

**Tech Stack:** TypeScript, Node.js, Vitest, Vite dev server, vanilla DOM (no framework).

**Spec:** `docs/superpowers/specs/2026-04-24-security-card-shop-design.md`

---

## File Structure

Files **created**:
- `src/server/card-shop.ts` — Pure purchase validation module (`RARITY_PRICES`, `canBuy`, `buyCard`).
- `src/__tests__/card-shop.test.ts` — Unit tests for purchase validation.
- `src/__tests__/card-data.test.ts` — Data-shape tests for new cards (pricing matches rarity, effects are well-formed).

Files **modified**:
- `src/types.ts` — Add `ownedCards` to `CrewMember`; add `purchasable`, `purchasePrice`, `deckExclude` to `CCGCard`; initialize `ownedCards` in `createCrewMember`.
- `src/data/battle-decks.json` — Append 14 new card entries (13 purchasable Security cards + 1 summon-only `sec-boarding-team`). The `decks.Security` list is **not** changed — new cards enter decks exclusively via ownership.
- `src/server/battle-engine.ts` — Extend `buildPlayerDeck` to seed owned cards first and skip `deckExclude` cards.
- `src/__tests__/battle-engine.test.ts` — Add tests for owned-card seeding and `deckExclude` filtering.
- `src/web/game.ts` — Add `ownedCards` to browser `CrewMember` interface, add `purchasable`/`purchasePrice`/`deckExclude` to browser `CCGCard` interface, add `requisitions` screen type, `[6]` nav handler, `renderRequisitions`, purchase click/confirm flow.
- `src/web/shared.css` — Shop grid and ownership state styles.

---

## Task 1: Extend `CrewMember` type with `ownedCards`

**Files:**
- Modify: `src/types.ts`
- Test: `src/__tests__/narrative-state.test.ts` (existing file has `createCrewMember` coverage)

- [ ] **Step 1: Write the failing test**

Append this test to the existing describe block in `src/__tests__/narrative-state.test.ts` (or create a new describe block at the bottom):

```ts
import { createCrewMember, Department } from '../types.js';

describe('createCrewMember', () => {
  it('initializes ownedCards to an empty object', () => {
    const crew = createCrewMember('crew-test', 'Test', Department.SECURITY);
    expect(crew.ownedCards).toEqual({});
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd packages/enterprise && npx vitest run narrative-state --reporter=verbose 2>&1 | tail -20
```

Expected: FAIL — "Property 'ownedCards' does not exist on type 'CrewMember'" or runtime `undefined`.

- [ ] **Step 3: Add `ownedCards` to the `CrewMember` interface**

Edit `src/types.ts`. Find the `CrewMember` interface and add one field (right after `relationships`):

```ts
export interface CrewMember {
  // ... existing fields ...
  relationships: Relationship[];
  /** cardId → count owned. Used by the Requisitions shop and the deckbuilder. */
  ownedCards: Record<string, number>;
  assignmentsCompleted: number;
  // ... rest unchanged ...
}
```

- [ ] **Step 4: Initialize in `createCrewMember`**

In the same file, find `createCrewMember` and add the field to the returned object (next to `relationships: []`):

```ts
  relationships: [],
  ownedCards: {},
  assignmentsCompleted: 0,
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd packages/enterprise && npx vitest run narrative-state --reporter=verbose 2>&1 | tail -20
```

Expected: PASS.

- [ ] **Step 6: Make legacy crew records forward-compatible**

Some existing save files lack `ownedCards`. Add a null-guard pattern wherever `ownedCards` is read. For now, just document this — the read sites will be added in later tasks and each will use `crew.ownedCards ?? {}`.

- [ ] **Step 7: Run all tests to ensure no regression**

```bash
cd packages/enterprise && npx vitest run 2>&1 | tail -10
```

Expected: all tests pass.

- [ ] **Step 8: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/types.ts packages/enterprise/src/__tests__/narrative-state.test.ts
git commit -m "$(cat <<'EOF'
feat(enterprise): add ownedCards field to CrewMember

New officer-level collection of purchased cards (cardId → count).
Initialized empty for new crewmembers. Legacy save records handled
via null-guard at read sites.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 2: Extend `CCGCard` type with purchase and deck-exclude flags

**Files:**
- Modify: `src/types.ts`

- [ ] **Step 1: Find the `CCGCard` interface**

`src/types.ts` contains the existing `CCGCard` interface. It currently has fields like `id`, `name`, `type`, `cost`, `department`, `tier`, `rarity`, `attack`, `health`, `text`, `keywords`, `spell`, etc.

- [ ] **Step 2: Add three optional fields to `CCGCard`**

Add these alongside the other optional fields:

```ts
export interface CCGCard {
  // ... existing fields ...
  /** When true, this card appears in the Requisitions shop. Must be paired with `purchasePrice`. */
  purchasable?: boolean;
  /** Price in duty credits. Required when `purchasable === true`. */
  purchasePrice?: number;
  /** When true, the auto-deckbuilder never drafts this card. Used for summon-only tokens. */
  deckExclude?: boolean;
}
```

- [ ] **Step 3: Typecheck**

```bash
cd packages/enterprise && NODE_OPTIONS="--max-old-space-size=6144" npx tsc --noEmit 2>&1 | tail -10
```

Expected: no errors (the new fields are optional).

- [ ] **Step 4: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/types.ts
git commit -m "$(cat <<'EOF'
feat(enterprise): add purchasable/purchasePrice/deckExclude to CCGCard

Optional fields for the upcoming Requisitions shop. purchasable marks
a card as listed in the shop; purchasePrice is its DC cost; deckExclude
keeps summon-only tokens out of the auto-deckbuilder.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 3: Build the `card-shop.ts` purchase validation module (TDD)

**Files:**
- Create: `src/server/card-shop.ts`
- Create: `src/__tests__/card-shop.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/__tests__/card-shop.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { canBuy, buyCard, RARITY_PRICES } from '../server/card-shop.js';
import { createCrewMember, Department, CCGCard } from '../types.js';

function mkPurchasable(overrides: Partial<CCGCard> = {}): CCGCard {
  return {
    id: 'sec-test-card',
    name: 'Test Card',
    type: 'spell',
    cost: 2,
    department: 'Security' as any,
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
    expect(r.reason).toBe('insufficient_credits');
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
```

- [ ] **Step 2: Run the tests — they should fail (module does not exist)**

```bash
cd packages/enterprise && npx vitest run card-shop --reporter=verbose 2>&1 | tail -20
```

Expected: FAIL — "Cannot find module '../server/card-shop.js'".

- [ ] **Step 3: Implement `src/server/card-shop.ts`**

```ts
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
```

- [ ] **Step 4: Run the tests — they should pass**

```bash
cd packages/enterprise && npx vitest run card-shop --reporter=verbose 2>&1 | tail -20
```

Expected: PASS (all tests in `card-shop.test.ts`).

- [ ] **Step 5: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/server/card-shop.ts packages/enterprise/src/__tests__/card-shop.test.ts
git commit -m "$(cat <<'EOF'
feat(enterprise): add card-shop purchase validation module

Pure canBuy / buyCard with rarity price ladder (40/100/250/600 DC)
and Hearthstone-style copy caps (1-of legendary, 2-of everything else).
No mutation unless canBuy passes. Fully unit-tested.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 4: Add the 14 new Security card entries to `battle-decks.json`

**Files:**
- Modify: `src/data/battle-decks.json`
- Create: `src/__tests__/card-data.test.ts`

- [ ] **Step 1: Write the failing data-shape test first**

Create `src/__tests__/card-data.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the test — it should fail**

```bash
cd packages/enterprise && npx vitest run card-data --reporter=verbose 2>&1 | tail -30
```

Expected: most tests FAIL (cards don't exist yet).

- [ ] **Step 3: Add the 14 card entries to `src/data/battle-decks.json`**

Open `src/data/battle-decks.json`. Inside the `"cards"` object, append these entries (keep valid JSON — mind the trailing comma on the previous entry):

```json
    "sec-jr-tactical-analyst": {
      "id": "sec-jr-tactical-analyst",
      "name": "Junior Tactical Analyst",
      "type": "minion",
      "cost": 1,
      "department": "Security",
      "tier": 1,
      "rarity": "common",
      "attack": 1,
      "health": 3,
      "text": "A sharp eye on the aft sensors.",
      "purchasable": true,
      "purchasePrice": 40
    },
    "sec-ready-room-briefing": {
      "id": "sec-ready-room-briefing",
      "name": "Ready Room Briefing",
      "type": "spell",
      "cost": 1,
      "department": "Security",
      "tier": 1,
      "rarity": "common",
      "targeted": false,
      "text": "Draw 2 cards.",
      "spell": { "kind": "draw", "count": 2 },
      "purchasable": true,
      "purchasePrice": 40
    },
    "sec-phaser-cycle": {
      "id": "sec-phaser-cycle",
      "name": "Phaser Cycle",
      "type": "spell",
      "cost": 2,
      "department": "Security",
      "tier": 1,
      "rarity": "common",
      "targeted": true,
      "text": "Deal 1 damage to any target. Draw a card.",
      "spell": { "kind": "compound", "effects": [
        { "kind": "damage", "target": "any_minion", "amount": 1 },
        { "kind": "draw", "count": 1 }
      ]},
      "purchasable": true,
      "purchasePrice": 40
    },
    "sec-transporter-ambush": {
      "id": "sec-transporter-ambush",
      "name": "Transporter Ambush",
      "type": "spell",
      "cost": 2,
      "department": "Security",
      "tier": 2,
      "rarity": "rare",
      "targeted": false,
      "text": "Summon a 2/2 Security Detail.",
      "spell": { "kind": "summon", "cardId": "sec-security-detail", "count": 1 },
      "purchasable": true,
      "purchasePrice": 100
    },
    "sec-shield-escort": {
      "id": "sec-shield-escort",
      "name": "Shield Escort",
      "type": "minion",
      "cost": 3,
      "department": "Security",
      "tier": 2,
      "rarity": "rare",
      "attack": 2,
      "health": 4,
      "keywords": ["shielded"],
      "text": "Shielded. The first hit bounces.",
      "purchasable": true,
      "purchasePrice": 100
    },
    "sec-red-alert-drill": {
      "id": "sec-red-alert-drill",
      "name": "Red Alert Drill",
      "type": "spell",
      "cost": 3,
      "department": "Security",
      "tier": 2,
      "rarity": "rare",
      "targeted": false,
      "text": "Skill Check (Tactical, medium). CRIT: +2/+2 all friendlies. SUCCESS: +1/+1. PARTIAL: +1/+0. SILVER: +0/+1 + draw. FAIL: nothing. CRIT FAIL: 2 self-damage.",
      "skillCheck": {
        "skill": "Tactical",
        "dc": "medium",
        "leans": "byTheBook",
        "outcomes": {
          "CRIT_SUCCESS": { "kind": "buff", "target": "all_friendly_minions", "attack": 2, "health": 2 },
          "SUCCESS": { "kind": "buff", "target": "all_friendly_minions", "attack": 1, "health": 1 },
          "PARTIAL": { "kind": "buff", "target": "all_friendly_minions", "attack": 1, "health": 0 },
          "SILVER_LINING": { "kind": "compound", "effects": [
            { "kind": "buff", "target": "all_friendly_minions", "attack": 0, "health": 1 },
            { "kind": "draw", "count": 1 }
          ]},
          "FAILURE": { "kind": "buff", "target": "all_friendly_minions", "attack": 0, "health": 0 },
          "CRIT_FAILURE": { "kind": "damage", "target": "friendly_hero", "amount": 2 }
        }
      },
      "purchasable": true,
      "purchasePrice": 100
    },
    "sec-worf-fire-at-will": {
      "id": "sec-worf-fire-at-will",
      "name": "Worf's Order: Fire at Will",
      "type": "spell",
      "cost": 4,
      "department": "Security",
      "tier": 3,
      "rarity": "epic",
      "targeted": false,
      "text": "Four 1-damage pings to random enemy minions.",
      "spell": { "kind": "compound", "effects": [
        { "kind": "damage", "target": "random_enemy_minion", "amount": 1 },
        { "kind": "damage", "target": "random_enemy_minion", "amount": 1 },
        { "kind": "damage", "target": "random_enemy_minion", "amount": 1 },
        { "kind": "damage", "target": "random_enemy_minion", "amount": 1 }
      ]},
      "purchasable": true,
      "purchasePrice": 250
    },
    "sec-worf-boarding-party": {
      "id": "sec-worf-boarding-party",
      "name": "Worf's Order: Boarding Party",
      "type": "spell",
      "cost": 5,
      "department": "Security",
      "tier": 3,
      "rarity": "epic",
      "targeted": false,
      "text": "Skill Check (Tactical, hard). CRIT: 3 Boarding Teams. SUCCESS: 2. PARTIAL: 1. SILVER: draw 2. FAIL: draw 1. CRIT FAIL: 2 self-damage.",
      "skillCheck": {
        "skill": "Tactical",
        "dc": "hard",
        "leans": "bold",
        "outcomes": {
          "CRIT_SUCCESS": { "kind": "summon", "cardId": "sec-boarding-team", "count": 3 },
          "SUCCESS": { "kind": "summon", "cardId": "sec-boarding-team", "count": 2 },
          "PARTIAL": { "kind": "summon", "cardId": "sec-boarding-team", "count": 1 },
          "SILVER_LINING": { "kind": "draw", "count": 2 },
          "FAILURE": { "kind": "draw", "count": 1 },
          "CRIT_FAILURE": { "kind": "damage", "target": "friendly_hero", "amount": 2 }
        }
      },
      "purchasable": true,
      "purchasePrice": 250
    },
    "sec-worf-brace-for-impact": {
      "id": "sec-worf-brace-for-impact",
      "name": "Worf's Order: Brace for Impact",
      "type": "spell",
      "cost": 3,
      "department": "Security",
      "tier": 3,
      "rarity": "epic",
      "targeted": false,
      "text": "Give all friendly minions +0/+2 and Intercept.",
      "spell": { "kind": "compound", "effects": [
        { "kind": "buff", "target": "all_friendly_minions", "attack": 0, "health": 2 },
        { "kind": "give_keyword", "target": "friendly_minion", "keyword": "intercept" }
      ]},
      "purchasable": true,
      "purchasePrice": 250
    },
    "sec-leg-picard": {
      "id": "sec-leg-picard",
      "name": "Captain Picard",
      "type": "minion",
      "cost": 7,
      "department": "Security",
      "tier": 3,
      "rarity": "legendary",
      "attack": 5,
      "health": 6,
      "text": "Battlecry: Gain 5 armor and draw 2 cards.",
      "protocol": { "kind": "compound", "effects": [
        { "kind": "armor", "amount": 5 },
        { "kind": "draw", "count": 2 }
      ]},
      "purchasable": true,
      "purchasePrice": 600
    },
    "sec-leg-worf": {
      "id": "sec-leg-worf",
      "name": "Lt. Commander Worf",
      "type": "minion",
      "cost": 6,
      "department": "Security",
      "tier": 3,
      "rarity": "legendary",
      "attack": 7,
      "health": 5,
      "keywords": ["intercept"],
      "text": "Intercept. Battlecry: Deal 3 damage to a chosen minion.",
      "protocol": { "kind": "damage", "target": "chosen_minion", "amount": 3 },
      "purchasable": true,
      "purchasePrice": 600
    },
    "sec-leg-riker": {
      "id": "sec-leg-riker",
      "name": "Commander Riker",
      "type": "minion",
      "cost": 6,
      "department": "Security",
      "tier": 3,
      "rarity": "legendary",
      "attack": 5,
      "health": 5,
      "text": "Battlecry: Summon a 2/2 Security Detail and a 2/4 Tactical Officer with Intercept.",
      "protocol": { "kind": "compound", "effects": [
        { "kind": "summon", "cardId": "sec-security-detail", "count": 1 },
        { "kind": "summon", "cardId": "sec-tactical-officer", "count": 1 }
      ]},
      "purchasable": true,
      "purchasePrice": 600
    },
    "sec-leg-data": {
      "id": "sec-leg-data",
      "name": "Commander Data",
      "type": "minion",
      "cost": 6,
      "department": "Security",
      "tier": 3,
      "rarity": "legendary",
      "attack": 5,
      "health": 6,
      "text": "Battlecry: Deal 2 damage to all enemy minions, then draw a card.",
      "protocol": { "kind": "compound", "effects": [
        { "kind": "damage", "target": "all_enemy_minions", "amount": 2 },
        { "kind": "draw", "count": 1 }
      ]},
      "purchasable": true,
      "purchasePrice": 600
    },
    "sec-boarding-team": {
      "id": "sec-boarding-team",
      "name": "Boarding Team",
      "type": "minion",
      "cost": 2,
      "department": "Security",
      "tier": 2,
      "rarity": "common",
      "attack": 2,
      "health": 2,
      "keywords": ["rapid_deploy"],
      "text": "Rapid Deploy. (Summoned only.)",
      "deckExclude": true
    }
```

- [ ] **Step 4: Run the data-shape test — should now pass**

```bash
cd packages/enterprise && npx vitest run card-data --reporter=verbose 2>&1 | tail -25
```

Expected: PASS for all 13 purchasable IDs + sec-boarding-team + regression check.

- [ ] **Step 5: Verify the engine recognizes the cards**

Run the full battle-engine test suite — it loads the JSON at boot, so syntax errors will surface here:

```bash
cd packages/enterprise && npx vitest run battle 2>&1 | tail -15
```

Expected: existing battle-engine tests still pass.

- [ ] **Step 6: Re-run all tests after any adjustments**

```bash
cd packages/enterprise && npx vitest run 2>&1 | tail -10
```

Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/data/battle-decks.json packages/enterprise/src/__tests__/card-data.test.ts
git commit -m "$(cat <<'EOF'
feat(enterprise): add 13 purchasable Security cards + boarding-team token

Adds 3 commons / 3 rares / 3 epics / 4 legendaries (Picard, Worf,
Riker, Data) to battle-decks.json, plus a summon-only sec-boarding-team
token marked deckExclude. All effects use existing AbilityEffect kinds.
Card-data sanity tests verify pricing matches the rarity ladder.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 5: Extend `buildPlayerDeck` to seed owned cards and skip `deckExclude`

**Files:**
- Modify: `src/server/battle-engine.ts:151-167`
- Modify: `src/__tests__/battle-engine.test.ts`

- [ ] **Step 1: Write failing tests**

Append to `src/__tests__/battle-engine.test.ts`:

```ts
import { buildPlayerDeck } from '../server/battle-engine.js';

describe('buildPlayerDeck — owned cards seeding', () => {
  it('seeds owned legendary into the deck (1 copy)', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = { 'sec-leg-picard': 1 };
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.length).toBe(20);
    expect(deck.filter(c => c.id === 'sec-leg-picard').length).toBe(1);
  });

  it('seeds owned non-legendary up to its owned count (e.g., 2 copies)', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = { 'sec-phaser-cycle': 2 };
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.filter(c => c.id === 'sec-phaser-cycle').length).toBe(2);
  });

  it('caps seeded copies at the rarity copy-cap even if ownedCards has more', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = { 'sec-leg-picard': 5 }; // illegal state, but defensive
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.filter(c => c.id === 'sec-leg-picard').length).toBe(1);
  });

  it('never includes cards flagged deckExclude', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = { 'sec-boarding-team': 5 };
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.filter(c => c.id === 'sec-boarding-team').length).toBe(0);
  });

  it('keeps deck size at 20 even when seeding pushes things out', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = {
      'sec-leg-picard': 1,
      'sec-leg-worf': 1,
      'sec-leg-riker': 1,
      'sec-leg-data': 1,
      'sec-phaser-cycle': 2,
      'sec-shield-escort': 2,
    };
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.length).toBe(20);
    // All seeded cards must be present
    expect(deck.filter(c => c.id === 'sec-leg-picard').length).toBe(1);
    expect(deck.filter(c => c.id === 'sec-phaser-cycle').length).toBe(2);
  });

  it('falls back to existing tier-gated behavior for crew with no ownedCards', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 1;
    // No ownedCards mutation
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.length).toBe(20);
    // No purchasable cards should appear (player owns none)
    const purchasables = deck.filter(c => c.purchasable);
    expect(purchasables.length).toBe(0);
  });
});
```

- [ ] **Step 2: Run failing tests**

```bash
cd packages/enterprise && npx vitest run battle-engine --reporter=verbose 2>&1 | tail -30
```

Expected: the new "owned cards seeding" tests FAIL — `sec-leg-picard` does not appear in deck because the existing buildPlayerDeck only consults `decks.Security`.

- [ ] **Step 3: Update `buildPlayerDeck` in `src/server/battle-engine.ts`**

Replace the existing function (lines 147-167) with:

```ts
const DECK_SIZE = 20;

function rarityCopyCap(rarity: string): number {
  return rarity === 'legendary' ? 1 : 2;
}

/**
 * Resolve a department deck list into concrete CCGCard[] for a given crew.
 *
 * Algorithm:
 * 1. Seed owned cards first (capped at rarity copy-cap), in order: legendary, epic, rare, common.
 * 2. Fill remaining slots from the department's preset deck list (existing behavior),
 *    substituting tier-failed cards with `sec-tactical-ensign`.
 * 3. Skip any card flagged `deckExclude`.
 * 4. Trim to DECK_SIZE.
 */
export function buildPlayerDeck(crew: CrewMember, department: Department): CCGCard[] {
  loadAll();
  const deck: CCGCard[] = [];

  // Step 1: seed owned cards
  const owned = crew.ownedCards ?? {};
  const ownedEntries = Object.entries(owned)
    .map(([id, count]) => ({ id, count, card: cardDB![id] }))
    .filter(e => e.card && !e.card.deckExclude);
  // Order: legendary → epic → rare → common (so the rarest are guaranteed)
  const rarityOrder: Record<string, number> = { legendary: 0, epic: 1, rare: 2, common: 3 };
  ownedEntries.sort((a, b) => (rarityOrder[a.card.rarity] ?? 9) - (rarityOrder[b.card.rarity] ?? 9));
  for (const { card, count } of ownedEntries) {
    const cap = rarityCopyCap(card.rarity);
    const copies = Math.min(count, cap);
    for (let i = 0; i < copies; i++) {
      if (deck.length >= DECK_SIZE) break;
      deck.push({ ...card });
    }
  }

  // Step 2: fill from preset deck list
  const ids = getPlayerDeckIds(department);
  for (const id of ids) {
    if (deck.length >= DECK_SIZE) break;
    const card = cardDB![id];
    if (!card) continue;
    if (card.deckExclude) continue;
    if (cardAvailableTo(card, crew)) {
      deck.push({ ...card });
    } else {
      const sub = cardDB!['sec-tactical-ensign'];
      if (sub) deck.push({ ...sub });
    }
  }

  // Step 3: trim to DECK_SIZE (defensive — owned + preset usually < 20+20 anyway)
  return deck.slice(0, DECK_SIZE);
}
```

- [ ] **Step 4: Run tests — they should pass**

```bash
cd packages/enterprise && npx vitest run battle-engine --reporter=verbose 2>&1 | tail -25
```

Expected: PASS for all owned-cards-seeding tests + existing battle-engine tests still pass.

- [ ] **Step 5: Run the full suite for regression**

```bash
cd packages/enterprise && npx vitest run 2>&1 | tail -10
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/server/battle-engine.ts packages/enterprise/src/__tests__/battle-engine.test.ts
git commit -m "$(cat <<'EOF'
feat(enterprise): seed owned cards into battle deck, skip deckExclude

buildPlayerDeck now seeds the player's owned cards (rarity-capped at
1-of legendary, 2-of others) before filling remaining slots from the
preset department list. Cards flagged deckExclude are never drafted —
used by the boarding-team summon-only token.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 6: Mirror new fields in browser type definitions

**Files:**
- Modify: `src/web/game.ts` (browser-side `CrewMember` and `CCGCard` interfaces)

- [ ] **Step 1: Find the browser-side `CrewMember` interface in `src/web/game.ts`**

Search for `interface CrewMember` near the top of the file. Add `ownedCards`:

```ts
interface CrewMember {
  // ... existing fields ...
  relationships: Relationship[];
  ownedCards?: Record<string, number>;  // optional for legacy save records
  assignmentsCompleted: number;
  // ... rest unchanged ...
}
```

(Optional in the browser interface — older save records loaded from `/api/crew` may not have it. Code reading it must use `crew.ownedCards ?? {}`.)

- [ ] **Step 2: Find the browser-side `CCGCard` interface**

Search for `interface CCGCard`. Add three optional fields:

```ts
interface CCGCard {
  // ... existing fields ...
  purchasable?: boolean;
  purchasePrice?: number;
  deckExclude?: boolean;
}
```

- [ ] **Step 3: Typecheck**

```bash
cd packages/enterprise && NODE_OPTIONS="--max-old-space-size=6144" npx tsc --noEmit 2>&1 | tail -10
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/web/game.ts
git commit -m "$(cat <<'EOF'
feat(enterprise): mirror ownedCards/purchasable on browser types

Browser CrewMember and CCGCard now mirror the server-side type extensions.
ownedCards is optional in the browser interface to remain compatible
with legacy save records loaded from /api/crew.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 7: Add `requisitions` screen type and `[6]` keyboard nav

**Files:**
- Modify: `src/web/game.ts`

- [ ] **Step 1: Extend the `Screen` union**

Search for `type Screen =` in `src/web/game.ts`. Add `requisitions`:

```ts
type Screen =
  | { id: 'dashboard' }
  | { id: 'assignments' }
  // ... existing entries ...
  | { id: 'service-record' }
  | { id: 'requisitions' };
```

- [ ] **Step 2: Add the screen to the render dispatcher**

Search for `function renderScreen` or `case 'service-record':`. Add a case:

```ts
function renderScreen(): void {
  const el = document.getElementById('main-content')!;
  switch (screen.id) {
    // ... existing cases ...
    case 'service-record': renderServiceRecord(el); break;
    case 'requisitions': renderRequisitions(el); break;
  }
}
```

- [ ] **Step 3: Add a stub `renderRequisitions`**

Place it next to `renderServiceRecord`:

```ts
// ── Requisitions Shop ────────────────────────────────

function renderRequisitions(el: HTMLElement): void {
  if (!crew) return;
  el.innerHTML = `
    <div class="panel" style="border-color:var(--amber)">
      <div class="panel-head" style="background:var(--amber);color:#000">Requisitions — Starfleet Tactical</div>
      <div class="panel-body"><div class="empty">SHOP COMING ONLINE…</div></div>
    </div>
  `;
}
```

- [ ] **Step 4: Wire the `[6]` key in `handleKey`**

Search for `if (key === '5')`. Add the next branch:

```ts
  if (key === '5') { screen = { id: 'service-record' }; renderAll(); return; }
  if (key === '6') { screen = { id: 'requisitions' }; renderAll(); return; }
```

- [ ] **Step 5: Add `[6]` to the footer hint**

Search for `[5] Service Record` in the footer string. Add `[6]`:

```ts
  el.innerHTML = `
    <span class="key-hint">[1] Dashboard</span>
    <span class="key-hint">[2] Assignments</span>
    <span class="key-hint">[3] Relationships</span>
    <span class="key-hint">[4] Mission Log</span>
    <span class="key-hint">[5] Service Record</span>
    <span class="key-hint">[6] Requisitions</span>
    <span class="key-hint">[B] Back</span>
  `;
```

(Also update the in-dashboard hint string if there's a duplicate hint listing those keys.)

- [ ] **Step 6: Smoke-test in the browser**

```bash
cd packages/enterprise && npm run dev
```

Open `http://localhost:5173/game.html?crew=<your-crew-id>` (use `crew-01` if testing as Goose). Press `6`. Expected: the screen header reads "Requisitions — Starfleet Tactical" and the body reads "SHOP COMING ONLINE…".

Press `1` to confirm you can return to the dashboard.

- [ ] **Step 7: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/web/game.ts
git commit -m "$(cat <<'EOF'
feat(enterprise): add Requisitions screen type and [6] nav

Adds the requisitions screen scaffold and footer hint. Stub view shows
'SHOP COMING ONLINE…' — actual grid lands in the next task.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 8: Render the shop card grid with ownership states

**Files:**
- Modify: `src/web/game.ts` (replace stub `renderRequisitions`)

- [ ] **Step 1: Replace the stub `renderRequisitions` with the full grid**

Replace the stub from Task 7 with this implementation:

```ts
// Card pool for the Requisitions shop. Read from /api/cards-meta or hard-coded
// list for now — the source of truth is battle-decks.json on the server.
// Browser fetches the full card list once and filters to purchasable === true.

let shopCardCache: CCGCard[] | null = null;

async function loadShopCards(): Promise<CCGCard[]> {
  if (shopCardCache) return shopCardCache;
  const res = await fetch('/api/cards-meta');
  if (!res.ok) return [];
  const data = await res.json() as { cards: CCGCard[] };
  shopCardCache = data.cards.filter(c => c.purchasable);
  return shopCardCache!;
}

const RARITY_DC: Record<string, number> = {
  common: 40, rare: 100, epic: 250, legendary: 600,
};

const RARITY_COLOR: Record<string, string> = {
  common: '#bbb',
  rare: '#7bc6ff',
  epic: '#d0a9ff',
  legendary: '#ffd94a',
};

const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary'] as const;

function copyCapForRarity(r: string): number {
  return r === 'legendary' ? 1 : 2;
}

function ownedCount(crew: CrewMember, cardId: string): number {
  return (crew.ownedCards ?? {})[cardId] ?? 0;
}

// Place these alongside other module-level state declarations near the top of game.ts
// (next to selectedMinionId, pickingHeroPower, etc.) — keeping all state co-located
// makes the module easier to reason about.
let pendingPurchaseCardId: string | null = null;  // tile-state: showing confirm banner
let recentAcquisitions: string[] = [];            // last 3 purchase confirmations shown at top of shop

function renderRequisitions(el: HTMLElement): void {
  if (!crew) return;

  // Async load on first entry
  if (!shopCardCache) {
    el.innerHTML = `<div class="panel"><div class="panel-head">Requisitions</div><div class="panel-body"><div class="empty">LOADING CATALOG…</div></div></div>`;
    loadShopCards().then(() => {
      if (screen.id === 'requisitions') renderAll();
    });
    return;
  }

  const cards = shopCardCache;
  const totalUnique = cards.length;
  const ownedUnique = cards.filter(c => ownedCount(crew!, c.id) > 0).length;

  const sections = RARITY_ORDER.map(rarity => {
    const inRarity = cards.filter(c => c.rarity === rarity);
    if (inRarity.length === 0) return '';
    const tiles = inRarity.map((card, i) => renderShopTile(card, i)).join('');
    return `
      <div style="margin-top:14px">
        <div class="detail-label" style="color:${RARITY_COLOR[rarity]};font-size:11px;letter-spacing:1px">
          ${rarity.toUpperCase()} (${RARITY_DC[rarity]} DC)
        </div>
        <div class="shop-grid">${tiles}</div>
      </div>`;
  }).join('');

  el.innerHTML = `
    <div class="panel" style="border-color:var(--amber)">
      <div class="panel-head" style="background:var(--amber);color:#000">Requisitions — Starfleet Tactical</div>
      <div class="panel-body">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div class="mono" style="color:var(--amber)">Credits: ${crew.dutyCredits} DC</div>
          <div class="mono" style="color:#aaa">Collection: ${ownedUnique}/${totalUnique} unique</div>
        </div>
        ${sections}
      </div>
    </div>
  `;

  wireShopInteractions();
}

function renderShopTile(card: CCGCard, index: number): string {
  if (!crew) return '';
  const owned = ownedCount(crew, card.id);
  const cap = copyCapForRarity(card.rarity);
  const price = card.purchasePrice ?? 0;
  const canAfford = crew.dutyCredits >= price;
  const atCap = owned >= cap;
  const buyable = !atCap && canAfford;
  const showConfirm = pendingPurchaseCardId === card.id;

  const rarityColor = RARITY_COLOR[card.rarity] ?? '#bbb';
  const typeIcon = card.type === 'minion' ? '🧍' : card.type === 'spell' ? '✨' : '⚔️';
  const stats = card.type === 'minion'
    ? `<span class="mono" style="color:#ff9e7d">⚔${card.attack ?? 0}</span> <span class="mono" style="color:#7de27d">♥${card.health ?? 0}</span>`
    : card.type === 'weapon'
      ? `<span class="mono" style="color:var(--amber)">⚔${card.weaponAttack}/${card.weaponDurability}</span>`
      : '';

  // Bottom strip
  let bottom: string;
  if (showConfirm) {
    bottom = `
      <div style="font-size:11px;color:var(--amber)">
        Buy for ${price} DC?
      </div>
      <div style="display:flex;gap:6px;margin-top:4px">
        <button class="shop-confirm-btn" data-card-id="${card.id}" style="flex:1;background:var(--amber);color:#000;border:none;padding:4px;border-radius:4px;cursor:pointer;font-weight:700">[Y] CONFIRM</button>
        <button class="shop-cancel-btn" style="flex:1;background:#333;color:#ddd;border:none;padding:4px;border-radius:4px;cursor:pointer">[Esc] CANCEL</button>
      </div>`;
  } else if (atCap && card.rarity === 'legendary') {
    bottom = `<div class="mono" style="color:var(--gold);font-size:11px">OWNED ✓</div>`;
  } else if (atCap) {
    bottom = `<div class="mono" style="color:var(--gold);font-size:11px">Owned ${owned}/${cap}</div>`;
  } else if (!canAfford) {
    bottom = `
      <div class="mono" style="color:#888;font-size:10px">${owned > 0 ? `Owned ${owned}/${cap} · ` : ''}<span style="color:#c44">${price} DC (need ${price - crew.dutyCredits} more)</span></div>`;
  } else {
    bottom = `
      <div class="mono" style="color:#aaa;font-size:10px">${owned > 0 ? `Owned ${owned}/${cap}` : ''}</div>
      <button class="shop-buy-btn" data-card-id="${card.id}" style="margin-top:4px;width:100%;background:#0a0a0a;color:var(--amber);border:1px solid var(--amber);padding:4px;border-radius:4px;cursor:pointer;font-size:11px;font-weight:700">Buy ${price} DC</button>`;
  }

  return `
    <div class="shop-tile" data-card-id="${card.id}" style="border:2px solid ${rarityColor};background:#0a0a0a;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:4px;${buyable ? 'cursor:pointer' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span class="mono" style="color:var(--ltblue);font-weight:700">${card.cost}🔹</span>
        <span>${typeIcon}</span>
      </div>
      <div class="mono" style="color:${rarityColor};font-weight:700;font-size:12px">${esc(card.name)}</div>
      <div>${stats}</div>
      <div style="font-size:10px;color:#aaa;line-height:1.25;flex:1">${esc(card.text)}</div>
      ${bottom}
    </div>`;
}

function wireShopInteractions(): void {
  document.querySelectorAll('.shop-buy-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = (btn as HTMLElement).dataset.cardId!;
      pendingPurchaseCardId = id;
      renderAll();
    });
  });
  document.querySelectorAll('.shop-confirm-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = (btn as HTMLElement).dataset.cardId!;
      await confirmShopPurchase(id);
    });
  });
  document.querySelectorAll('.shop-cancel-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      pendingPurchaseCardId = null;
      renderAll();
    });
  });
}

async function confirmShopPurchase(_cardId: string): Promise<void> {
  // Stub for Task 9 — actual purchase wiring lands there.
  pendingPurchaseCardId = null;
  renderAll();
}
```

- [ ] **Step 2: Add the `/api/cards-meta` endpoint on the server**

Open `src/server/vite-api-plugin.ts`. Find the `configureServer` function. Add a new middleware before the existing endpoints:

```ts
import * as fsModule from 'fs';
import * as pathModule from 'path';
import { fileURLToPath as fileURLToPathModule } from 'url';

// Inside configureServer:
server.middlewares.use('/api/cards-meta', (req: any, res: any) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end('{"error":"GET only"}');
    return;
  }
  try {
    const thisFile = fileURLToPathModule(import.meta.url);
    const dataPath = pathModule.join(pathModule.dirname(thisFile), '..', 'data', 'battle-decks.json');
    const raw = fsModule.readFileSync(dataPath, 'utf-8');
    const data = JSON.parse(raw) as { cards: Record<string, any> };
    const cards = Object.values(data.cards);
    res.end(JSON.stringify({ cards }));
  } catch (e: any) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: e.message ?? 'Failed to load cards' }));
  }
});
```

(If the file already imports `fs`, `path`, `fileURLToPath`, reuse those imports — don't shadow them.)

- [ ] **Step 3: Smoke-test the catalog endpoint**

```bash
cd packages/enterprise && npm run dev
```

In another terminal:

```bash
curl -s http://localhost:5173/api/cards-meta | head -c 500
```

Expected: a JSON object with a `cards` array containing at least the 14 new cards.

- [ ] **Step 4: Visit the shop in the browser**

Open `http://localhost:5173/game.html?crew=crew-01`. Press `6`. Expected: a full grid showing all 13 purchasable cards grouped by rarity (commons → rares → epics → legendaries), each with a Buy button. Clicking Buy swaps the bottom of that tile to a "Buy for X DC?" confirm + Cancel pair. (Confirm doesn't yet do anything — Task 9 wires it up.)

- [ ] **Step 5: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/web/game.ts packages/enterprise/src/server/vite-api-plugin.ts
git commit -m "$(cat <<'EOF'
feat(enterprise): render Requisitions shop grid with ownership states

Adds /api/cards-meta endpoint for the browser to fetch the full card
catalog, plus the Requisitions screen render with rarity sections,
per-card ownership state, affordability check, and an inline confirm
banner when Buy is clicked. Confirm action is stubbed — wired in the
next task.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 9: Wire purchase flow end-to-end

**Files:**
- Modify: `src/web/game.ts` (replace stub `confirmShopPurchase`)

- [ ] **Step 1: Replace the stub `confirmShopPurchase`**

```ts
async function confirmShopPurchase(cardId: string): Promise<void> {
  if (!crew || !shopCardCache) {
    pendingPurchaseCardId = null;
    renderAll();
    return;
  }
  const card = shopCardCache.find(c => c.id === cardId);
  if (!card) {
    pendingPurchaseCardId = null;
    renderAll();
    return;
  }

  // Apply purchase locally (mirrors server canBuy/buyCard)
  const owned = (crew.ownedCards ?? {})[card.id] ?? 0;
  const cap = copyCapForRarity(card.rarity);
  const price = card.purchasePrice ?? 0;

  if (!card.purchasable || owned >= cap || crew.dutyCredits < price) {
    pendingPurchaseCardId = null;
    renderAll();
    return;
  }

  if (!crew.ownedCards) crew.ownedCards = {};
  crew.dutyCredits -= price;
  crew.ownedCards[card.id] = owned + 1;

  // Persist via existing /api/crew POST (saves the whole crew roster).
  await saveCrewData();

  // Acquisition log: keep the last 3 messages on the screen.
  recentAcquisitions.unshift(`Acquired ${card.name}.`);
  if (recentAcquisitions.length > 3) recentAcquisitions.length = 3;

  pendingPurchaseCardId = null;
  renderAll();
}

// (recentAcquisitions was declared in Task 8 with the other module state.)
```

- [ ] **Step 2: Show the acquisition log in the shop header**

Modify `renderRequisitions` to include the recent acquisitions banner. Right above the rarity sections, add:

```ts
const ackBanner = recentAcquisitions.length > 0
  ? `<div style="padding:6px 8px;background:#0d1f0d;border:1px solid #2a4d2a;border-radius:6px;margin-bottom:10px;font-size:11px;color:#7de27d">
       ${recentAcquisitions.map(a => `<div>✓ ${esc(a)}</div>`).join('')}
     </div>`
  : '';
```

And insert `${ackBanner}` between the credits line and the rarity sections.

- [ ] **Step 3: Add Y/Esc keyboard handling for the confirm banner**

In `handleKey`, find the section that handles screen-id-specific keys. Add a branch for `requisitions`:

```ts
  if (screen.id === 'requisitions') {
    if (pendingPurchaseCardId) {
      const k = e.key.toLowerCase();
      if (k === 'y' || k === 'enter') {
        confirmShopPurchase(pendingPurchaseCardId);
        return;
      }
      if (k === 'escape') {
        pendingPurchaseCardId = null;
        renderAll();
        return;
      }
    }
    // fall through to normal nav keys (1-6, B)
  }
```

- [ ] **Step 4: Refresh sidebar when credits change**

`renderAll` already calls `renderSidebar`, so `crew.dutyCredits -= price` followed by `renderAll()` will update the sidebar. No extra work needed unless the sidebar is independently cached — verify by running the dev server.

- [ ] **Step 5: Smoke-test the full flow**

```bash
cd packages/enterprise && npm run dev
```

Open `http://localhost:5173/game.html?crew=crew-01`. Confirm:

1. Press `6` — shop opens.
2. Note your DC balance.
3. Click **Buy** on a 40 DC common.
4. Click **CONFIRM** (or press **Y**).
5. The tile updates to "Owned 1/2".
6. Sidebar credits decrease by 40.
7. Header subheader credits decrease by 40.
8. Acquisition banner appears at top: "✓ Acquired …".
9. Click **Buy** on the same card again.
10. Click **CONFIRM** — tile updates to "Owned 2/2", buy button disappears.
11. Reload the page. The owned state persists.
12. Try a 600 DC legendary — confirm. Tile shows "OWNED ✓" (greyed out, no buy button).
13. Set your DC to a very low value via test edit, return — Buy buttons greyed with "Need X more DC".

- [ ] **Step 6: Run the full test suite for regression**

```bash
cd packages/enterprise && npx vitest run 2>&1 | tail -10
```

Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/web/game.ts
git commit -m "$(cat <<'EOF'
feat(enterprise): wire up Requisitions purchase flow

Confirm/cancel handlers now deduct credits, increment owned count,
persist via saveCrewData, and show a short acquisition log at the top
of the shop. Y/Esc keyboard shortcuts for the confirm banner. Sidebar
credits update via renderAll on every purchase.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 10: Add CSS for the shop grid

**Files:**
- Modify: `src/web/shared.css`

- [ ] **Step 1: Append shop styles to `src/web/shared.css`**

```css
/* -- Requisitions shop -- */
.shop-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 10px;
  margin-top: 6px;
}
.shop-tile {
  min-height: 160px;
  transition: transform 60ms ease;
}
.shop-tile:hover { transform: translateY(-1px); }
.shop-buy-btn:hover { background: var(--amber) !important; color: #000 !important; }
.shop-confirm-btn:hover { filter: brightness(1.2); }
```

- [ ] **Step 2: Smoke-test in the browser**

Hard-reload `http://localhost:5173/game.html?crew=crew-01`. Press `6`. Expected: card tiles arrange in a responsive grid, hover slightly lifts each tile.

- [ ] **Step 3: Commit**

```bash
cd /Users/michaelu/projects/crit-commit
git add packages/enterprise/src/web/shared.css
git commit -m "$(cat <<'EOF'
style(enterprise): add Requisitions shop grid layout

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 11: Manual QA pass + production build

**Files:** none modified — verification only.

- [ ] **Step 1: Reset Goose's state for QA**

Edit `~/.enterprise-rpg/save/crew.json`. Set `dutyCredits` to 5000 (enough to buy several but not everything) and `ownedCards` to `{}`. Save.

- [ ] **Step 2: QA checklist**

Open the dev server and run through:

- [ ] Press `6` from any other tab — shop opens.
- [ ] Buy one of each rarity (4 purchases) — credits deduct correctly each time.
- [ ] Try to buy a legendary you already own — buy button is gone, "OWNED ✓" shown.
- [ ] Buy a second copy of a common — owned shows "2/2", buy button gone.
- [ ] Drain credits (set to 5 in save file, refresh) — all buy buttons grey with "Need X more DC".
- [ ] Start a Space Battle. Owned cards appear in the deck (peek at the card hand or use the battle log).
- [ ] Press `Esc` during a confirm prompt — confirm banner reverts to Buy button.
- [ ] Reload after each step — owned state persists.
- [ ] Press `B` from the shop — returns to main menu.

- [ ] **Step 3: Production build**

```bash
cd packages/enterprise && NODE_OPTIONS="--max-old-space-size=6144" npm run build && npm run build:web 2>&1 | tail -15
```

Expected: build succeeds, web bundle size grows by a few KB for the new card data + UI code.

- [ ] **Step 4: Final test run**

```bash
cd packages/enterprise && npx vitest run 2>&1 | tail -10
```

Expected: all tests pass.

- [ ] **Step 5: Commit any QA fixes (if needed)**

If QA reveals bugs, fix them as separate commits with clear scope. If everything passes, no commit needed for this task.

---

## Spec coverage check

| Spec section | Implementing task |
|---|---|
| `ownedCards` field on CrewMember | Task 1 |
| `purchasable` / `purchasePrice` / `deckExclude` on CCGCard | Tasks 2, 6 |
| 13 purchasable cards data | Task 4 |
| `sec-boarding-team` summon-only token | Task 4 |
| `card-shop.ts` purchase validation module | Task 3 |
| Deckbuilder seeds owned cards first | Task 5 |
| Deckbuilder skips deckExclude cards | Task 5 |
| Hearthstone duplicate caps (1-leg, 2-other) | Tasks 3, 5 |
| `[6] Requisitions` nav | Task 7 |
| Card grid + ownership states | Task 8 |
| Inline confirm banner + Y/Esc | Tasks 8, 9 |
| Persistence via /api/crew | Task 9 |
| Acquisition log | Task 9 |
| Shop CSS | Task 10 |
| Manual QA + final build | Task 11 |

All spec sections have at least one implementing task. Future Work items (gates, packs, manual deckbuilder, cross-department) are explicitly out of scope.
