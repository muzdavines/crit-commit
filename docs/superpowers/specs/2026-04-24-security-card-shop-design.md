# Security Card Shop — Design Spec

**Date:** 2026-04-24
**Scope:** Enterprise RPG, packages/enterprise
**Ships in one implementation plan.**

## Problem

The Space Battle CCG has 48 existing cards split across 6 departments. Players earn duty credits from coding activity but have nothing to spend them on outside of paying to enter battles. Cards are currently tier-gated by skill level only; there is no progression path for a deployed officer to directly shape their deck.

## Goal

Add a permanent card-collection shop ("Requisitions") inside the officer view. The player spends duty credits to acquire new Security-department cards that are added to their personal collection and automatically appear in future battle decks. The collection persists across sessions on the crewmember's save record.

## Out of scope for this slice

- Cards for departments other than Security.
- Skill/relationship gates on purchases (flat per-rarity pricing for this slice; gates are "Future Work").
- Random pack purchases ("Requisition Pack" gacha — "Future Work").
- A manual deckbuilder UI. Deckbuilding stays automatic.

## Design decisions (locked in during brainstorming)

1. **Permanent collection model.** Cards are bought once and stay on the officer forever. No per-battle spending.
2. **Focused set.** 13 new Security-only cards (3 common / 3 rare / 3 epic / 4 legendary).
3. **Flat per-rarity pricing.** 40 / 100 / 250 / 600 DC.
4. **Hearthstone duplicate rules.** Up to 2 copies for common/rare/epic, 1 copy for legendaries.
5. **No gates in the initial ship.** A purchased card is immediately usable regardless of skill level. Gates are deferred to a follow-up.
6. **Guaranteed deck inclusion.** Any owned card is seeded into the next battle's 20-card deck before the auto-builder fills remaining slots from the tier-gated pool.
7. **Shop is officer-level.** Lives inside `game.html` as a new `[6] Requisitions` tab, not on the main menu.

## The 13 cards

All cards use effects and keywords that already exist in the engine (`damage`, `heal`, `draw`, `buff`, `armor`, `destroy`, `give_keyword`, `summon`, `compound`; keywords `intercept`, `shielded`, `rapid_deploy`). No engine changes required for mechanics.

### Commons — 40 DC each

| ID | Name | Cost | Type | Stats / Effect |
|---|---|---|---|---|
| `sec-jr-tactical-analyst` | Junior Tactical Analyst | 1 | Minion | 1/3 body. |
| `sec-ready-room-briefing` | Ready Room Briefing | 1 | Spell | Draw 2 cards, then discard 1. |
| `sec-phaser-cycle` | Phaser Cycle | 2 | Spell | Deal 1 damage to any target, then draw a card. |

### Rares — 100 DC each

| ID | Name | Cost | Type | Effect |
|---|---|---|---|---|
| `sec-transporter-ambush` | Transporter Ambush | 2 | Spell | Summon a 2/2 Security Detail (`sec-security-detail`). Summoned minion bypasses summoning sickness. |
| `sec-shield-escort` | Shield Escort | 3 | Minion | 2/4, **Shielded**. |
| `sec-red-alert-drill` | Red Alert Drill | 3 | Spell | Skill check (Tactical, medium). CRIT: +2/+2 to all friendlies · SUCCESS: +1/+1 · PARTIAL: +1/+0 · SILVER: +0/+1 + draw 1 · FAIL: nothing · CRIT FAIL: 2 self-damage. |

### Epics — 250 DC each ("Worf's Orders")

| ID | Name | Cost | Type | Effect |
|---|---|---|---|---|
| `sec-worf-fire-at-will` | Worf's Order: Fire at Will | 4 | Spell | Four 1-damage pings, each at a random enemy minion. If there are no enemy minions, pings fizzle (same semantics as the existing `sec-torpedo-volley`). |
| `sec-worf-boarding-party` | Worf's Order: Boarding Party | 5 | Spell | Skill check (Tactical, hard). CRIT: summon three 2/2 Boarding Teams with Rapid Deploy · SUCCESS: two · PARTIAL: one · SILVER: draw 2 · FAIL: draw 1 · CRIT FAIL: 2 self-damage. Uses a new minion id `sec-boarding-team` (2/2 Rapid Deploy). |
| `sec-worf-brace-for-impact` | Worf's Order: Brace for Impact | 3 | Spell | Give all friendly minions +0/+2 and **Intercept** (permanent for remainder of match). |

### Legendaries — 600 DC each, 1-of per officer

