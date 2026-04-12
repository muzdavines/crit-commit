# Crit Commit: Roguelike Branch — Development Plan

**Date:** April 12, 2026  
**Baseline:** Current MVP (35 tasks complete, 218 tests, 5 packages)  
**Target:** Roguelike branch per GDD-ROGUELIKE.md

---

## Overview

The existing codebase has solid infrastructure (scanner, file watcher, state persistence, WebSocket server, PixiJS renderer) but the game systems need to be redesigned around the new core loop: Work = XP, Dungeons = Loot, deterministic engine, agent identity.

This plan is organized into phases. Each phase is independently shippable — the game works at the end of each phase, just with fewer features.

---

## What We Keep

These existing systems carry forward with modifications:

| System | Package | Status | Changes Needed |
|--------|---------|--------|---------------|
| File watcher (chokidar) | scanner | Keep as-is | None — solid incremental JSONL watching |
| JSONL parser | scanner | Keep as-is | None — tool extraction, secret stripping works |
| Event accumulator | scanner | Modify | Add agent-session binding, remove Claude-specific batching |
| State manager | scanner | Modify | New save schema (roster.json, inventory.json, souls/) |
| WebSocket server | scanner | Keep as-is | Message types will change but transport is fine |
| Express server | scanner | Keep as-is | Add new API routes for agent management |
| PixiJS renderer | web-ui | Major rework | New scenes: roster, dungeon sim, loot screen |
| WebSocket client | web-ui | Keep as-is | Message handlers will change |
| Game store (observable) | web-ui | Modify | New state shape |
| CLI framework | cli | Modify | New commands: bind, roster, soul |
| TypeScript monorepo | all | Keep as-is | Build system, ESLint, Vitest all stay |

## What We Cut

These systems are removed entirely:

| System | Package | Reason |
|--------|---------|--------|
| Claude invoker | game-engine | No LLM in gameplay |
| Prompt builder | game-engine | No LLM in gameplay |
| Response parser | game-engine | No LLM in gameplay |
| Micro-quest engine | scanner | Replaced by XP-from-work system |
| Zone manager | game-engine | Replaced by dungeon system |
| Party manager (as-is) | game-engine | Replaced by agent roster system |
| Narrative event system | shared | No Claude-generated narrative |
| Quest types/system | shared | Replaced by dungeon run goals |

## What We Build New

| System | Package | Priority |
|--------|---------|----------|
| Agent roster manager | game-engine | Phase 1 |
| Soul file generator/updater | game-engine | Phase 1 |
| XP calculator (work-based) | game-engine | Phase 1 |
| Agent-session binding | scanner | Phase 1 |
| Dungeon generator (procedural) | game-engine | Phase 2 |
| Combat engine (deterministic) | game-engine | Phase 2 |
| Loot table + drop system | game-engine | Phase 2 |
| Dungeon simulation runner | game-engine | Phase 2 |
| Gear system (equip/stats) | game-engine | Phase 2 |
| Dungeon visualization (PixiJS) | web-ui | Phase 3 |
| Roster/inventory UI | web-ui | Phase 3 |
| Prep screen UI | web-ui | Phase 3 |
| Loot results screen | web-ui | Phase 3 |
| Party dungeon mechanics | game-engine | Phase 4 |
| Dungeon varieties/tiers | game-engine | Phase 4 |
| Consumables system | game-engine | Phase 4 |

---

## Phase 1: Agent Foundation

**Goal:** Agents exist, earn XP from real work, persist on disk, have soul files.  
**Estimated tasks:** 12-15  
**Shippable state:** Scanner runs, watches work, agents level up. No dungeon yet.

### 1.1 New Shared Types

- Define `Agent` type (name, class, level, xp, stats: hp/atk/def/luck, equipped gear, run history)
- Define `AgentRoster` type (collection of agents)
- Define `Inventory` type (global loot pool, not per-agent)
- Define `GearItem` type (name, rarity, slot, stat bonuses, level req, class restriction)
- Define `DungeonRun` type (stub — dungeon ID, agent(s), floors reached, loot gained, timestamp)
- Define new `SaveState` type (roster + inventory + settings)
- Define `SoulFile` type (structured content that gets serialized to markdown)
- Update `ServerMessage` / `ClientMessage` WebSocket types for new state shape
- Remove old types: `GameState`, `Quest`, `Zone`, `Materia`, `NarrativeEvent`, `GameEngineRequest/Response`

### 1.2 Agent Roster Manager (game-engine)

