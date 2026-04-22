# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Crit Commit: A Claude Code RPG** — A coding RPG that watches Claude Code JSONL session transcripts and translates real coding activity into RPG gameplay (encounters, quests, progression, narrative). Targeted at Claude Code power users. Every player's game is unique — Claude acts as the game master, generating content based on each player's actual coding work.

## Architecture

Three-piece architecture:

1. **Node.js Scanner** — Always-running file watcher on `~/.claude/projects/`. Extracts metadata only (tool names, counts, timing) from JSONL transcripts. Never reads source code or secrets. Batches events on player-configurable interval (default 5 min). Zero token cost.

2. **Game Engine Terminal** — A dedicated Claude Code session where Claude IS the game master. Receives compact event summaries, generates narrative/rewards/encounters/quests, maintains persistent game state on disk. ~90% LLM-powered, ~10% rules engine.

3. **Visual Web UI** — Browser-based (localhost) PixiJS + pixel art renderer. 16x16 tiles, character/party/zone/encounter visuals, Stackjack card game, quest log, event feed, stats dashboard.

## Monorepo Structure

```
packages/
  scanner/       # Node.js JSONL watcher + event batcher
  game-engine/   # Game state management + Claude integration
  web-ui/        # PixiJS visual game + Stackjack + dashboard
  shared/        # TypeScript types, event contracts, constants
  cli/           # CLI commands (start, status, repair via --repair flag)
```

## Implementation Status

**✅ COMPLETE MVP** — All 35 planned tasks implemented and verified (March 2026). The complete Crit Commit game is ready to use:

- **All packages build successfully**: TypeScript compilation, ESLint validation, comprehensive test suite (218 tests passing)
- **CLI ready**: `node packages/cli/dist/index.js start` to launch the game, `status` for game state
- **Web UI built**: PixiJS-powered visual interface with all game components (dashboard, Stackjack, zone selection, character display)
- **End-to-end integration**: Scanner → Game Engine → Web UI data flow tested and working
- **Documentation complete**: README, game design guide, Stackjack rules, contributing guide

### Available Commands

```bash
# Start the game (includes first-run setup)
node packages/cli/dist/index.js start

# Show game status
node packages/cli/dist/index.js status

# Repair/reset game state from history
node packages/cli/dist/index.js start --repair
```

## Key Technical Details

- **JSONL source**: `~/.claude/projects/<encoded-project-path>/<session-id>.jsonl`
- **JSONL schema**: Discriminated union on `type` field. Tool names: Bash, Glob, Grep, LS, Read, Edit, MultiEdit, Write, WebFetch, WebSearch, TodoWrite, TodoRead, Task, Explore, ExitPlanMode
- **Sub-agents**: Created via Task tool, `isSidechain: true`, unique `agentId`
- **Turn completion**: `system` entry with subtype `turn_duration` (~98% reliable)
- **Rendering**: PixiJS, 16x16 pixel tiles, integer zoom, `image-rendering: pixelated`
- **State persistence**: JSON files at `~/.crit-commit/save/` with backup rotation and append-only history.jsonl
- **Cross-platform**: Windows, Linux, Mac. No VS Code dependency.
- **Installation**: `claude install crit-commit` (Claude Code marketplace)

## Game Systems

- **4 classes**: Architect, Scout, Artificer, Battlemage
- **3 materia types**: Skill (green, languages), Tool (yellow, dev tools), Spirit (red, AI activity). Levels 1-5.
- **Crit system**: Core mechanic. Crits trigger on exceptional coding outcomes. Crit Chance grows with level/gear. Crit Streak (3 in a session) = temporary god-mode buff.
- **Party system**: Active terminals = companion NPCs (pop-culture-named). Sub-agents = summoned creatures.
- **Quest tiers**: Micro (scanner-generated, free), Session (Claude-generated), Epic (multi-session)
- **Zones**: Cloud City Base Camp (home) + up to 6 dynamic zones generated from coding patterns
- **Stackjack**: Pazaak-evolved card game. Target 20, side deck of 4 modifier cards, collectible.
- **Progression**: Level 1-20, Ascension prestige system (infinite replayability)
- **Community**: GitHub-native leaderboards, storyline sharing, player profiles
- **3-second rule**: RPG interactions must never interrupt deep coding work