| ID | Name | Cost | Type | Stats / Battlecry |
|---|---|---|---|---|
| `sec-leg-picard` | Captain Picard | 7 | Minion | 5/6. Battlecry: gain 5 armor, draw 2 cards. |
| `sec-leg-worf` | Lt. Commander Worf | 6 | Minion | 7/5, **Intercept**. Battlecry: deal 3 damage to a chosen minion. Distinct from existing `sec-worf` (which remains as a T2 legendary earned via skill). |
| `sec-leg-riker` | Commander Riker | 6 | Minion | 5/5. Battlecry: summon a 2/2 Security Detail AND a 2/4 Tactical Officer with Intercept. |
| `sec-leg-data` | Commander Data | 6 | Minion | 5/6. Battlecry: deal 2 damage to all enemy minions, then draw a card. |

### Supporting card (new, not purchasable, excluded from decks)

- `sec-boarding-team` — 2/2 minion, Rapid Deploy. Used exclusively as a summoned token by `sec-worf-boarding-party`. Requires a new data flag so the deckbuilder does not draft it into normal decks.

### `CCGCard` schema addition for summon-only tokens

```ts
deckExclude?: boolean;  // true = never selected by the auto-deckbuilder; only appears via `summon` effects
```

Applied to `sec-boarding-team` in this slice. Safe to add — the deckbuilder filters on it before picking.

## Shop UX — the `[6] Requisitions` tab

### Navigation
- Footer nav in `game.html` gains `[6] Requisitions` alongside the existing `[1]` through `[5]` tabs.
- Keyboard `6` jumps to it; `[B]` returns to main menu (existing behavior).
- Sidebar (officer info, credits, skills) stays visible.

### Layout
- Header: *"Requisitions — Starfleet Tactical"*.
- Subheader shows current credits and collection fill (e.g., *"Credits: 897 DC · Collection: 3/13 unique"*) — the fraction counts **unique cards owned**, not total copies. A fully-stocked collection is 13/13 unique.
- Cards are sorted **by rarity ascending** — commons at the top, legendaries at the bottom — so a new player sees affordable cards first.
- Each rarity section shows a small rarity-price label (*"COMMONS (40 DC)"*).
- Within a rarity, cards display in a grid of card-sized tiles (the same card-tile component used during battle, extended with an owned-count / buy-button bottom strip).
- Card tile shows: mana cost, type icon, name, attack/health for minions or short effect text for spells, rarity color, ownership state.

### Ownership / purchase states
- **Not owned, affordable**: tile highlights, bottom strip shows `[letter] Buy 40 DC`. Letter is assigned per-card based on screen position (Q, W, E, A, S, D, …). Clicking the tile or pressing the letter initiates purchase.
- **Not owned, unaffordable**: tile greyed, bottom strip shows price in red with *"Need X more DC"* tooltip. No click handler.
- **Partially owned (non-legendary)**: bottom strip shows `Owned 1/2` and `[letter] Buy 40 DC` alongside.
- **Fully owned (non-legendary, 2/2)**: bottom strip shows `Owned 2/2` in gold. No click handler.
- **Owned legendary**: bottom strip shows `OWNED ✓` in gold. No click handler.

### Purchase flow
1. Player clicks a tile or presses its letter key.
2. Tile's bottom strip replaces with an inline confirm banner: *"Buy Phaser Cycle for 40 DC? [Y] Confirm · [Esc] Cancel"*. The rest of the tile stays visible so the player can reread the effect.
3. On `Y` (or clicking Confirm): credits deduct, `ownedCards[cardId]` increments, crew data persists via existing `/api/crew` POST. The tile re-renders in its new ownership state.
4. On `Esc` (or clicking Cancel): the confirm banner reverts to the buy button.
5. A thin log line at the top of the screen records the acquisition: *"Acquired Phaser Cycle. Added to deck inventory."* (Keeps the last 3 acquisitions visible.)

### Edge cases
- **Credits go to 0 mid-session**: buy buttons across the grid re-evaluate on every render (no stuck-enabled state).
- **Legendary already owned**: the single-copy cap is enforced both client-side (no buy button shown) and server-side on the next /api/crew POST validation (defensive — future gates will use the same validation hook).
- **Concurrent edits**: if the crew file is edited externally between the player viewing the shop and confirming a purchase, the POST-and-refetch pattern will either succeed (optimistic, value merged) or the view will re-render from the server-side canonical state on next tab load. No locking needed for the single-player case.

## Data model changes

### `CrewMember` (`src/types.ts`)
Add one field:
```ts
ownedCards: Record<string, number>;  // cardId → count owned
```
Legacy crew records load with `{}` (same pattern as `relationships`). `createCrewMember` initializes with `{}`.

