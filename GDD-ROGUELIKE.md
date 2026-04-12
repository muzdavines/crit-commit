# Crit Commit: Roguelike Branch — Game Design Document

**Version:** 1.0  
**Date:** April 12, 2026  
**Branch:** roguelike  
**Status:** Design Phase

---

## 1. Vision

Crit Commit is a coding RPG where Claude Code agents are persistent characters in a game world. Players earn XP by doing real work with their agents. They spend that XP's rewards by sending those agents into procedurally generated dungeon runs — roguelike simulations that play out in real-time pixel art. 

**The dungeon run is what you do during a break, over lunch, or at the end of the day. It's the treasure chest you earned by doing real work.**

Work = XP. Dungeons = Loot.

---

## 2. Core Loop

```
┌─────────────────────────────────────────────────────────┐
│                                                         │
│   1. WORK PHASE                                         │
│   User does real work in Claude Code.                   │
│   The agent has a name and identity.                    │
│   Scanner watches session, accumulates XP.              │
│                                                         │
│   2. BANK PHASE                                         │
│   Work session ends.                                    │
│   XP is sent to the game for that specific agent.       │
│   Agent levels up, gets stronger.                       │
│                                                         │
│   3. PREP PHASE                                         │
│   Player opens the game.                                │
│   Equips gear on agents, picks a dungeon.               │
│   Chooses solo or party composition.                    │
│                                                         │
│   4. DUNGEON PHASE                                      │
│   Agent enters dungeon. Sim plays out live.             │
│   Agent descends floors, fights, loots.                 │
│   Agent goes until death — "callback" extracts them.    │
│   Agent keeps all loot collected up to that point.      │
│                                                         │
│   5. RETURN PHASE                                       │
│   Loot is distributed.                                  │
│   Gear makes agents more effective in future dungeons.  │
│   Better dungeons yield rarer loot.                     │
│   Cycle repeats.                                        │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

---

## 3. Agent Identity System

### 3.1 Agents Are Characters

Every Claude Code session is tied to a named agent. That agent is a persistent character in the game world with their own level, gear, inventory, and run history.

### 3.2 Naming and Binding

When a user spins up a new Claude Code session, they designate which agent that session belongs to. This can be:

- An existing agent (continuing to earn XP for a character they've already built)
- A new agent (creating a fresh character)

### 3.3 Soul Files — Agent Infusion

A new Claude Code agent doesn't inherently know who it is in the game. The game solves this through **soul files** — compact identity documents that live on disk and can be loaded into an agent's context.

**Location:** `~/.crit-commit/souls/<agent-name>.md`

**A soul file contains:**

- Agent name and class
- Current level and key stats
- Personality archetype (generated at creation)
- Notable achievements and dungeon history
- Current gear loadout
- A short "voice guide" — how this agent talks and approaches work
- CLAUDE.md-compatible instructions so the agent can stay in character while working

**Infusion flow:**

1. Player creates an agent in the game (name, class selection)
2. Game generates a soul file at `~/.crit-commit/souls/<name>.md`
3. When starting a Claude Code session, the user tells the agent to read its soul file
4. The agent now knows who it is — its personality, its history, its role in the party

Soul files are updated after every work session (XP gains) and every dungeon run (loot, achievements, death record).

### 3.4 Agent Roster

Players maintain a roster of agents. Over time, this becomes a stable of characters at different levels with different gear, suited for different dungeons. Managing your roster — who to send where, who needs more XP, who has the right gear for a specific dungeon — is a meaningful strategic layer.

---

## 4. Work Phase — XP Economy

### 4.1 XP Sources

All XP is earned through real work in Claude Code. The scanner watches JSONL transcripts and extracts metadata only (never source code or secrets).

**XP is awarded for productive actions:**

| Action | Base XP | Notes |
|--------|---------|-------|
| File edit | 3 | Per file touched |
| File created | 5 | New files only |
| Tests run | 5 | Per test invocation |
| Tests passed | 2 | Per passing test |
| Bug fixed (red → green) | 15 | Detected via test state change |
| Git commit | 10 | Per commit |
| Git push | 15 | Per push |
| Search/investigation | 2 | Grep, Glob, Read |
| Sub-agent spawned | 8 | Task tool with isSidechain |
| Sub-agent completed | 12 | Successful return |
| Session duration bonus | 1/min | Capped at 60/session |

### 4.2 XP Modifiers

- **Class bonus:** Each class has a +50% XP multiplier for their specialty actions (see Section 5)
- **Rested bonus:** First session of the day gets +25% XP
- **Streak bonus:** Working 3+ consecutive days grants +10% per day (caps at +30%)

### 4.3 Anti-Grind Protections

- Diminishing returns on repetitive actions within a single session (20+ of the same action starts tapering)
- Session XP is soft-capped (prevents AFK grinding)
- XP rewards outcomes over inputs — tests passing is worth more than tests run

### 4.4 Leveling

Agents level from 1 to a soft cap (exact cap TBD — high enough that it takes weeks of real work to reach). Each level increases base stats that affect dungeon performance:

- **HP** — How deep the agent can go before callback
- **Attack** — Damage dealt in encounters
- **Defense** — Damage reduced from encounters
- **Luck** — Affects loot quality and crit chance in dungeons

The leveling curve should feel rewarding in the first few days (levels come fast), then slow down meaningfully so that each level feels earned through real work.

---

## 5. Character Classes

Classes determine XP specialization and dungeon combat style. Choosing a class is permanent for that agent.

### 5.1 Class Definitions

**Architect**
- XP specialty: Bash commands, system operations, infrastructure work
- Dungeon style: High HP, high defense, slower but tanky. Survives deep runs.
- Identity: The builder. Steady, methodical, enduring.

**Scout**  
- XP specialty: Read, Grep, Glob — search and investigation
- Dungeon style: High luck, moderate speed. Finds better loot, avoids some traps.
- Identity: The investigator. Curious, quick, perceptive.

**Artificer**
- XP specialty: Write, Edit — file creation and modification
- Dungeon style: High attack, moderate HP. Clears floors fast but takes more damage.
- Identity: The creator. Inventive, aggressive, productive.

**Battlemage**
- XP specialty: No specialty — flat XP rate across all actions
- Dungeon style: Balanced stats. Jack of all trades, master of none. Can equip any gear type.
- Identity: The generalist. Adaptable, versatile, unpredictable.

### 5.2 Class Balance Philosophy

Work = pure XP. The type of work does not affect dungeon stats. Class choice determines:
1. Which coding activities give you the XP multiplier (work phase)
2. How your base stats are distributed (dungeon phase)
3. Which gear types you can equip (prep phase)

---

## 6. Dungeon System

### 6.1 Core Dungeon Mechanics

Dungeons are procedurally generated, floor-based roguelike simulations. The agent enters, descends floor by floor, and goes until death triggers a callback.

**Structure:**
- Each dungeon has a floor count range (e.g., 10-25 floors for a Tier 1 dungeon)
- Each floor contains a sequence of encounters (combat, traps, treasure, shops, events)
- Difficulty scales with floor depth
- Loot quality scales with floor depth
- The agent always goes until callback — no voluntary extraction

**Callback:**
When an agent's HP reaches zero, the callback triggers. The agent is extracted with all loot collected up to that point. Callback is not failure — it's the natural end of every run. Going deeper before callback = more loot = better run.

### 6.2 Floor Generation

Each floor is procedurally generated from a seed influenced by:
- Dungeon type/tier
- Floor depth
- RNG seed

A floor consists of a sequence of rooms/encounters. The exact format and varieties of floor generation are TBD (see Section 6.5).

### 6.3 Combat

Combat is auto-resolved. The agent fights based on their stats (level, class, gear). The player does not make real-time decisions during the dungeon — the simulation plays out based on pre-run choices.

**Combat factors:**
- Agent stats (HP, Attack, Defense, Luck)
- Equipped gear bonuses
- Enemy type and scaling
- Floor depth multiplier
- RNG

**Dungeon Crits:**
Agents can land critical hits during combat, dealing increased damage. Crit chance is derived from the Luck stat. Crits are a visual highlight during the sim — satisfying to watch, but not player-controlled. The "Crit" in "Crit Commit" carries forward as a core combat mechanic.

### 6.4 Loot

Loot is the primary reward of dungeon runs. Loot does NOT include XP — XP is only earned through work.

**Loot types:**

| Type | Effect | Examples |
|------|--------|---------|
| Gear (Weapon) | Increases attack stat | Pixel Blade, Debug Hammer, Recursion Staff |
| Gear (Armor) | Increases defense/HP | Firewall Shield, Exception Armor |
| Gear (Accessory) | Various bonuses | Lucky Token (+luck), Sprint Boots (+speed) |
| Consumables | Single-use dungeon buffs | HP Potion, Shield Scroll, Luck Charm |
| Materials | Crafting components (future) | Iron Shard, Magic Thread, Crit Crystal |
| Cards | Stackjack cards (if retained) | TBD |
| Cosmetics | Visual customization | Sprite skins, color palettes, trails |

**Loot rarity:**

| Rarity | Drop Rate | Stat Bonus Range |
|--------|-----------|-----------------|
| Common | ~55% | Low |
| Uncommon | ~25% | Moderate |
| Rare | ~15% | High |
| Legendary | ~5% | Very high + unique effect |

Loot quality improves with floor depth. Deeper floors have higher chances of rare and legendary drops, and the base stat ranges are higher.

### 6.5 Dungeon Varieties

The game will support multiple dungeon types with different characteristics. The specific varieties, themes, and mechanical differences are **TBD** and will be designed in a later phase. The architecture should support:

- Multiple dungeon types with distinct floor generation rules
- Tiered difficulty (Tier 1, 2, 3, etc.) with scaling rewards
- Solo dungeons (single agent)
- Group dungeons (multiple agents in a party)
- Potential for special/event dungeons

### 6.6 Party Dungeons

Players can send multiple agents into a dungeon together. Party mechanics:

- Party composition affects strategy (tank + DPS + support)
- Group dungeons are harder but drop better loot
- Loot is distributed among party members (TBD: shared pool vs. individual drops)
- All party members get called back when the last agent standing hits callback
- Individual agents can be called back earlier if their HP hits zero while others survive

---

## 7. Dungeon Visualization

### 7.1 Presentation

The dungeon sim plays out in real-time in the web UI as an animated pixel art visualization. The player watches their agent(s) descend floors, encounter enemies, fight, take damage, open chests, and eventually get called back.

### 7.2 Visual Style

- Retro pixel art aesthetic
- 16x16 tiles for environments
- Character sprites for agents and enemies
- Smooth animations for combat, movement, loot pickup
- Visual feedback for damage, crits, healing, callbacks
- Floor transition animations

### 7.3 Pacing

The sim should be satisfying to watch but not slow. A typical dungeon run should take approximately:

- Tier 1 (10-15 floors): 3-5 minutes
- Tier 2 (15-25 floors): 5-10 minutes
- Tier 3 (25+ floors): 10-15 minutes

Players should be able to adjust simulation speed (1x, 2x, 4x).

---

## 8. Gear System

### 8.1 Equipment Slots

Each agent has equipment slots:

- **Weapon** — Primary attack modifier
- **Armor** — Primary defense/HP modifier
- **Accessory** — Utility bonuses (luck, speed, special effects)

### 8.2 Gear Properties

Each piece of gear has:

- **Name** — Procedurally generated or hand-authored
- **Rarity** — Common through Legendary
- **Stat bonuses** — Flat additions to base stats
- **Level requirement** — Minimum agent level to equip
- **Class restriction** — Some gear is class-locked (Battlemage can equip anything)

### 8.3 Gear Acquisition

Gear is obtained exclusively through dungeon runs. It cannot be earned through work (that's XP only). This keeps the two economies cleanly separated.

### 8.4 Gear Risk

When an agent enters a dungeon, they carry their equipped gear. Gear is **not lost on callback** — it persists. The risk is purely in consumables used and opportunity cost (you could have sent a better-geared agent to a harder dungeon).

---

## 9. Persistence and State

### 9.1 Save Structure

```
~/.crit-commit/
├── save/
│   ├── roster.json              # All agents, levels, stats
│   ├── inventory.json           # Global loot/gear inventory
│   ├── dungeon-history.json     # Run logs
│   ├── roster.backup.json       # Backup rotation
│   └── history.jsonl            # Append-only event log
├── souls/
│   ├── kael.md                  # Soul file for agent "Kael"
│   ├── darth-pytest.md          # Soul file for agent "Darth Pytest"
│   └── ...
├── config/
│   └── settings.json            # Player settings
└── cache/
    └── pending-events.json      # Buffered XP events