- `createAgent(name, className)` → Agent — initialize level 1 agent with class base stats
- `getAgent(name)` → Agent
- `listAgents()` → Agent[]
- `awardXP(agentName, amount)` → apply XP, check level-up, return updated agent
- `calculateLevelStats(level, className)` → base HP/ATK/DEF/LUCK for this level and class
- `getLevelThreshold(level)` → XP required to reach next level
- Write tests for all roster operations

### 1.3 XP Calculator (game-engine)

- `calculateSessionXP(events: BatchedEvents, agent: Agent)` → total XP with breakdown
- Implement XP table from GDD (edits, creates, tests, commits, etc.)
- Implement class XP multiplier (+50% for specialty actions)
- Implement rested bonus (first session of day +25%)
- Implement streak bonus (consecutive days +10%, cap +30%)
- Implement diminishing returns (20+ same action tapers)
- Write tests for XP calculations, edge cases, anti-grind

### 1.4 Soul File System (game-engine)

- `generateSoulFile(agent: Agent)` → markdown string
- `writeSoulFile(agent: Agent)` → writes to `~/.crit-commit/souls/<name>.md`
- `updateSoulFile(agent: Agent)` → updates existing soul file with new stats/history
- Soul file template: name, class, level, stats, personality, achievements, gear, voice guide
- Soul file should be valid as a CLAUDE.md-style instruction document
- Write tests for soul file generation and parsing

### 1.5 Agent-Session Binding (scanner)

- Add `crit-commit bind <agent-name>` CLI command
- Binding writes a small marker file: `~/.crit-commit/cache/active-bindings.json`
- Maps: session path → agent name
- Scanner reads binding on startup and on file change
- When accumulator flushes, XP is attributed to the bound agent
- Handle unbound sessions gracefully (XP goes to a "bank" that can be assigned later, or is discarded)
- Write tests for binding lifecycle

### 1.6 State Manager Updates (scanner)

- Update save/load to use new schema: `roster.json`, `inventory.json`
- Create `~/.crit-commit/souls/` directory on first run
- Maintain atomic write + backup pattern from existing code
- Migrate existing `game-state.json` to new schema (or fresh start with warning)
- Update pending events cache to include agent binding info
- Write tests for new save format

### 1.7 Orchestrator Rework (scanner)

- Remove Claude invocation from batch processing
- Remove micro-quest generation
- New batch flow: flush events → calculate XP → award to agent → save state → update soul → push WebSocket
- Keep batch interval config (but rename to "XP update interval" conceptually)
- Keep file watcher integration as-is
- Write integration tests for new batch flow

### 1.8 CLI Updates (cli)

- `crit-commit start` — launch scanner + server (keep existing)
- `crit-commit bind <agent-name>` — bind current session to agent
- `crit-commit roster` — list all agents with levels/stats
- `crit-commit create <name> <class>` — create a new agent
- `crit-commit soul <agent-name>` — print soul file path
- `crit-commit status` — show running scanner status + active bindings
- First-run flow: create first agent (name + class) instead of character setup

---

## Phase 2: Dungeon Engine

**Goal:** Dungeons exist and can be run. Deterministic, seeded, testable.  
**Estimated tasks:** 15-20  
**Shippable state:** Agents earn XP from work, then run dungeons in the terminal (text output). Loot is real.

### 2.1 Dungeon Generator (game-engine)

- `generateDungeon(type, tier, seed)` → Dungeon (list of floors)
- Each floor: sequence of encounters (combat, trap, treasure, rest, shop, event)
- Floor difficulty scales with depth
- Encounter density and type distribution varies by dungeon type
- Seeded RNG so dungeons are reproducible given same seed
- Define at least 1 dungeon type for MVP (generic "Dungeon")
- Write tests: same seed = same dungeon, difficulty scales, floor count in range

### 2.2 Combat Engine (game-engine)

- `resolveCombat(agent: Agent, enemy: Enemy)` → CombatResult
- Deterministic: given same inputs, same output
- Factors: agent stats (HP/ATK/DEF/LUCK + gear bonuses), enemy stats, RNG seed
- Output: damage dealt, damage taken, turns elapsed, crit triggers, result (win/lose)
- Agent HP tracks across the full dungeon run (not reset per floor)
- Define `Enemy` type with stat scaling based on floor depth
- Define enemy variety (at least 5 base enemy types with different stat profiles)
- Write extensive tests: combat math, edge cases, gear bonuses apply correctly

