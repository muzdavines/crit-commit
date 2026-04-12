# Larn Auto-Sim Port — Build Plan

TypeScript port of Caverns of Larn as an auto-sim roguelike dungeon crawler.
The agent AI controls the player character. No player input during runs.
ASCII rendering in browser. Standalone package first.

## Package Location
`packages/larn/` — new package in the monorepo

## Directory Structure
```
packages/larn/
├── src/
│   ├── data/
│   │   ├── monsters.ts       # All 57 monsters + demon lords + demon prince
│   │   ├── items.ts          # Weapons, armor, rings, potions, scrolls, artifacts
│   │   ├── spells.ts         # All 38 spells with effects
│   │   └── objects.ts        # Dungeon objects (altars, fountains, traps, etc.)
│   ├── engine/
│   │   ├── types.ts          # Core game types (Cell, Level, GameState, Monster, Item, etc.)
│   │   ├── rng.ts            # Seeded RNG (deterministic)
│   │   ├── dungeon.ts        # Level generation (eat() algorithm, rooms, treasure rooms, object placement)
│   │   ├── combat.ts         # Hit/damage formulas (hitmonster, hitplayer, spattack)
│   │   ├── monster-ai.ts     # Monster movement (BFS smart + dumb random, stealth)
│   │   ├── agent-ai.ts       # Auto-sim player AI (threat eval, spell selection, loot priority, navigation)
│   │   ├── spells-engine.ts  # Spell resolution (damage, buffs, effects)
│   │   ├── items-engine.ts   # Item pickup, equip, use (potions/scrolls), inventory management
│   │   ├── objects-engine.ts # Interactive objects (altars, fountains, thrones, chests, traps)
│   │   ├── status.ts         # Status effect tracking and countdown
│   │   ├── progression.ts    # XP, leveling, stat gains
│   │   └── game.ts           # Main game loop: turn processing, floor transitions, win/death
│   ├── renderer/
│   │   ├── ascii.ts          # ASCII map rendering (67x17 grid → character array)
│   │   ├── hud.ts            # Stats display (HP, level, floor, inventory summary)
│   │   └── log.ts            # Combat/event log
│   ├── runner/
│   │   ├── sim.ts            # Run a complete dungeon sim, return turn-by-turn log
│   │   └── playback.ts       # Replay a sim log at configurable speed
│   ├── web/
│   │   ├── index.html        # Browser shell
│   │   ├── terminal.ts       # Terminal-style rendering (monospace div, keyboard for speed control)
│   │   └── main.ts           # Entry point: start sim, render playback
│   └── index.ts              # Package exports
├── test/
│   ├── rng.test.ts
│   ├── dungeon.test.ts
│   ├── combat.test.ts
│   ├── monster-ai.test.ts
│   ├── agent-ai.test.ts
│   ├── spells.test.ts
│   ├── items.test.ts
│   ├── status.test.ts
│   ├── progression.test.ts
│   └── game.test.ts
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Build Tasks

### Phase 1: Foundation (Tasks 1-8)

**Task 1: Package scaffold**
- Create package.json, tsconfig.json, vite.config.ts
- Wire into monorepo (npm workspace)
- Verify `npm run build` works with empty index.ts

**Task 2: Seeded RNG**
- Port rng system — deterministic rnd(max) function
- Same seed = same sequence guaranteed
- Tests: determinism, distribution, edge cases

**Task 3: Core types**
- Define all TypeScript types/interfaces:
  - Cell (object, monster, known flags)
  - Level (67x17 grid of cells)
  - Monster instance (type + current HP + position + status)
  - Item instance (type + enchantment + position)
  - PlayerState (stats, inventory, equipment, position, level, status effects)
  - GameState (all levels, player, turn counter, monster list, sphere list)
  - TurnLog entry (what happened this turn for replay)

**Task 4: Monster data**
- Port all 57 monsters + 7 demon lords + demon prince
- Each monster: name, level, ac, damage, attack type, intelligence, gold, hp, xp
- Special attack type enum
- Stealth flag for rothe/poltergeist/vampire
- Half-speed flag for troglodyte/hobgoblin/metamorph/xvart/invisible stalker/ice lizard

**Task 5: Item data**
- Port all items:
  - 8 armor types with AC values
  - 10+ weapon types with WCLASS values  
  - 8 ring types with effects
  - 23 potion types with effects
  - 24 scroll types with effects
  - Special artifacts (orb, scarab, cube, lance of death, etc.)
  - Gems (4 types with value ranges)

**Task 6: Spell data**
- Port all 38 spells:
  - Name, 3-letter code, level tier (1-6)
  - Effect type (damage/buff/utility/summon)
  - Damage formula or buff parameters
  - Mana cost, duration

**Task 7: Dungeon object data**
- Port all dungeon objects:
  - Stairs up/down, elevator up/down
  - Altar, throne, fountain, statue, mirror
  - Chest, book, cookie
  - Traps (arrow, dart, teleporter, trapdoor, pit)
  - Closed/open doors
  - Annihilation sphere

**Task 8: Dungeon generation**
- Port eat() recursive maze carving algorithm
- Port room generation (3-7 rooms per level, variable size)
- Port horizontal corridor
- Port treasure room generation
- Port object placement (makeobject): stairs, traps, potions, scrolls, gems, gold, weapons, armor
- Port monster initial placement (fillmonst): scale with level depth
- Generate all 11 dungeon + 3 volcano levels
- Tests: level generation determinism, connectivity (all stairs reachable), monster count scaling

### Phase 2: Mechanics (Tasks 9-16)

**Task 9: Combat engine**
- Port hitmonster(): player attacks monster
  - Hit chance formula: rnd(20) < (AC + level + dex + wclass/4 - 12)
  - Damage formula: rnd(fullhit) + 1
  - Weapon degradation from rust monster/disenchantress
  - Dragon slaying multiplier
- Port hitplayer(): monster attacks player
  - Hit check, damage calculation, AC reduction
  - Invisibility miss chance (60%)
  - Charm miss chance
- Port spattack(): 16 special attack types
  - Rust, drain level, steal gold, steal item, charm, freeze, etc.
- Tests: hit rates match expected distributions, damage ranges correct, special attacks trigger

**Task 10: Monster movement AI**
- Port smart movement (BFS proximity ripple)
  - Build distance field from player position
  - Monsters move to adjacent cell with lower distance
- Port dumb movement (random walk)
- Intelligence threshold for smart vs dumb
- Stealth system (sleeping monsters)
- Half-speed monsters (move every other turn)
- Scared movement (flee from player)
- Hold monster (frozen)
- Tests: smart monsters pathfind correctly, dumb monsters don't get stuck

**Task 11: Spell engine**
- Port all spell effects:
  - Direct damage spells (magic missile, sonic spear, fireball, etc.)
  - Buff spells (protection, dexterity, strength, haste, invisibility, etc.)
  - Utility spells (enlightenment, teleport, vaporize rock, walk through walls)
  - Ultimate spells (sphere of annihilation, genocide, summon demon, finger of death)
- Spell failure chance (INT check)
- Mana cost and regeneration
- Tests: damage ranges, buff durations, failure rates

**Task 12: Item engine**
- Potion effects (23 types): healing, stat boosts, status effects
- Scroll effects (24 types): enchant, teleport, mapping, protection
- Equip/unequip logic with stat recalculation
- Enchantment system (+1 to +N on weapons/armor)
- Ring effects (stat bonuses while worn)
- Special artifact effects
- Tests: stat recalc on equip/unequip, potion effects apply correctly

**Task 13: Object interaction engine**
- Altar: pray for effects (random blessing/curse)
- Fountain: drink for effects (random heal/poison/stat change)
- Throne: sit or pry (stat/gold effects)
- Chest: open for items (may be trapped)
- Trap handling: damage, teleport, fall to lower level
- Door interaction: open closed doors
- Book: learn spell
- Tests: object effects resolve correctly

**Task 14: Status effect system**
- Track all countdown-based effects
- Tick down each turn
- Apply effects (regen HP, drain stats, blind, confuse, etc.)
- Stack/refresh rules
- Tests: countdowns decrement, effects expire, stacking works

**Task 15: Progression system**
- XP from monster kills
- Level-up thresholds (port skill[] array)
- Stat gains per level (HP, spells, attributes)
- Tests: XP awards correct, level thresholds match Larn

**Task 16: Sphere of annihilation**
- Port sphere movement (directional, lifetime countdown)
- Sphere collision: player death, monster kill, sphere-sphere detonation (5x5 clear)
- Sphere direction changes (random based on INT)
- Tests: sphere movement, collisions, detonation area

### Phase 3: Auto-Sim AI (Tasks 17-20)

**Task 17: Threat evaluation**
- evaluateMonsterThreat(monster, distance) → danger score
- Factor: monster level vs player level, special attacks, HP, distance
- Aggregate nearby threats into urgency level

**Task 18: Navigation AI**
- Pathfinding toward stairs (descend when floor cleared or when strong enough)
- Exploration of unknown areas
- Flee toward stairs when HP critical
- Avoid known traps and hazards
- Use BFS (same as monster AI) but player-centric

**Task 19: Combat AI**
- Spell selection: prioritize based on situation
  - Low HP → heal, then run
  - Multiple enemies → area spells (fireball, cloud kill)
  - Single strong enemy → direct damage
  - Buff when entering new floor
- Potion/scroll usage at appropriate moments
- Melee when no better option

**Task 20: Loot AI**
- evaluateItem(item) → utility score
- Auto-equip if better than current gear
- Pick up consumables when inventory has space
- Prioritize: gear upgrades > healing potions > scrolls > gems > gold
- Drop lowest-value item when inventory full

### Phase 4: Game Loop & Rendering (Tasks 21-26)

**Task 21: Main game loop**
- Turn-based processing:
  1. Agent AI decides action (move, attack, cast, use item, interact)
  2. Execute player action
  3. Process monster movement + attacks
  4. Tick status effects and regen
  5. Check death (HP ≤ 0 → callback)
  6. Log turn state for replay
- Floor transitions (stairs up/down)
- New level generation on first visit
- Game end conditions: death (callback) or dungeon clear

**Task 22: Turn log system**
- Each turn produces a TurnLog entry:
  - Player position, HP, mana
  - Full map state (what's visible)
  - Actions taken (move, attack, cast, pickup)
  - Combat results (hits, misses, damage, kills)
  - Events (level up, trap triggered, status gained/lost)
- Complete run = array of TurnLog entries
- This is the data source for rendering

**Task 23: ASCII renderer**
- Render 67x17 dungeon grid as ASCII characters
- Character map: # wall, . floor, < stairs up, > stairs down, @ player
- Monster characters: first letter of name (B bat, G gnome, etc.)
- Item characters: ] armor, ) weapon, = ring, ! potion, ? scroll, * gem, $ gold
- Object characters: _ altar, { fountain, \\ throne, ^ trap
- Fog of war: only show what agent has seen

**Task 24: HUD display**
- Stats bar: HP, Mana, Level, Floor, XP
- Equipment summary: weapon, armor, shield
- Active status effects with remaining turns
- Mini inventory count

**Task 25: Combat/event log display**
- Scrolling text log below map
- "You hit the Troll for 12 damage"
- "The Rust Monster rusts your sword!"
- "You found a Longsword +2!"
- Color coding: damage red, healing green, loot yellow, level up cyan

**Task 26: Browser shell**
- index.html with monospace terminal div
- Start button → runs sim → plays back turn by turn
- Speed controls: 1x (500ms/turn), 2x (250ms), 4x (125ms), 10x (50ms)
- Pause/resume
- Auto-scroll map and log
- Vite dev server for local development

### Phase 5: Integration & Polish (Tasks 27-30)

**Task 27: Run complete sim end-to-end**
- Wire everything: generate dungeon → agent AI plays → combat resolves → collect loot → die → return results
- Run 100 sims programmatically, verify no crashes
- Collect stats: average floors reached, common death causes, loot collected

**Task 28: Balance pass**
- Review agent AI decisions (is it making smart choices?)
- Tune threat evaluation weights
- Tune spell selection priorities
- Verify difficulty curve feels right (easy early, hard late)
- Adjust if agent consistently dies too early or too late

**Task 29: Visual polish**
- Color coding for different monster types
- Damage flash effect
- Death/callback animation (screen flash)
- Floor transition effect
- Loot pickup highlight

**Task 30: Final verification**
- All tests pass
- Lint clean
- Build succeeds
- Sim runs 1000 times without crash
- Browser rendering works at all speed settings
- Package exports clean API for future Crit Commit integration