```

### 9.2 What Persists

- Agent roster (all agents, all levels, all stats) — permanent
- Gear and inventory — permanent (gear is never lost)
- Dungeon run history — permanent log
- Soul files — updated after each work session and dungeon run
- Pending XP events — survives crashes, banked on next load

### 9.3 What Doesn't Persist

- Mid-dungeon state — if the game closes during a run, the run is lost (callback triggers immediately with whatever loot was collected)
- Consumables used during a run — spent and gone

---

## 10. Scanner

### 10.1 Architecture

The scanner is a Node.js file watcher that monitors `~/.claude/projects/` for JSONL transcripts. It runs as a background process while the user works.

### 10.2 What It Extracts

Metadata only — never source code, file contents, or secrets:

- Tool names and counts (Edit, Bash, Read, Write, Grep, Glob, etc.)
- File extensions (not full paths)
- Test pass/fail signals
- Git operation types
- Sub-agent lifecycle events
- Session timing and duration

### 10.3 Agent-Session Binding

The scanner needs to know which agent a session belongs to. Options for binding:

1. **CLI command:** `crit-commit bind <agent-name>` run at the start of a session
2. **Session naming:** User names their Claude Code session, scanner maps it
3. **Config file:** Project-level config that maps directories to agents
4. **Prompt convention:** Agent reads its soul file which includes a session registration step

The exact binding mechanism is TBD and should be designed for minimum friction.

### 10.4 Event Batching

Events are batched on a configurable interval (default 5 minutes). At each batch:

1. Accumulator flushes event counts
2. XP is calculated based on action table + modifiers
3. XP is added to the specified agent's total
4. Level-up checks are performed
5. State is saved to disk
6. Soul file is updated if level changed

---

## 11. Technical Architecture

### 11.1 System Overview

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│   Claude Code    │     │    Scanner        │     │    Game Client   │
│   (Terminal)     │     │    (Node.js)      │     │    (Web UI)      │
│                  │     │                   │     │                  │
│  User works      │────▶│  Watches JSONL    │────▶│  Shows roster    │
│  Agent earns XP  │     │  Batches events   │     │  Equip gear      │
│                  │     │  Banks XP         │     │  Launch dungeons  │
│                  │     │  Updates souls    │     │  Watch sim live   │
│                  │     │                   │     │  Collect loot     │
└──────────────────┘     └──────────────────┘     └──────────────────┘
                               │                         │
                               └────────┬────────────────┘
                                        │
                                   WebSocket
                                   (real-time)
```