### 2.3 Loot System (game-engine)

- `generateLoot(floorDepth, tier, luck, seed)` → LootDrop[]
- Loot tables with rarity distribution (per GDD)
- Floor depth increases rare/legendary chances
- Agent luck stat influences drop quality
- Gear generation: name, rarity, slot, stat bonuses, level requirement
- Procedural gear naming (adjective + noun pattern, e.g., "Blazing Debug Hammer")
- Write tests: rarity distribution over N rolls, floor depth increases quality, luck matters

### 2.4 Dungeon Runner (game-engine)

- `runDungeon(agents: Agent[], dungeon: Dungeon, seed: number)` → DungeonRunResult
- Processes floor by floor: encounters → combat → loot → HP tracking → next floor
- Callback triggers when agent HP ≤ 0: agent is extracted with current loot
- For parties: individual agents can be called back while others continue
- Run ends when all agents are called back (or dungeon is cleared, if that's possible)
- Returns: floors reached, loot collected per agent, combat log, callback floor
- The combat log is the data source for the visualization (Phase 3)
- Write tests: run completes, loot accumulates, callback triggers correctly, party runs work

### 2.5 Gear Manager (game-engine)

- `equipGear(agent: Agent, item: GearItem)` → updated agent
- `unequipGear(agent: Agent, slot)` → updated agent + item back to inventory
- `calculateGearBonuses(agent: Agent)` → stat modifiers from all equipped gear
- Class restrictions enforced (Battlemage bypasses)
- Level requirements enforced
- Global inventory management (add loot from dungeon, remove equipped items)
- Write tests: equip/unequip, restrictions, stat calculations

### 2.6 Dungeon Run Integration

- Wire dungeon runner into orchestrator (new message type: `start_dungeon`)
- Client sends: agent name(s), dungeon type, dungeon tier
- Server validates: agents exist, meet level requirements, aren't already in a run
- Server generates dungeon, runs simulation, returns full result
- State manager saves: updated inventory (new loot), run history, updated agent soul files
- WebSocket pushes: dungeon result (full combat log for visualization)

---

## Phase 3: Visual Experience

**Goal:** Dungeon runs are visualized in real-time pixel art. Full UI for roster, inventory, prep, and results.  
**Estimated tasks:** 15-20  
**Shippable state:** The game looks and feels like a game. This is the "wow" phase.

### 3.1 Roster Screen (web-ui)

- Display all agents: name, class, level, XP progress bar, equipped gear
- Select agent → detail view with full stats, run history, soul file preview
- Create new agent flow (name input, class selection)
- Agent status indicators: idle, working (scanner active), in dungeon

### 3.2 Inventory Screen (web-ui)

- Global loot inventory grid
- Filter by: rarity, slot type, class restriction
- Sort by: rarity, stat value, level requirement
- Equip/unequip onto agents (drag or click)
- Gear detail tooltip: stats, rarity, requirements

### 3.3 Dungeon Prep Screen (web-ui)

- Select dungeon type and tier
- Select agent(s) to send
- Show agent stats with gear preview
- Show dungeon difficulty rating vs. agent power level
- "Launch" button to start the run

### 3.4 Dungeon Visualization (web-ui)

This is the centerpiece visual experience. The combat log from Phase 2 becomes the data source for an animated playback.

- **Floor rendering:** Procedural tile-based rooms using PixiJS
- **Agent sprite:** Animated character walking through rooms
- **Enemy sprites:** Different sprites per enemy type
- **Combat animation:** Attack, damage numbers, HP bars, crit effects
- **Loot animation:** Chest opening, item pickup, rarity glow
- **Callback animation:** Teleport effect when HP hits zero
- **Floor transitions:** Stairs/portal animation between floors
- **HUD overlay:** Current floor, agent HP, loot collected, timer
- **Speed controls:** 1x, 2x, 4x playback speed

The sim doesn't need to be "real-time computed" — the dungeon result is already calculated in Phase 2. The visualization is a playback of the combat log with animations. This means:

- No server calls during playback
- Can be paused, sped up, rewound
- Consistent experience regardless of connection

### 3.5 Results Screen (web-ui)

- Run summary: floors reached, total loot, highlights
- Loot grid: all items found, with rarity highlighting
- Agent status: XP (from work, displayed as context), new level if applicable
- "Run Again" / "Return to Roster" buttons
- Run history: past runs listed with floor depth and notable loot

### 3.6 Dashboard Rework (web-ui)

- Replace current dashboard with new home screen
- Active agents summary (who's working, who's idle)
- Recent dungeon runs
- XP ticker (if scanner is active and agents are working)
- Quick-launch dungeon button for ready agents

---

## Phase 4: Depth and Polish

**Goal:** Multiple dungeon types, party mechanics, consumables, balance pass.  
**Estimated tasks:** 10-15  
**Shippable state:** A deep, replayable game with meaningful choices.

### 4.1 Dungeon Varieties

- Design 3-5 dungeon types with distinct floor generation, enemy rosters, and loot pools
- Each type has tiered difficulty (Tier 1, 2, 3 minimum)
- Level requirements per tier
- Unique visual themes per dungeon type (different tile sets, enemy sprites, ambient effects)

### 4.2 Party Dungeon Mechanics

- Group dungeon scaling (harder enemies, better loot)
- Party composition bonuses (e.g., one of each class = synergy buff)
- Individual callback handling (one agent down, others continue)
- Loot distribution rules (shared pool with class-appropriate weighting)

### 4.3 Consumables

- Potions (HP restore mid-dungeon)
- Scrolls (temporary stat buffs)
- Charms (luck boost for a run)
- Acquired from dungeon loot drops
- Equipped in prep phase (limited slots)
- Consumed during run (cannot be recovered)

### 4.4 Balance Pass

- Playtest XP curve: does leveling feel rewarding?
- Playtest dungeon difficulty: are floor depths appropriate for agent levels?
- Playtest loot: is gear meaningful? Do upgrades feel good?
- Playtest pacing: are dungeon runs the right length?
- Adjust all numbers based on real usage data

### 4.5 Stackjack Integration (Optional)

- Evaluate whether Stackjack fits the new model
- Possible integration: Stackjack as a dungeon encounter type (gambling floor)
- Possible integration: Stackjack in the base camp / between runs
- Card drops from dungeons feed into Stackjack collection

---

## Task Ordering and Dependencies

```
Phase 1 (Agent Foundation)
├── 1.1 Shared Types ← START HERE (everything depends on types)
├── 1.2 Roster Manager ← depends on 1.1
├── 1.3 XP Calculator ← depends on 1.1
├── 1.4 Soul File System ← depends on 1.2
├── 1.5 Agent-Session Binding ← depends on 1.1, 1.2
├── 1.6 State Manager Updates ← depends on 1.1
├── 1.7 Orchestrator Rework ← depends on 1.2, 1.3, 1.5, 1.6
└── 1.8 CLI Updates ← depends on 1.2, 1.5

Phase 2 (Dungeon Engine)
├── 2.1 Dungeon Generator ← depends on Phase 1 complete
├── 2.2 Combat Engine ← depends on 2.1
├── 2.3 Loot System ← depends on 2.1
├── 2.4 Dungeon Runner ← depends on 2.1, 2.2, 2.3
├── 2.5 Gear Manager ← depends on 1.1 (can parallel with 2.1-2.3)
└── 2.6 Dungeon Run Integration ← depends on 2.4, 2.5

Phase 3 (Visual Experience)
├── 3.1 Roster Screen ← depends on Phase 1
├── 3.2 Inventory Screen ← depends on 2.5
├── 3.3 Dungeon Prep Screen ← depends on 2.6
├── 3.4 Dungeon Visualization ← depends on 2.6 (THE BIG ONE)
├── 3.5 Results Screen ← depends on 2.6
└── 3.6 Dashboard Rework ← depends on 3.1-3.5

Phase 4 (Depth and Polish)
└── All tasks depend on Phase 2-3 complete
```

---

## Estimated Scope

| Phase | Tasks | Complexity | Notes |
|-------|-------|-----------|-------|
| Phase 1 | 12-15 | Medium | Mostly reworking existing patterns |
| Phase 2 | 15-20 | High | Core new game systems, heavy logic |
| Phase 3 | 15-20 | High | PixiJS animation work, UI design |
| Phase 4 | 10-15 | Medium | Content and polish, depends on playtesting |
| **Total** | **52-70** | | |

---

## Development Approach

Each phase should follow the existing project's Ralph loop pattern:

1. Create a `plan-phase-N.md` with atomic tasks
2. Each task: implement → lint → typecheck → build → test → commit
3. Test gates as backpressure — bad code gets rejected immediately
4. Progress lives in the filesystem and git, resilient to interruption

Branch from current `main` before starting. The existing MVP can live on its own branch as a reference.
