# Async Dungeon Simulation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the synchronous `runGame()` loop into an async function that yields to the browser periodically, preventing Chrome's "page unresponsive" dialog and showing a progress indicator during simulation.

**Architecture:** The existing `runGame()` in `game.ts` runs up to 15,000 turns in a tight `while` loop, blocking Chrome's main thread for 5-30+ seconds (especially in party mode with 3 agents). The fix converts this to an `async` function that yields every 200 turns via `setTimeout(0)` and calls a progress callback on each floor change. The caller in `main.ts` awaits the result and shows a progress overlay during simulation. `PlaybackController` and the rest of the pipeline are unchanged.

**Tech Stack:** TypeScript, async/await, setTimeout for yielding, existing DOM for progress UI

---

### Task 1: Convert `runGame` to async with periodic yielding

**Files:**
- Modify: `packages/larn/src/engine/game.ts:77-428` (runGame function)

The core change: make `runGame` async and insert `await` yield points inside the game loop so Chrome can process events.

- [ ] **Step 1: Change `runGame` signature to async**

In `packages/larn/src/engine/game.ts`, change line 77 from:

```typescript
export function runGame(seed: number, options?: RunGameOptions): RunResult {
```

to:

```typescript
export async function runGame(seed: number, options?: RunGameOptions): Promise<RunResult> {
```

- [ ] **Step 2: Add progress callback to `RunGameOptions`**

In `packages/larn/src/engine/game.ts`, add a new field to the `RunGameOptions` interface (around line 60-71):

```typescript
/** Options for runGame */
export interface RunGameOptions {
  /** Store full map snapshots and player state each turn (needed for playback, costs memory) */
  storeSnapshots?: boolean;
  /** Village upgrade bonuses to apply at run start */
  upgradeBonuses?: UpgradeBonuses;
  /** Agent's persistent base stats (if provided, overrides default starting stats) — solo mode */
  agentBaseStats?: AgentBaseStats;
  /** Agent's town equipment to carry into the dungeon — solo mode */
  agentEquipment?: AgentEquipment;
  /** Party mode: 2-3 agents entering the same dungeon together */
  party?: PartyMemberDef[];
  /** Called on floor changes during simulation. Receives current floor and total floors. */
  onProgress?: (currentFloor: number, totalFloors: number, turnsElapsed: number) => void;
}
```

- [ ] **Step 3: Add yield logic inside the game loop**

In `packages/larn/src/engine/game.ts`, inside the `while` loop (line 192), add yielding and progress reporting. Insert these two blocks:

**After line 193** (`state.turnCount++;`), add the yield:

```typescript
    // Yield to browser every 200 turns to prevent "page unresponsive"
    if (state.turnCount % 200 === 0) {
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
```

**After line 282** (the `[FLOOR] Party descended` event push) AND after line 788 (the `[FLOOR] Descended` solo event push) AND after line 809 (the `[FLOOR] Ascended` event push), add progress reporting. The cleanest way: track the floor at the start of each turn and report after all actions if it changed.

Actually, simpler: add a single progress check at the end of the turn, right before `log.push(logEntry)` (line 379). Insert before that line:

```typescript
    // Report progress on floor changes
    if (options?.onProgress) {
      const currentFloor = players[0].currentLevel;
      if (logEntry.currentFloor !== lastReportedFloor) {
        lastReportedFloor = currentFloor;
        options.onProgress(currentFloor, TOTALLEVELS, state.turnCount);
      }
    }
```

And declare `lastReportedFloor` before the while loop (after line 190):

```typescript
  let lastReportedFloor = players[0].currentLevel;
```

- [ ] **Step 4: Verify the yield doesn't break determinism**

The `setTimeout(resolve, 0)` only yields execution — no randomness or external state is introduced. The RNG sequence is unchanged. Determinism is preserved because:
- The RNG is seeded and internal to the loop
- No external inputs are read during the loop
- The yield only pauses execution, doesn't alter state

This is verified by the existing determinism test (seed 999 produces same result).

- [ ] **Step 5: Commit**

```bash
git add packages/larn/src/engine/game.ts
git commit -m "feat: convert runGame to async with periodic yield and progress callback"
```

---

### Task 2: Update `main.ts` to await `runGame` and show progress

**Files:**
- Modify: `packages/larn/src/web/main.ts:209-276` (startNewRun function)

- [ ] **Step 1: Make `startNewRun` async and add progress overlay**

Change line 209 from:

```typescript
function startNewRun(): void {
```

to:

```typescript
async function startNewRun(): Promise<void> {
```

- [ ] **Step 2: Add progress overlay before calling `runGame`**

Insert after line 218 (clearing the sidebar), before the party building logic:

```typescript
  // Show simulation progress overlay
  const overlay = document.createElement('div');
  overlay.id = 'sim-progress-overlay';
  overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.85);display:flex;align-items:center;justify-content:center;z-index:9999;font-family:monospace;color:#0f0;font-size:18px;flex-direction:column;gap:12px;';
  overlay.innerHTML = '<div>Entering the Caverns...</div><div id="sim-progress-detail" style="color:#888;font-size:14px;">Generating dungeon...</div>';
  document.body.appendChild(overlay);
```

- [ ] **Step 3: Pass `onProgress` callback and await the result**