### `CCGCard` (`src/types.ts`)
Add three optional fields:
```ts
purchasable?: boolean;   // true = listed in Requisitions shop
purchasePrice?: number;  // DC cost; used when purchasable === true
deckExclude?: boolean;   // true = auto-deckbuilder skips this card (summon-only tokens)
```
Existing 48 cards get none of these → stay earned-only, deck-eligible. The 13 purchasable cards set `purchasable` and `purchasePrice`. The `sec-boarding-team` token sets `deckExclude`.

### `battle-decks.json`
Append 13 new card entries (plus 1 internal-only `sec-boarding-team`) to the existing `cards` map. No changes to the `decks` map: decks are built dynamically from owned cards + tier-gated pool (see below).

## Deckbuilder integration

The existing deckbuilder picks 20 cards at battle start from the officer's tier-unlocked pool. New algorithm:

1. **Seed owned-card copies first.** For each `(cardId, count)` in `ownedCards`, add `count` copies of the card to the deck (up to 20). Order: legendaries first (so they're guaranteed), then epic/rare/common. Within a rarity, preserve insertion order for determinism in tests.
2. **Fill remaining slots (20 − seeded count) from the tier-gated pool**, same logic as today, excluding cards already present in the deck if we don't want stacked overflow beyond the owned count.
3. **If seeded count > 20**: the deck is 20 slots, so cards that didn't fit stay in the collection and cycle into future decks (simple random selection from owned cards). Unreachable until the player owns 10+ duplicates.

Weapon cards (like the Phaser Bank and future purchasable weapons) follow the same rule — owned weapon enters the deck, drawing is normal.

## Code impact

| File | Change |
|---|---|
| `src/types.ts` | `ownedCards` on `CrewMember`; `purchasable`/`purchasePrice` on `CCGCard`. |
| `src/types.ts` (`createCrewMember`) | Initialize `ownedCards: {}`. |
| `src/data/battle-decks.json` | 14 new entries (13 purchasable + 1 summoned token). |
| `src/server/battle-engine.ts` (deckbuilder) | Seed owned cards before filling from tier pool. ~25 LOC change. |
| `src/web/game.ts` | New `renderRequisitions()` screen, `[6]` keyboard handler, purchase state machine, confirm flow. ~220 LOC. |
| `src/web/game.ts` (browser `CrewMember` interface) | Mirror `ownedCards` field. |
| `src/web/shared.css` | Shop grid layout, rarity section headers, owned/buy button states. |
| `src/__tests__/battle-engine.test.ts` | Tests for deckbuilder respecting owned cards; 1-of legendary and 2-of other rarities. |
| `src/__tests__/card-shop.test.ts` (new) | `canBuy` / `buyCard` unit tests: insufficient credits, legendary cap, duplicate cap. |

## Testing plan

- **Deckbuilder**: unit tests that a crew with specific `ownedCards` produces a deck containing those copies in the expected count, with the remainder filled from tier-gated pool.
- **Purchase validation**: unit tests that `canBuy` returns false for insufficient credits, legendary-already-owned, and non-legendary at 2-of.
- **Card data sanity**: snapshot test that every card with `purchasable: true` has a valid `purchasePrice` matching its rarity (40/100/250/600).
- **Manual QA** (after implementation):
  - Buy each rarity at least once; verify credits deduct and collection count increments.
  - Start a Space Battle after buying 1 legendary — confirm the legendary appears in the deck.
  - Attempt to buy a legendary twice; confirm second purchase is blocked.
  - Load an older `crew.json` without `ownedCards`; confirm shop opens cleanly with empty collection.

## Future work (explicitly deferred)

1. **Tiered unlock gates** — replace flat pricing with skill + relationship prerequisites. The `purchasable` flag stays; a new `purchaseGates: { skill?, relationship?, reputation? }` field layers on.
2. **Other departments** — Engineering / Science / Medical / Ops / Flight Control card shops. Same mechanic, different card sets.
3. **Requisition Packs** — a 150 DC gacha that rolls 3 random cards weighted toward common, with pity timer for legendaries.
4. **Manual deckbuilder** — a separate "Deck" tab where the player picks which 20 cards of their owned pool form the deck.

## Success criteria

- Ensign Goose can enter `[6] Requisitions`, spend credits on any of the 13 cards, and see their collection persist across sessions.
- Purchased cards reliably appear in the next Space Battle's 20-card deck.
- No regressions to existing battles — officers who haven't bought anything see the same deck behavior as today.
- All new cards play correctly using existing engine mechanics.