### 11.2 No LLM in Gameplay

The game engine is fully deterministic. No Claude API calls during gameplay. This means:

- Zero token cost during dungeon runs
- Instant response times
- Offline-capable (once XP is banked)
- Predictable, testable, reproducible outcomes
- No API dependency for the game to function

Claude's only role is as the coding assistant in the work phase. The game itself is a pure rules engine.

### 11.3 Tech Stack

- **Scanner:** Node.js, chokidar (file watching), Express + WebSocket
- **Game Engine:** TypeScript, deterministic RNG (seeded), rules-based combat/loot
- **Web UI:** PixiJS for rendering, WebSocket client for real-time updates
- **Persistence:** JSON files on disk, atomic writes with backup rotation
- **CLI:** Node.js, interactive prompts for setup and agent management

### 11.4 Rendering

- PixiJS canvas
- 16x16 tile-based environments
- Integer zoom, `image-rendering: pixelated`
- Sprite sheets for characters, enemies, items, effects
- Smooth animations for combat, movement, transitions

---

## 12. Future Considerations

These are systems that are not part of the initial build but should be kept in mind architecturally:

- **Crafting:** Combine materials from dungeon runs into gear
- **Stackjack integration:** Card game as a dungeon encounter type or side activity
- **Community/Leaderboards:** Compare dungeon depth records, agent builds
- **Special events:** Time-limited dungeons with unique loot
- **Ascension/Prestige:** End-game system for maxed agents
- **Agent specialization:** Talent trees or skill unlocks as agents level
- **Dungeon modifiers:** Mutators that change dungeon rules for variety
- **Boss encounters:** Special floors with unique mechanics

---

## 13. Design Principles

1. **Work = XP, Dungeons = Loot.** These economies never cross. Always.
2. **The game rewards real work.** Never interrupt, never distract, never slow down coding.
3. **Agents are characters.** They have names, histories, personalities. You build a relationship with them.
4. **Dungeons are the payoff.** The break you earned. The treasure chest for being productive.
5. **Pure roguelike.** Go until you die. Callback extracts you. Do it again.
6. **No LLM in gameplay.** Deterministic, fast, offline-capable, zero cost.
7. **Prep is strategy.** The decisions that matter happen before the run — who goes, what they carry, which dungeon.
8. **Loot is never lost.** Callback saves everything you found. Death is not punishment.
9. **Pixel art, retro feel.** The visual style should be warm, nostalgic, satisfying to watch.
10. **Minimum friction.** Starting a work session and binding an agent should take seconds, not minutes.
