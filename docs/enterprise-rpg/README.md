# USS Enterprise: Lower Decks — Player Wiki

Welcome to the Enterprise. You are a junior officer on the USS Enterprise NCC-1701-D, and every Claude Code session you run is a duty shift. Your real coding work earns real duty credits. Real credits earn real promotions. There are six departments to serve in and five ranks to climb.

This is a Star Trek TNG-flavored RPG layer that sits on top of Claude Code. It runs as an MCP server — no web UI, no separate app. You play by coding.

## What's in this wiki

- **[Installation](./installation.md)** — Get the `enterprise-rpg` MCP server running in Claude Code.
- **[Gameplay](./gameplay.md)** — How a session works: enlist, deploy, earn credits, return to quarters.
- **[Departments](./departments.md)** — The six departments, their personalities, skills, and when to pick each one.
- **[Progression](./progression.md)** — Duty credits, rank thresholds, evaluation score, commendations.
- **[MCP Tools Reference](./mcp-tools.md)** — Every tool the server exposes, with parameters and examples.

## The 30-second pitch

1. Connect the `enterprise-rpg` MCP server to Claude Code.
2. Start a coding session. Claude greets you as a Starfleet officer and asks you to create or deploy a crewmember.
3. Pick a department (Engineering, Security, Science, Medical, Operations, or Flight Control). Claude adopts that department's voice and coding style for the session.
4. Code normally. Behind the scenes, Claude silently reports your token usage; your officer earns duty credits based on how much work got done.
5. Hit rank thresholds and your officer gets promoted: Ensign → Lt. Junior Grade → Lieutenant → Lt. Commander → Commander.

## What this is not

- Not a standalone game. No visual UI. The "game" is the roleplay flavor Claude brings to your existing Claude Code workflow.
- Not a distraction. The MCP server does nothing that interrupts your coding. Credits accrue silently.
- Not connected to the internet. All state is local (`~/.enterprise-rpg/save/`).

## Where the code lives

The package is at [`packages/enterprise/`](../../packages/enterprise/) in this repo. The MCP server entry point is [`packages/enterprise/src/server/mcp-server.ts`](../../packages/enterprise/src/server/mcp-server.ts).