Change lines 251-257 from:

```typescript
  const runResult = runGame(currentSeed, {
    storeSnapshots: true,
    upgradeBonuses: activeBonuses,
    agentBaseStats,
    agentEquipment,
    party,
  });
```

to:

```typescript
  const runResult = await runGame(currentSeed, {
    storeSnapshots: true,
    upgradeBonuses: activeBonuses,
    agentBaseStats,
    agentEquipment,
    party,
    onProgress: (floor, totalFloors, turns) => {
      const detail = document.getElementById('sim-progress-detail');
      if (detail) {
        detail.textContent = `Floor ${floor + 1} of ${totalFloors} — ${turns} turns simulated...`;
      }
    },
  });

  // Remove progress overlay
  overlay.remove();
```

- [ ] **Step 4: Commit**

```bash
git add packages/larn/src/web/main.ts
git commit -m "feat: show progress overlay during async dungeon simulation"
```

---

### Task 3: Update tests for async `runGame`

**Files:**
- Modify: `packages/larn/src/__tests__/game.test.ts`
- Modify: Any other files that call `runGame` synchronously

- [ ] **Step 1: Find all callers of `runGame`**

Search for all imports/calls of `runGame` across the codebase to identify what needs updating:

```bash
grep -rn "runGame" packages/larn/src/ --include="*.ts"
```

Key files to check:
- `packages/larn/src/__tests__/game.test.ts` — tests
- `packages/larn/src/runner/sim.ts` — simulation runner (if it exists and calls runGame)
- `packages/larn/src/web/main.ts` — already updated in Task 2

- [ ] **Step 2: Update `game.test.ts` — add `await` to all `runGame` calls**

Every test that calls `runGame` must now `await` it. Update `packages/larn/src/__tests__/game.test.ts`:

Change each test's callback to `async` and add `await`:

```typescript
it('runGame completes without errors', async () => {
  const result = await runGame(12345);
  expect(result).toBeDefined();
  expect(result.seed).toBe(12345);
}, { timeout: 10000 });

it('game returns valid RunResult structure', async () => {
  const result = await runGame(42);

  expect(result.seed).toBe(42);
  expect(typeof result.floorsReached).toBe('number');
  expect(typeof result.turnsElapsed).toBe('number');
  expect(typeof result.monstersKilled).toBe('number');
  expect(Array.isArray(result.lootCollected)).toBe(true);
  expect(typeof result.causeOfDeath).toBe('string');
  expect(Array.isArray(result.log)).toBe(true);
}, { timeout: 10000 });

it('same seed produces same result (deterministic)', async () => {
  const result1 = await runGame(999);
  const result2 = await runGame(999);

  expect(result1.floorsReached).toBe(result2.floorsReached);
  expect(result1.turnsElapsed).toBe(result2.turnsElapsed);
  expect(result1.monstersKilled).toBe(result2.monstersKilled);
}, { timeout: 20000 });

it('game reaches at least 1 turn', async () => {
  const result = await runGame(777);
  expect(result.turnsElapsed).toBeGreaterThan(0);
}, { timeout: 10000 });
```

Apply the same pattern to ALL test cases in the file that call `runGame()`.

- [ ] **Step 3: Update `sim.ts` if it calls `runGame`**

Check `packages/larn/src/runner/sim.ts`. If `runSim` or `runMultipleSims` call `runGame`, they need to become async and await it. Apply the same pattern: add `async`, add `await` before `runGame()`.

- [ ] **Step 4: Run tests to verify everything passes**

```bash
cd packages/larn && npx vitest run --reporter=verbose
```

Expected: All existing tests pass with the same results. The async change should not affect determinism or correctness.

- [ ] **Step 5: Commit**

```bash
git add packages/larn/src/__tests__/game.test.ts packages/larn/src/runner/sim.ts
git commit -m "fix: update tests and sim runner for async runGame"
```

---

### Task 4: Build and verify end-to-end

**Files:**
- No new files — verification only

- [ ] **Step 1: Type-check the whole project**

```bash
npx tsc --noEmit --project packages/larn/tsconfig.json
```

Expected: No errors.

- [ ] **Step 2: Run the full test suite**

```bash
cd packages/larn && npx vitest run
```

Expected: All tests pass.

- [ ] **Step 3: Build for browser**

```bash
cd packages/larn && npm run build
```

Expected: Clean build, no errors.

- [ ] **Step 4: Test in browser**

1. Start the dev server and open the dungeon run page
2. Start a solo run — verify progress overlay appears, updates with floor numbers, disappears when playback starts
3. Start a party run (2-3 agents) — verify same behavior, no "page unresponsive" dialog
4. Verify playback still works correctly after simulation completes
5. Verify the browser remains responsive during simulation (can move mouse, click, etc.)

- [ ] **Step 5: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: any remaining issues from e2e testing"
```

---

## Verification Summary

1. **No browser freeze:** Chrome should never show "page unresponsive" during dungeon simulation
2. **Progress indicator:** Overlay shows floor progress during simulation, disappears when done
3. **Determinism preserved:** Same seed produces same result (existing test covers this)
4. **Playback unchanged:** PlaybackController behavior is identical — it still receives a complete RunResult
5. **Tests pass:** All existing tests updated for async and passing
