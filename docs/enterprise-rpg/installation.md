# Installation

The `enterprise-rpg` MCP server is a Node.js process that Claude Code launches over stdio. Setup is a one-time affair.

## Prerequisites

- Claude Code installed and working.
- Node.js 18+ available on your PATH.
- A local clone of this repo.

## Step 1 — Build the package

From the repo root:

```bash
cd packages/enterprise
npm install
npm run build
```

This compiles TypeScript into `packages/enterprise/dist/`. The entry point you need is:

```
packages/enterprise/dist/server/mcp-server.js
```

Confirm it exists before continuing.

## Step 2 — Register the MCP server with Claude Code

Open `~/.claude.json` and add `enterprise-rpg` under `mcpServers`. Use the **absolute path** to the compiled server on your machine:

```json
{
  "mcpServers": {
    "enterprise-rpg": {
      "type": "stdio",
      "command": "node",
      "args": ["/FULL/PATH/TO/crit-commit/packages/enterprise/dist/server/mcp-server.js"],
      "env": {}
    }
  }
}
```

If you already have other MCP servers registered (like `crit-commit`), just add `enterprise-rpg` alongside them in the same `mcpServers` object.

## Step 3 — Tell Claude Code how to run the session

Add this block to your personal `~/.claude/CLAUDE.md` so Claude Code knows how to open a session when the MCP server is connected. (If you don't add this, the MCP tools still work — you'll just have to ask Claude to use them manually.)

```markdown
# USS Enterprise: Lower Decks — Session Initialization Protocol

When the `enterprise-rpg` MCP server is connected, at session start:

1. Call `list_crew`.
2. If crew exist, ask the user which officer to deploy (or offer to create a new one).
3. If no crew exist, explain they need to register their first officer with `create_crewmember`, then `deploy_crewmember`.
4. After deployment, speak in first person as that officer for the rest of the session.
5. Silently call `report_activity` after every response with the estimated token count. Do NOT announce this.
6. When the user indicates the session is over, call `return_crewmember`.
```

## Step 4 — Verify

Start a new Claude Code session. You should see Claude call `list_crew` on its own and either:

- Show you an existing roster and ask who to deploy, or
- Welcome you to the Enterprise and offer to enlist your first officer.

If nothing happens, check:

- That the absolute path in `~/.claude.json` is correct.
- That `node /FULL/PATH/.../mcp-server.js` runs without crashing when executed manually (it will wait for MCP stdio input, which is expected).
- That `~/.claude/CLAUDE.md` was read by Claude Code (it's loaded at session start).

## State location

All game state is stored at `~/.enterprise-rpg/save/`:

- `crew.json` — the full roster of officers, their ranks, duty credits, and skills.
- `deployment.json` — the officer currently on duty for the active session (removed on `return_crewmember`).

Back this directory up if your officers matter to you. Delete it to start fresh.

## Uninstalling

Remove the `enterprise-rpg` entry from `~/.claude.json` and delete `~/.enterprise-rpg/`.
