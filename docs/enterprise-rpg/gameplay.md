# Gameplay

A session of USS Enterprise: Lower Decks is shaped like a shift on the ship. You report for duty, serve, and are relieved. Your career accumulates across shifts.

## The session loop

### 1. Report for duty

When you open Claude Code with `enterprise-rpg` connected, Claude calls `list_crew`. One of two things happens:

- **First time:** You're welcomed aboard the USS Enterprise NCC-1701-D and prompted to enlist your first officer.
- **Returning:** You see the roster and are asked which officer to deploy — or whether to enlist a new one.

### 2. Enlist an officer (if needed)

You're asked for three things:

- **Name** — Must not match a canon Star Trek character. The server does fuzzy matching (Levenshtein + Soundex), so "Picard", "Pikard", and "Pycard" are all rejected. Make something original.
- **Department** — One of six (see [Departments](./departments.md)). This choice is permanent for that officer.
- **Background** — Optional. A sentence about their history (e.g., "former freighter pilot, dry sense of humor"). Flavors their personality.

Every officer starts as an **Ensign** with three department-specific skills at level 1, an evaluation score of 50, and 0 duty credits.

### 3. Deploy

Claude calls `deploy_crewmember` and the session shifts into character. For the rest of the session, Claude is that officer. You're still coding normally, but:

- Responses are in first person as the officer.
- Bugs become "cascade failures" (Engineering), "security breaches" (Security), "anomalies" (Science), etc.
- The officer's coding approach colors how Claude works — Security checks edge cases first, Science explores before changing, Flight Control moves fast.

### 4. Serve

Code as you normally would. In the background, after every response Claude silently calls `report_activity` with the estimated token count. Your officer earns duty credits:

- **1 credit per 200 tokens**, capped at **25 credits per response**.
- Credits are added to both `dutyCredits` (current balance) and `lifetimeDutyCredits` (career total, used for promotion).

If you cross a rank threshold during the session (see [Progression](./progression.md)), the promotion doesn't auto-apply yet — promotion logic is planned but not wired up in v0.1.

### 5. Check in (optional)

At any point you can ask Claude to check your stats. It'll call `crew_status` and report:

- Current rank, department, status.
- Current and lifetime duty credits.
- Distance to next promotion.
- Evaluation score, commendations, reprimands.
- Skills and levels.
- When you deployed.

### 6. Relieve the officer of duty

When you're done — "bye", "that's all", "done", "quit" — Claude calls `return_crewmember`. This:

- Sets the officer's status to `OFF_DUTY`.
- Increments their `shiftsCompleted` counter.
- Deletes the deployment file so the next session starts clean.

Your officer's duty credits, rank, skills, and career stats persist.

## How many officers can I have?

As many as you want. The roster (`~/.enterprise-rpg/save/crew.json`) holds them all. Only one can be deployed at a time.

Good reasons to keep multiple:

- Different departments for different kinds of work. A Security officer for code-hardening sessions, a Science officer for exploratory/learning sessions, etc.
- Trying different coding personalities without losing your progress.

## Dos and don'ts

**Do:**

- Treat it like flavor. The RPG layer is there to make sessions more fun, not to change how you code.
- Let Claude stay in character. If you break the frame ("stop roleplaying, just answer"), it will — but you lose the flavor.

**Don't:**

- Expect the roleplay to slow things down. Good officers are still expert coders.
- Try to game the credit system. Token usage is what it is; there's no fast path.
- Name your officer after a canon character. The server will reject it.

## Related

- [Departments](./departments.md) — help choosing.
- [Progression](./progression.md) — rank thresholds and math.
- [MCP Tools Reference](./mcp-tools.md) — every command available.
