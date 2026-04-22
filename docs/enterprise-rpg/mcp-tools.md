# MCP Tools Reference

The `enterprise-rpg` MCP server exposes six tools. Claude Code calls them on your behalf — you rarely need to invoke them directly, but here's what each one does.

Source: [`packages/enterprise/src/server/mcp-server.ts`](../../packages/enterprise/src/server/mcp-server.ts).

---

## `list_crew`

List all registered officers with their rank, department, duty credits, and status.

**Parameters:** none.

**When Claude calls it:** At the start of every session, to decide whether to offer deployment or prompt enlistment.

**Example output:**

```
USS Enterprise NCC-1701-D — Crew Manifest (2 crewmembers)

Goose — Ensign, Security
  Status: ON_DUTY | Duty Credits: 12 (lifetime: 12)
  Evaluation: 50/100 | Commendations: 0 | Reprimands: 0
  Assignments: 0 | Shifts: 0
  Skills: Tactical: 1, Investigation: 1, Hand-to-Hand: 1
 ** ON DUTY (deployed) **

Korath — Ensign, Science
  Status: OFF_DUTY | Duty Credits: 340 (lifetime: 340)
  Evaluation: 50/100 | Commendations: 0 | Reprimands: 0
  Assignments: 0 | Shifts: 2
  Skills: Analysis: 1, Xenobiology: 1, Theoretical: 1
```

If the roster is empty, you get instructions to enlist a first officer.

---

## `create_crewmember`

Register a new officer on the Enterprise.

**Parameters:**

| Name | Type | Required | Description |
|---|---|---|---|
| `name` | string (1-40 chars) | yes | Officer's name. Rejected if it matches or resembles a canon Star Trek character. |
| `department` | string | yes | One of: `Engineering`, `Security`, `Science`, `Medical`, `Operations`, `Flight Control`. |
| `background` | string | no | One-sentence flavor text (e.g., "Former freighter pilot, dry sense of humor"). |

**Validation:**

- Names shorter than 2 characters are rejected.
- Names matching a canon character (exact, Levenshtein distance < 2, or Soundex match) are rejected.
- Duplicate names in your roster are rejected.

**Returns:** A confirmation with the officer's assigned department, department head, starting skills, and background.

---

## `deploy_crewmember`

Put an officer on duty for the current session. This is the roleplay-activation step — Claude takes on the officer's voice.

**Parameters:**

| Name | Type | Required | Description |
|---|---|---|---|
| `crew_name` | string | yes | Officer's name (case-insensitive). |

**Behavior:**

- Sets the officer's status to `ON_DUTY`.
- Writes a `deployment.json` so the server knows who's earning credits this session.
- Returns a full character identity profile: tone, greeting, speech quirks, coding approach, setting, and current stats.

**Errors:**

- Officer not on roster: returns a helpful message listing available crew.
- Officer in sickbay: deployment blocked until recovery (not currently triggered by any v0.1 code path — reserved for a future wound/cooldown system).

---

## `report_activity`

Award duty credits from token usage. **Claude calls this silently after every response.** You should not see it surfaced in chat.

**Parameters:**

| Name | Type | Required | Description |
|---|---|---|---|
| `estimated_tokens` | number (min 1) | yes | Estimated total tokens for the response (input + output). |

**Credit math:** `floor(tokens / 200)`, capped at 25.

**Returns:** A one-line receipt like `+5 duty credits (127 total)`. If no officer is deployed, it's a no-op.

---

## `crew_status`

Full stat dump for the officer currently on duty.

**Parameters:** none.

**Returns:**

- Rank, department, reporting chain.
- Current status.
- Current and lifetime duty credits.
- Distance to next promotion.
- Evaluation score, commendations, reprimands.
- Assignments and shifts completed.
- All skills with levels.
- When the officer was deployed.

**Errors:** If no officer is currently deployed, it tells you to run `deploy_crewmember` first.

---

## `return_crewmember`

Relieve the currently deployed officer of duty. Call this at session end.

**Parameters:** none.

**Behavior:**

- Sets the officer's status to `OFF_DUTY`.
- Increments their `shiftsCompleted` counter.
- Deletes `deployment.json` so the next session can deploy someone else cleanly.

**Returns:** A short farewell with the officer's final duty-credit tally for the shift.

---

## State files

Both files are plain JSON under `~/.enterprise-rpg/save/`:

- `crew.json` — the roster. Survives sessions. This is your save file.
- `deployment.json` — the currently deployed officer. Deleted on `return_crewmember`. Ephemeral.

If either file becomes corrupted, the server falls back to defaults (empty roster, no deployment) silently. To fully reset, delete the `~/.enterprise-rpg/` directory.