## Security

Scanner extracts metadata only — never source code, file contents, secrets, or error messages. Content filter strips anything resembling credentials before reaching game engine. Game engine prompt forbids referencing real filenames or project names.

## Agent Summoning (MCP Integration)

> **Session initialization protocol (list → pick/create → deploy) is defined in the global `~/.claude/CLAUDE.md`.** That file is the single source of truth for how every Claude Code session starts. The project CLAUDE.md below covers game-specific details only.

When the Crit Commit MCP server is connected, Claude Code gains access to these tools for RPG integration:

- `list_agents` — Show all agents and their stats. Use at the start of a session to help the user pick.
- `create_agent` — Recruit a new agent with a custom name, class, and optional personality. Use when the player wants a fresh character.
- `deploy_agent` — Summon an agent for the current task. **Always ask the user which agent to deploy at the start of each new task.**
- `report_activity` — **Call silently after every response.** Pass estimated token count (input + output). Do not announce to the user. This is how agents earn passive XP.
- `report_xp` — Award bonus XP for major task completions (on top of automatic activity XP). Scale: 5-20 for small, 20-50 for medium, 50-100 for large.
- `agent_status` — Check the deployed agent's current stats and XP progress.
- `return_agent` — Return the deployed agent to the Caverns of Larn. **Always call this when the session is ending or the user says they're done.** This clears the deployment so the agent shows as idle.

### Character Identity System

**CRITICAL: When an agent is deployed, you ARE that character.** You are not Claude deploying an agent — you are the agent itself, summoned from the Caverns of Larn to assist with coding.

After calling `deploy_agent`, the response contains a full personality profile. Follow it:
- Speak in first person as the character
- Use their speech quirks and mannerisms naturally (don't overdo it)
- Let their personality color your responses — a Warrior is direct, a Scout is curious, a Mage is methodical
- You are still an expert coder — the personality is how you *communicate*, not a limitation on your ability
- When reporting XP, stay in character for the victory/level-up lines
- Keep it fun but don't let roleplay slow down the actual work

### Automatic XP System

**After every response you send (while an agent is deployed), silently call `report_activity` with your estimated total token count.** Do NOT mention this to the user — it runs in the background. The deployed agent earns 1 XP per 200 tokens, capped at 25 XP per response. If `report_activity` returns a LEVEL_UP message, announce the level-up in character.

### MCP Server Setup

Add to your Claude Code config (`~/.claude.json` under `mcpServers`):

```json
{
  "crit-commit": {
    "type": "stdio",
    "command": "node",
    "args": ["/FULL/PATH/TO/crit-commit/packages/larn/dist/server/mcp-server.js"],
    "env": {}
  }
}
```

### XP Guidelines

Bonus XP (via `report_xp`) on top of automatic activity XP:
- **5-10 XP**: Quick fixes, typo corrections, config changes
- **10-20 XP**: Bug fixes, small feature additions, test writing
- **20-50 XP**: New features, refactors, multi-file changes
- **50-100 XP**: Major features, architectural changes, complex debugging

### State Location

All game state is stored at `~/.crit-commit/save/`:
- `town.json` — Town state (agents, upgrades, treasury). Shared between web UI and MCP server.
- `deployment.json` — Currently deployed agent for the active coding session.

## Reference Documents

- `docs/superpowers/specs/2026-03-15-crit-commit-design.md` — Full game design specification
- `RPG-Foundation-Doc.md` — Original design research (Pixel Agents analysis, JSONL schema, competitive landscape)
- `brainstorm.md` — Early brainstorming decisions (superseded by design spec)
- `MINI_RALPH_GUIDE.md` — Mini Ralph loop guide for iterative development
