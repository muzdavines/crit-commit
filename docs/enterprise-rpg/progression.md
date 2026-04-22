# Progression

Your officer earns **duty credits** from your coding work, and those credits drive rank progression.

The source of truth for the numbers here is [`packages/enterprise/src/constants.ts`](../../packages/enterprise/src/constants.ts).

## Duty credits

Every time Claude responds, it silently calls `report_activity` with the estimated token count for that exchange. The server converts tokens into credits:

- **1 credit per 200 tokens** (rounded down)
- **Capped at 25 credits per response** — a single huge response can't farm unlimited credits.

Examples:

| Tokens in response | Credits earned |
|---|---|
| 199 | 0 |
| 200 | 1 |
| 1,000 | 5 |
| 5,000 | 25 |
| 100,000 | 25 (capped) |

Credits are added to **both** counters:

- `dutyCredits` — current balance (not currently spent on anything in v0.1; reserved for future assignment costs).
- `lifetimeDutyCredits` — career total. This is what determines your rank.

## Ranks

There are five ranks. Promotion is gated by lifetime duty credits:

| Rank | Lifetime credits required |
|---|---|
| Ensign | 0 (starting rank) |
| Lt. Junior Grade | 500 |
| Lieutenant | 2,000 |
| Lt. Commander | 6,000 |
| Commander | 15,000 |

> **Note (v0.1):** Crossing a threshold doesn't currently auto-promote. The data is tracked and `crew_status` will tell you how close you are, but promotion logic is planned for a later release.

### Evaluation score minimums (planned)

Each rank also has a minimum evaluation score you'll need to keep to qualify for promotion:

| Rank | Minimum evaluation |
|---|---|
| Ensign | 0 |
| Lt. Junior Grade | 55 |
| Lieutenant | 65 |
| Lt. Commander | 75 |
| Commander | 85 |

All officers start with an evaluation of **50**. Commendations raise it, reprimands lower it. (Commendations and reprimands are not awarded by any tool in v0.1 — they're reserved for a future "assignments" system.)

## Skills

Each department starts you with three skills at level 1:

- **Engineering:** Warp Systems, Structural, Power Grid
- **Security:** Tactical, Investigation, Hand-to-Hand
- **Science:** Analysis, Xenobiology, Theoretical
- **Medical:** Trauma, Pathology, Psychology
- **Operations:** Sensors, Logistics, Coordination
- **Flight Control:** Helm, Navigation, Shuttle Ops

Skill leveling is not wired up in v0.1. Levels persist in the save file but stay at 1.

## Assignments (planned)

The design reserves an "assignment" system where officers complete specific missions for duty credit payouts:

| Assignment type | Credit cost |
|---|---|
| DUTY | 10 |
| HOLODECK | 15 |
| DIPLOMATIC | 25 |
| SHIP_CRISIS | 30 |
| AWAY_MISSION | 60 |
| SPACE_BATTLE | 80 |

Higher ranks pay a smaller fraction of the cost (a `RANK_COST_MULTIPLIER` applied to each). In v0.1 this data exists but no MCP tool triggers assignments yet.

## What you can actually do today (v0.1)

- Enlist officers.
- Deploy one per session.
- Accumulate lifetime duty credits from real coding work.
- Check your stats with `crew_status`.
- Relieve your officer of duty.

Everything else (auto-promotion, skill leveling, commendations, assignments) is designed and scaffolded but not yet interactive. The numbers you're earning now will still matter when those systems land.
