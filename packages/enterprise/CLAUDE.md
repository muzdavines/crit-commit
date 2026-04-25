# Enterprise package — Claude Code instructions

## TODO.md autopilot

When the user tells you to work the TODO list (phrases like "knock out the
TODO list", "work the TODO", "do the TODOs", "start on TODO.md", or any
clear variant), enter **autopilot mode** on `./TODO.md`:

1. Read `TODO.md` and pick the topmost unfinished item.
2. Investigate, implement, and verify the fix end-to-end. Run typecheck /
   tests / the dev server as appropriate to confirm it actually works —
   don't claim done without evidence.
3. Delete that item from `TODO.md` (per the file's own instructions).
4. Commit the change if the repo convention here is to commit per task;
   otherwise leave staged work for a batched commit at the end.
5. **Immediately move to the next unfinished item.** Do not stop to ask
   "want me to continue?" or summarize and wait. Keep going.
6. Only stop when one of these is true:
   - `TODO.md` has no unfinished items left (report what got done).
   - An item is genuinely ambiguous or requires a product decision the
     user must make (ask one focused question, then resume on the next
     item if possible).
   - An item requires a destructive or irreversible action (force push,
     dropping data, deleting branches, etc.) — confirm first.
   - You hit a blocker you can't resolve (failing test you don't
     understand, missing credentials). Report and wait.

The user will interrupt with escape if they want autopilot to stop. Until
then, the default is **keep going**.

Between items, a one-line "✓ done: <item>. Next: <next item>." is enough
— no long summaries, no permission requests.
