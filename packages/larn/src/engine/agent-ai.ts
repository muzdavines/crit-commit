/**
 * Auto-sim AI agent for Caverns of Larn
 * Makes all decisions for the player character with no human input.
 * Priority: Survival > Combat > Loot > Equipment > Navigation
 */

import { RNG } from './rng.js';
import { GameState, PlayerState, Level, MonsterInstance, Position, MAXX, MAXY, SpellId, EquipSlot, ObjectType } from './types.js';
import { buildProximityMap } from './monster-ai.js';
import { isPotionHealing, isPotionBeneficial, isScrollBeneficial } from './items-engine.js';

/**
 * Check if a cell is occupied by an ally (another living party member).
 * Used to avoid pathfinding through or stepping on teammates.
 */
function isAllyAt(state: GameState, x: number, y: number): boolean {
  if (state.players.length <= 1) return false;
  const me = state.player;
  return state.players.some(p =>
    p !== me && p.hp > 0 && p.x === x && p.y === y && p.currentLevel === me.currentLevel && !p.waitingAtStairs
  );
}

/**
 * Action taken by the AI agent
 */
export type AgentAction =
  | { type: 'move'; dx: number; dy: number }
  | { type: 'attack'; target: MonsterInstance }
  | { type: 'cast'; spellId: number; targetX?: number; targetY?: number }
  | { type: 'quaff'; inventorySlot: number }
  | { type: 'read'; inventorySlot: number }
  | { type: 'pickup' }
  | { type: 'drop'; inventorySlot: number }
  | { type: 'swap'; inventorySlot: number }  // atomic: swap ground item with inventory slot
  | { type: 'equip'; inventorySlot: number }
  | { type: 'descend' }
  | { type: 'ascend' }
  | { type: 'interact' }
  | { type: 'wait' };

/**
 * Decide the agent's next action based on game state
 *
 * Decision tree:
 * 1. Survival: heal if low HP
 * 2. Combat: attack adjacent monsters or cast damage spells
 * 3. Loot: pick up items
 * 4. Equipment: equip better items
 * 5. Objects: interact with altars, fountains, etc.
 * 6. Navigation: explore or descend
 */
export function agentDecideAction(state: GameState): AgentAction {
  const level = state.levels[state.player.currentLevel];
  if (!level) return { type: 'wait' };

  // Build ally position set for pathfinding (avoid stepping on teammates)
  const allyPositions = new Set<string>();
  if (state.players.length > 1) {
    for (const p of state.players) {
      if (p !== state.player && p.hp > 0 && p.currentLevel === state.player.currentLevel && !p.waitingAtStairs) {
        allyPositions.add(`${p.x},${p.y}`);
      }
    }
  }

  // If waiting at stairs already, just wait
  if (state.player.waitingAtStairs) {
    return { type: 'wait' };
  }

  // Get adjacent and nearby monsters
  const adjMonsters = getAdjacentMonsters(state);
  const nearbyMonsters = getNearbyMonsters(state, 3);

  // TIER 1: SURVIVAL
  const healAction = getBestHealAction(state);
  if (healAction) return healAction;

  // TIER 2: COMBAT - attack adjacent or cast damage spell
  if (adjMonsters.length > 0) {
    const target = adjMonsters[0];
    return { type: 'attack', target };
  }

  if (nearbyMonsters.length > 0) {
    const damageSpell = getBestDamageSpell(state);
    if (damageSpell !== null) {
      const target = nearbyMonsters[0];
      return { type: 'cast', spellId: damageSpell, targetX: target.x, targetY: target.y };
    }
  }

  // TIER 3: LOOT - pick up items
  const currentCell = level.cells[state.player.x][state.player.y];
  if (currentCell.item) {
    const itemType = currentCell.item.type;
    const isAutoCollect = itemType === ObjectType.OGOLDPILE || itemType === ObjectType.OMAXGOLD ||
      itemType === ObjectType.OKGOLD || itemType === ObjectType.ODGOLD ||
      itemType === ObjectType.ODIAMOND || itemType === ObjectType.ORUBY ||
      itemType === ObjectType.OEMERALD || itemType === ObjectType.OSAPPHIRE;
    const hasSpace = state.player.inventory.some(slot => !slot);
    const groundUtility = evaluateItemUtility(currentCell.item, state.player);

    if (isAutoCollect || hasSpace) {
      if (groundUtility > 0) {
        return { type: 'pickup' };
      }
    } else if (groundUtility > 0) {
      // Inventory full — swap our least valuable item for the ground item (atomic)
      const worstSlot = findLeastValuableSlot(state.player);
      if (worstSlot !== null) {
        const worstItem = state.player.inventory[worstSlot];
        const worstUtility = worstItem ? evaluateItemUtility(worstItem, state.player) : 0;
        if (groundUtility > worstUtility) {
          return { type: 'swap', inventorySlot: worstSlot };
        }
      }
    }
  }

  // TIER 3.5: INVENTORY MANAGEMENT - free space when inventory is getting full
  const usedSlots = state.player.inventory.filter((s: any) => !!s).length;
  const totalSlots = state.player.inventory.length;
  if (usedSlots >= totalSlots - 2) {
    // Aggressively use consumables to free space
    const consumeAction = getConsumableToUse(state);
    if (consumeAction) return consumeAction;

    // Equip any equippable items to free the slot
    for (let i = 0; i < state.player.inventory.length; i++) {
      const item = state.player.inventory[i];
      if (item && shouldEquipItem(item, state.player)) {
        return { type: 'equip', inventorySlot: i };
      }
    }

    // If completely full, drop the least valuable non-quest item
    if (usedSlots >= totalSlots) {
      const dropSlot = findDroppableSlot(state.player);
      if (dropSlot !== null) {
        return { type: 'drop', inventorySlot: dropSlot };
      }
    }
  }

  // TIER 4: EQUIPMENT - equip better item if in inventory
  for (let i = 0; i < state.player.inventory.length; i++) {
    const item = state.player.inventory[i];
    if (item && shouldEquipItem(item, state.player)) {
      return { type: 'equip', inventorySlot: i };
    }
  }

  // TIER 4.5: USE BUFF POTIONS/SCROLLS - use beneficial items proactively
  const buffAction = getBestBuffAction(state);
  if (buffAction) return buffAction;

  // TIER 4.6: BUFF SPELLS - cast protective/enhancement spells proactively
  const buffSpell = getBestBuffSpell(state);
  if (buffSpell) return buffSpell;

  // TIER 5: OBJECT INTERACTION
  if (currentCell.object !== ObjectType.OFLOOR && currentCell.object !== ObjectType.OWALL) {
    if (canInteractWith(currentCell.object, state.player.x, state.player.y, state.player.currentLevel)) {
      markInteracted(state.player.x, state.player.y, state.player.currentLevel);
      return { type: 'interact' };
    }
  }

  // TIER 6: NAVIGATION
  // Seek shrines first — they grant permanent run buffs
  const shrineTarget = findNearestInteractable(level, state.player.x, state.player.y, state.player.currentLevel);
  if (shrineTarget) {
    const path = findPathTo(level, state.player.x, state.player.y, shrineTarget.x, shrineTarget.y, allyPositions);
    if (path.length > 1) {
      const next = path[1];
      if (!isAllyAt(state, next.x, next.y)) {
        return { type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y };
      }
    }
  }

  // Always seek loot — swap logic in Tier 3 handles full inventory
  const lootTarget = findNearestLoot(level, state.player.x, state.player.y);
  if (lootTarget) {
    const path = findPathTo(level, state.player.x, state.player.y, lootTarget.x, lootTarget.y, allyPositions);
    if (path.length > 1) {
      const next = path[1];
      if (!isAllyAt(state, next.x, next.y)) {
        return { type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y };
      }
    }
  }

  // Try to reach stairs and descend
  const stairsDown = findStairsDown(level);
  if (stairsDown) {
    // If standing on the stairs, descend
    if (state.player.x === stairsDown.x && state.player.y === stairsDown.y) {
      if (shouldDescend(state)) {
        return { type: 'descend' };
      }
      // On stairs but not ready to descend — move off so we don't oscillate
    } else if (shouldDescend(state)) {
      // Walk toward stairs
      const path = findPathTo(level, state.player.x, state.player.y, stairsDown.x, stairsDown.y, allyPositions);
      if (path.length > 1) {
        const next = path[1];
        if (!isAllyAt(state, next.x, next.y)) {
          return { type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y };
        }
      }
    }
  }

  // Explore: BFS from player to find nearest reachable frontier cell
  // (a walkable cell adjacent to at least one unknown cell)
  const frontierTarget = findNearestFrontier(level, state.player.x, state.player.y);
  if (frontierTarget) {
    const path = findPathTo(level, state.player.x, state.player.y, frontierTarget.x, frontierTarget.y, allyPositions);
    if (path.length > 1) {
      const next = path[1];
      if (!isAllyAt(state, next.x, next.y)) {
        return { type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y };
      }
    }
  }

  // If no frontier exists but stairs do, descend or head for stairs
  if (stairsDown) {
    if (state.player.x === stairsDown.x && state.player.y === stairsDown.y) {
      return { type: 'descend' }; // Nothing left to explore, go down
    }
    const path = findPathTo(level, state.player.x, state.player.y, stairsDown.x, stairsDown.y, allyPositions);
    if (path.length > 1) {
      const next = path[1];
      if (!isAllyAt(state, next.x, next.y)) {
        return { type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y };
      }
    }
  }

  // Last resort before random walk: try reaching stairs ignoring ally positions
  // (agents blocking corridors shouldn't prevent progress entirely)
  if (stairsDown && allyPositions.size > 0) {
    if (state.player.x === stairsDown.x && state.player.y === stairsDown.y) {
      return { type: 'descend' };
    }
    const path = findPathTo(level, state.player.x, state.player.y, stairsDown.x, stairsDown.y);
    if (path.length > 1) {
      const next = path[1];
      return { type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y };
    }
  }

  // Random walk as last resort (shuffle directions to avoid oscillation)
  const possibleMoves = [
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: -1 },
    { dx: 1, dy: -1 },
    { dx: -1, dy: 1 },
    { dx: 1, dy: 1 },
  ];

  // Fisher-Yates shuffle using game RNG
  for (let i = possibleMoves.length - 1; i > 0; i--) {
    const j = state.rng.rnd0(i + 1);
    [possibleMoves[i], possibleMoves[j]] = [possibleMoves[j], possibleMoves[i]];
  }

  for (const move of possibleMoves) {
    const nx = state.player.x + move.dx;
    const ny = state.player.y + move.dy;
    if (nx >= 0 && nx < MAXX && ny >= 0 && ny < MAXY) {
      const cell = level.cells[nx][ny];
      if (cell.object !== ObjectType.OWALL && !cell.monster && !isAllyAt(state, nx, ny)) {
        return { type: 'move', dx: move.dx, dy: move.dy };
      }
    }
  }

  return { type: 'wait' };
}

/**
 * Get all monsters adjacent to the player (8-direction)
 */
function getAdjacentMonsters(state: GameState): MonsterInstance[] {
  const level = state.levels[state.player.currentLevel];
  if (!level) return [];

  const monsters: MonsterInstance[] = [];

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;

      const nx = state.player.x + dx;
      const ny = state.player.y + dy;

      if (nx < 0 || nx >= MAXX || ny < 0 || ny >= MAXY) continue;

      const monster = level.cells[nx][ny].monster;
      if (monster) {
        monsters.push(monster);
      }
    }
  }

  return monsters;
}

/**
 * Get all monsters within range squares of the player (Chebyshev distance)
 */
function getNearbyMonsters(state: GameState, range: number): MonsterInstance[] {
  const level = state.levels[state.player.currentLevel];
  if (!level) return [];

  const monsters: MonsterInstance[] = [];

  for (let dy = -range; dy <= range; dy++) {
    for (let dx = -range; dx <= range; dx++) {
      const nx = state.player.x + dx;
      const ny = state.player.y + dy;

      if (nx < 0 || nx >= MAXX || ny < 0 || ny >= MAXY) continue;

      const monster = level.cells[nx][ny].monster;
      if (monster) {
        monsters.push(monster);
      }
    }
  }

  return monsters;
}

/**
 * Evaluate how useful an item is to the player
 * Returns a score: positive = useful, 0 or negative = not useful
 */
function evaluateItemUtility(item: { type: ObjectType; enchantment: number }, player: any): number {
  const type = item.type;

  // Gold is always picked up
  if (type === ObjectType.OGOLDPILE || type === ObjectType.OMAXGOLD ||
      type === ObjectType.OKGOLD || type === ObjectType.ODGOLD) {
    return 200;
  }

  // Potions and scrolls always useful
  if (type === ObjectType.OPOTION || type === ObjectType.OSCROLL) {
    return 100;
  }

  // Gems are valuable
  if (type === ObjectType.ODIAMOND || type === ObjectType.ORUBY || type === ObjectType.OEMERALD || type === ObjectType.OSAPPHIRE) {
    return 150;
  }

  // Chests always worth opening
  if (type === ObjectType.OCHEST) {
    return 120;
  }

  // Quest items and artifacts are always worth picking up
  if (type === ObjectType.OLARNEYE || type === ObjectType.OORBOFDRAGON ||
      type === ObjectType.OSPIRITSCARAB || type === ObjectType.OCUBEofUNDEAD ||
      type === ObjectType.ONOTHEFT || type === ObjectType.OBRASSLAMP ||
      type === ObjectType.OHANDofFEAR || type === ObjectType.OSPHTAILSMAN ||
      type === ObjectType.OWWAND || type === ObjectType.OPSTAFF ||
      type === ObjectType.OAMULET || type === ObjectType.OBELT) {
    return 180;
  }

  // Weapons: useful if better than current
  if (isWeapon(type)) {
    if (!player.weapon) return 80;
    if (item.enchantment > player.weapon.enchantment) {
      return 60;
    }
  }

  // Armor: useful if better than current
  if (isArmor(type)) {
    if (!player.armor) return 70;
    if (item.enchantment > player.armor.enchantment) {
      return 50;
    }
  }

  // Rings: always useful if we have slots
  if (isRing(type)) {
    return 40;
  }

  return 0;
}

/**
 * Check if an item should be equipped (is it better than current?)
 */
function shouldEquipItem(item: { type: ObjectType; enchantment: number }, player: any): boolean {
  const type = item.type;

  if (isWeapon(type)) {
    if (!player.weapon) return true;
    if (item.enchantment > player.weapon.enchantment) return true;
  }

  if (isArmor(type)) {
    if (!player.armor) return true;
    if (item.enchantment > player.armor.enchantment) return true;
  }

  if (isRing(type)) {
    return !player.shield; // Simplistic ring check
  }

  return false;
}

/**
 * Get the best healing action available
 * Priority: instant healing potion > regular healing potion > heroism potion > healing spell
 */
function getBestHealAction(state: GameState): AgentAction | null {
  const player = state.player;

  // If HP > 50%, don't heal
  if (player.hp > player.hpMax * 0.5) {
    return null;
  }

  // Look for healing potions in inventory (prioritize by type)
  // 20 = instant healing (full HP), 1 = healing (partial), 15 = heroism (+30 HP + buff)
  const healPriority = player.hp < player.hpMax * 0.25 ? [20, 1, 15] : [1, 15, 20];
  for (const potionIdx of healPriority) {
    for (let i = 0; i < player.inventory.length; i++) {
      const item = player.inventory[i];
      if (item && item.type === ObjectType.OPOTION && (item.enchantment || 0) === potionIdx) {
        return { type: 'quaff', inventorySlot: i };
      }
    }
  }

  // Try to cast healing spell (actual cost: 25 mana)
  if (player.spellKnowledge[SpellId.HEALING] && player.spells >= 25) {
    return { type: 'cast', spellId: SpellId.HEALING };
  }

  return null;
}

/**
 * Get the best buff action available (potions/scrolls to use proactively)
 * Only used when not in immediate danger but could use a boost.
 */
function getBestBuffAction(state: GameState): AgentAction | null {
  const player = state.player;

  // Use buff potions: giant strength(17), heroism(15), fire resistance(18)
  // Only if not already buffed
  const buffPotions: { idx: number; check: () => boolean }[] = [
    { idx: 17, check: () => player.giantStr <= 0 },       // giant strength
    { idx: 15, check: () => player.heroism <= 0 },          // heroism
    { idx: 18, check: () => player.fireResistance <= 0 },   // fire resistance
    { idx: 5, check: () => player.strength < 18 },          // strength
    { idx: 16, check: () => player.constitution < 18 },     // sturdiness
    { idx: 4, check: () => player.wisdom < 18 },            // wisdom
    { idx: 8, check: () => player.intelligence < 18 },      // learning
    { idx: 3, check: () => true },                           // increase ability
    { idx: 6, check: () => player.charisma < 18 },          // charisma
    { idx: 2, check: () => true },                           // raise level
  ];

  for (const { idx, check } of buffPotions) {
    if (!check()) continue;
    for (let i = 0; i < player.inventory.length; i++) {
      const item = player.inventory[i];
      if (item && item.type === ObjectType.OPOTION && (item.enchantment || 0) === idx) {
        return { type: 'quaff', inventorySlot: i };
      }
    }
  }

  // Use beneficial scrolls
  // Enchant weapon(1) and enchant armor(0) first, then mapping(15), then others
  const scrollPriority = [1, 0, 15, 9, 14, 12, 13, 18, 23, 16, 20];
  for (const scrollIdx of scrollPriority) {
    // Skip enchant weapon if no weapon, enchant armor if no armor
    if (scrollIdx === 1 && !player.weapon) continue;
    if (scrollIdx === 0 && !player.armor) continue;

    for (let i = 0; i < player.inventory.length; i++) {
      const item = player.inventory[i];
      if (item && item.type === ObjectType.OSCROLL && (item.enchantment || 0) === scrollIdx) {
        return { type: 'read', inventorySlot: i };
      }
    }
  }

  return null;
}

/**
 * Get the best damage spell to cast.
 * Prioritizes highest-tier spells the agent knows, with correct mana costs.
 * Spell tiers (strongest first):
 *   T6: Sphere of Annihilation (200), T5: Magic Fire (90)
 *   T4: Finger of Death (100), Lightning (60), Flood (65), Dehydration (55)
 *   T3: Cloud Kill (60), Fireball (50), Cold (50)
 *   T2: Phantasmal Forces (40), T1: Sonic Spear (20), Magic Missile (15)
 */
function getBestDamageSpell(state: GameState): number | null {
  const player = state.player;

  // Tier 6 — devastation
  if (player.spellKnowledge[SpellId.SPHEREOFANNIHILATION] && player.spells >= 200) {
    return SpellId.SPHEREOFANNIHILATION;
  }

  // Tier 5 — heavy damage
  if (player.spellKnowledge[SpellId.MAGICFIRE] && player.spells >= 90) {
    return SpellId.MAGICFIRE;
  }

  // Tier 4 — strong damage
  if (player.spellKnowledge[SpellId.FINGEROFHDEATH] && player.spells >= 100) {
    return SpellId.FINGEROFHDEATH;
  }
  if (player.spellKnowledge[SpellId.LIGHTNING] && player.spells >= 60) {
    return SpellId.LIGHTNING;
  }
  if (player.spellKnowledge[SpellId.FLOOD] && player.spells >= 65) {
    return SpellId.FLOOD;
  }
  if (player.spellKnowledge[SpellId.DEHYDRATION] && player.spells >= 55) {
    return SpellId.DEHYDRATION;
  }

  // Tier 3 — workhorse damage
  if (player.spellKnowledge[SpellId.CLOUDKILL] && player.spells >= 60) {
    return SpellId.CLOUDKILL;
  }
  if (player.spellKnowledge[SpellId.FIREBALL] && player.spells >= 50) {
    return SpellId.FIREBALL;
  }
  if (player.spellKnowledge[SpellId.COLD] && player.spells >= 50) {
    return SpellId.COLD;
  }

  // Tier 2 — moderate damage
  if (player.spellKnowledge[SpellId.PHANTASMALFORCES] && player.spells >= 40) {
    return SpellId.PHANTASMALFORCES;
  }

  // Tier 1 — fallback damage
  if (player.spellKnowledge[SpellId.SONICSPEAR] && player.spells >= 20) {
    return SpellId.SONICSPEAR;
  }
  if (player.spellKnowledge[SpellId.MAGICMISSILE] && player.spells >= 15) {
    return SpellId.MAGICMISSILE;
  }

  return null;
}

/**
 * Get the best buff spell to cast proactively (when no monsters nearby).
 * Returns null if no useful buffs available or already buffed.
 */
function getBestBuffSpell(state: GameState): AgentAction | null {
  const player = state.player;

  // Protection (+2 AC, 300 turns) — cost 10
  if (player.spellKnowledge[SpellId.PROTECTION] && player.protectionTime <= 0 && player.spells >= 10) {
    return { type: 'cast', spellId: SpellId.PROTECTION };
  }

  // Haste Self (speed, 300 turns) — cost 45
  if (player.spellKnowledge[SpellId.HASTESELF] && player.hasteself <= 0 && player.spells >= 45) {
    return { type: 'cast', spellId: SpellId.HASTESELF };
  }

  // Invisibility (350 turns) — cost 50
  if (player.spellKnowledge[SpellId.INVISIBILITY] && player.invisibility <= 0 && player.spells >= 50) {
    return { type: 'cast', spellId: SpellId.INVISIBILITY };
  }

  // Strength (+2 STR, 200 turns) — cost 20
  if (player.spellKnowledge[SpellId.STRENGTH] && player.strCount <= 0 && player.spells >= 20) {
    return { type: 'cast', spellId: SpellId.STRENGTH };
  }

  // Dexterity (+2 DEX, 300 turns) — cost 10
  if (player.spellKnowledge[SpellId.DEXTERITY] && player.dexCount <= 0 && player.spells >= 10) {
    return { type: 'cast', spellId: SpellId.DEXTERITY };
  }

  // Invulnerability (globe, 250 turns) — cost 80
  if (player.spellKnowledge[SpellId.INVULNERABILITY] && player.globe <= 0 && player.spells >= 80) {
    return { type: 'cast', spellId: SpellId.INVULNERABILITY };
  }

  return null;
}

/**
 * Find path from point A to point B using BFS
 */
function findPathTo(level: Level, fromX: number, fromY: number, toX: number, toY: number, allySet?: Set<string>): Position[] {
  const visited = new Set<string>();
  const parent = new Map<string, Position>();
  const queue: Position[] = [{ x: fromX, y: fromY }];
  visited.add(`${fromX},${fromY}`);

  let qIdx = 0;
  while (qIdx < queue.length) {
    const current = queue[qIdx++];

    if (current.x === toX && current.y === toY) {
      // Reconstruct path
      const path: Position[] = [];
      let pos: Position | undefined = { x: toX, y: toY };
      while (pos && `${pos.x},${pos.y}` !== `${fromX},${fromY}`) {
        path.unshift(pos);
        pos = parent.get(`${pos.x},${pos.y}`);
      }
      path.unshift({ x: fromX, y: fromY });
      return path;
    }

    // Check 4 adjacent cells
    const neighbors = [
      { x: current.x - 1, y: current.y },
      { x: current.x + 1, y: current.y },
      { x: current.x, y: current.y - 1 },
      { x: current.x, y: current.y + 1 },
    ];

    for (const next of neighbors) {
      if (next.x < 0 || next.x >= MAXX || next.y < 0 || next.y >= MAXY) continue;

      const key = `${next.x},${next.y}`;
      if (visited.has(key)) continue;

      const cell = level.cells[next.x][next.y];
      if (cell.object === ObjectType.OWALL || cell.monster) continue;
      if (allySet && allySet.has(key)) continue; // Don't path through allies

      visited.add(key);
      parent.set(key, current);
      queue.push(next);
    }
  }

  return [];
}

/**
 * BFS from the player to find the nearest reachable frontier cell.
 * A frontier cell is a walkable, known cell that is adjacent to at least one unknown cell.
 * This guarantees the agent always moves toward *reachable* unexplored territory.
 */
function findNearestFrontier(level: Level, fromX: number, fromY: number): Position | null {
  const visited = new Set<string>();
  const queue: Position[] = [{ x: fromX, y: fromY }];
  visited.add(`${fromX},${fromY}`);

  let qIdx = 0;
  while (qIdx < queue.length) {
    const current = queue[qIdx++];

    // Check if this cell borders any unknown cell — that makes it a frontier
    if (isFrontierCell(level, current.x, current.y)) {
      // Don't return the player's own position
      if (current.x !== fromX || current.y !== fromY) {
        return current;
      }
    }

    // Expand BFS to walkable neighbors
    const dirs = [
      { x: current.x - 1, y: current.y },
      { x: current.x + 1, y: current.y },
      { x: current.x, y: current.y - 1 },
      { x: current.x, y: current.y + 1 },
    ];

    for (const next of dirs) {
      if (next.x < 0 || next.x >= MAXX || next.y < 0 || next.y >= MAXY) continue;
      const key = `${next.x},${next.y}`;
      if (visited.has(key)) continue;
      visited.add(key);

      const cell = level.cells[next.x][next.y];
      if (cell.object !== ObjectType.OWALL && !cell.monster) {
        queue.push(next);
      }
    }
  }

  return null;
}

/**
 * A cell is a "frontier" if it's walkable and at least one of its 4 neighbors is unknown.
 */
function isFrontierCell(level: Level, x: number, y: number): boolean {
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && nx < MAXX && ny >= 0 && ny < MAXY) {
      if (!level.cells[nx][ny].known) {
        return true;
      }
    }
  }
  return false;
}

/**
 * BFS from the player to find the nearest reachable interactable object (shrines, altars, etc.).
 * Prioritizes shrines since they grant permanent run buffs.
 */
function findNearestInteractable(level: Level, fromX: number, fromY: number, floor: number): Position | null {
  const visited = new Set<string>();
  const queue: Position[] = [{ x: fromX, y: fromY }];
  visited.add(`${fromX},${fromY}`);

  let qIdx = 0;
  while (qIdx < queue.length) {
    const current = queue[qIdx++];

    if ((current.x !== fromX || current.y !== fromY) &&
        level.cells[current.x][current.y].known) {
      const obj = level.cells[current.x][current.y].object;
      if (canInteractWith(obj, current.x, current.y, floor)) {
        return current;
      }
    }

    const dirs = [
      { x: current.x - 1, y: current.y },
      { x: current.x + 1, y: current.y },
      { x: current.x, y: current.y - 1 },
      { x: current.x, y: current.y + 1 },
    ];

    for (const next of dirs) {
      if (next.x < 0 || next.x >= MAXX || next.y < 0 || next.y >= MAXY) continue;
      const key = `${next.x},${next.y}`;
      if (visited.has(key)) continue;
      visited.add(key);

      const cell = level.cells[next.x][next.y];
      if (cell.object !== ObjectType.OWALL && !cell.monster) {
        queue.push(next);
      }
    }
  }

  return null;
}

/**
 * BFS from the player to find the nearest reachable cell with loot on it.
 * Only considers known (visible) cells with items.
 */
function findNearestLoot(level: Level, fromX: number, fromY: number): Position | null {
  const visited = new Set<string>();
  const queue: Position[] = [{ x: fromX, y: fromY }];
  visited.add(`${fromX},${fromY}`);

  let qIdx = 0;
  while (qIdx < queue.length) {
    const current = queue[qIdx++];

    // Found loot? (don't return player's own cell — Tier 3 handles that)
    if ((current.x !== fromX || current.y !== fromY) &&
        level.cells[current.x][current.y].known &&
        level.cells[current.x][current.y].item) {
      return current;
    }

    const dirs = [
      { x: current.x - 1, y: current.y },
      { x: current.x + 1, y: current.y },
      { x: current.x, y: current.y - 1 },
      { x: current.x, y: current.y + 1 },
    ];

    for (const next of dirs) {
      if (next.x < 0 || next.x >= MAXX || next.y < 0 || next.y >= MAXY) continue;
      const key = `${next.x},${next.y}`;
      if (visited.has(key)) continue;
      visited.add(key);

      const cell = level.cells[next.x][next.y];
      if (cell.object !== ObjectType.OWALL && !cell.monster) {
        queue.push(next);
      }
    }
  }

  return null;
}

/**
 * Find stairs down on the level
 */
function findStairsDown(level: Level): Position | null {
  for (let x = 0; x < MAXX; x++) {
    for (let y = 0; y < MAXY; y++) {
      if (level.cells[x][y].object === ObjectType.OSTAIRSDOWN) {
        return { x, y };
      }
    }
  }
  return null;
}

/**
 * Decide if we should descend to the next level
 * Descend if we've explored most of the current level or are in danger
 */
function shouldDescend(state: GameState): boolean {
  const level = state.levels[state.player.currentLevel];
  if (!level) return false;

  // Count explored cells
  let explored = 0;
  let total = 0;
  for (let x = 0; x < MAXX; x++) {
    for (let y = 0; y < MAXY; y++) {
      if (level.cells[x][y].object !== ObjectType.OWALL) {
        total++;
        if (level.cells[x][y].known) {
          explored++;
        }
      }
    }
  }

  // If we've explored 70% or more, or we're on level 10 with Eye, go down
  if (explored / total > 0.7) {
    return true;
  }

  // If low HP, descend to escape danger
  if (state.player.hp < state.player.hpMax * 0.25) {
    return true;
  }

  return false;
}

/**
 * Track cells we've already interacted with to avoid infinite loops
 */
const interactedCells = new Set<string>();

/**
 * Reset interaction tracking (call when starting a new game/level)
 */
export function resetInteractionTracking(): void {
  interactedCells.clear();
}

/**
 * Check if we can interact with an object (and haven't already)
 */
function canInteractWith(objectType: ObjectType, x: number, y: number, floor: number): boolean {
  // Only interact with objects that have actual handlers in objects-engine
  const interactable =
    objectType === ObjectType.OALTAR ||
    objectType === ObjectType.OTHRONE ||
    objectType === ObjectType.OFOUNTAIN ||
    objectType === ObjectType.OCOOKIE ||
    objectType === ObjectType.OBOOK ||
    objectType === ObjectType.OCLOSEDDOOR ||
    objectType === ObjectType.OSHRINE;

  if (!interactable) return false;

  // Don't re-interact with the same cell (altars/fountains can be used once)
  const key = `${floor}:${x},${y}`;
  if (interactedCells.has(key)) return false;

  return true;
}

/**
 * Mark a cell as interacted with
 */
function markInteracted(x: number, y: number, floor: number): void {
  interactedCells.add(`${floor}:${x},${y}`);
}

/**
 * Check if object type is a weapon
 */
function isWeapon(type: ObjectType): boolean {
  return (
    type === ObjectType.ODAGGER ||
    type === ObjectType.OSPEAR ||
    type === ObjectType.OBATTLEAXE ||
    type === ObjectType.OLONGSWORD ||
    type === ObjectType.O2SWORD ||
    type === ObjectType.OSWORD ||
    type === ObjectType.OSWORDofSLASHING ||
    type === ObjectType.OHAMMER ||
    type === ObjectType.OLANCE ||
    type === ObjectType.OVORPAL ||
    type === ObjectType.OSLAYER
  );
}

/**
 * Check if object type is armor
 */
function isArmor(type: ObjectType): boolean {
  return (
    type === ObjectType.OLEATHER ||
    type === ObjectType.OSTUDLEATHER ||
    type === ObjectType.OCHAIN ||
    type === ObjectType.OSPLINT ||
    type === ObjectType.OPLATE ||
    type === ObjectType.OPLATEARMOR ||
    type === ObjectType.OSSPLATE ||
    type === ObjectType.OSHIELD ||
    type === ObjectType.OELVENCHAIN
  );
}

/**
 * Check if object type is a ring
 */
function isRing(type: ObjectType): boolean {
  return (
    type === ObjectType.OPROTRING ||
    type === ObjectType.OSTRRING ||
    type === ObjectType.ODEXRING ||
    type === ObjectType.OCLEVERRING ||
    type === ObjectType.OENERGYRING ||
    type === ObjectType.ODAMRING ||
    type === ObjectType.OREGENRING ||
    type === ObjectType.ORINGOFEXTRA ||
    type === ObjectType.ORING
  );
}

/**
 * Find the inventory slot with the least valuable item.
 * Skips potions/scrolls (consumables are always useful).
 * Prefers dropping weaker weapons/armor we've outgrown.
 */
function findLeastValuableSlot(player: any): number | null {
  let worstSlot: number | null = null;
  let worstScore = Infinity;

  for (let i = 0; i < player.inventory.length; i++) {
    const item = player.inventory[i];
    if (!item) continue;

    const score = evaluateItemUtility(item, player);
    if (score < worstScore) {
      worstScore = score;
      worstSlot = i;
    }
  }

  return worstSlot;
}

/**
 * Find a consumable (potion/scroll) to use proactively when inventory is near-full.
 * Prioritizes items that are safe to use immediately (buffs, heals, enchantments).
 */
function getConsumableToUse(state: GameState): AgentAction | null {
  const player = state.player;

  // Priority 1: Use any healing potion if not at full HP
  if (player.hp < player.hpMax) {
    for (let i = 0; i < player.inventory.length; i++) {
      const item = player.inventory[i];
      if (item && item.type === ObjectType.OPOTION && isPotionHealing(item.enchantment)) {
        return { type: 'quaff', inventorySlot: i };
      }
    }
  }

  // Priority 2: Use buff potions (same list as getBestBuffAction but less picky)
  const buffPotionIds = [17, 15, 18, 5, 16, 4, 8, 3, 6, 2]; // giant str, heroism, fire res, str, stur, wis, learn, inc ability, cha, raise level
  for (const potId of buffPotionIds) {
    for (let i = 0; i < player.inventory.length; i++) {
      const item = player.inventory[i];
      if (item && item.type === ObjectType.OPOTION && (item.enchantment || 0) === potId) {
        return { type: 'quaff', inventorySlot: i };
      }
    }
  }

  // Priority 3: Use beneficial scrolls
  const scrollIds = [1, 0, 15, 9, 14, 12, 13, 18, 23, 16, 20]; // enchant wep, enchant armor, mapping, etc.
  for (const scrId of scrollIds) {
    if (scrId === 1 && !player.weapon) continue;
    if (scrId === 0 && !player.armor) continue;
    for (let i = 0; i < player.inventory.length; i++) {
      const item = player.inventory[i];
      if (item && item.type === ObjectType.OSCROLL && (item.enchantment || 0) === scrId) {
        return { type: 'read', inventorySlot: i };
      }
    }
  }

  // Priority 4: Use any remaining potion (even unknown ones — better than wasting a slot)
  for (let i = 0; i < player.inventory.length; i++) {
    const item = player.inventory[i];
    if (item && item.type === ObjectType.OPOTION) {
      return { type: 'quaff', inventorySlot: i };
    }
  }

  // Priority 5: Use any remaining scroll
  for (let i = 0; i < player.inventory.length; i++) {
    const item = player.inventory[i];
    if (item && item.type === ObjectType.OSCROLL) {
      return { type: 'read', inventorySlot: i };
    }
  }

  return null;
}

/**
 * Find the best inventory slot to drop when completely full.
 * Never drops quest items. Prefers dropping the lowest-utility non-consumable.
 */
function findDroppableSlot(player: any): number | null {
  const QUEST_ITEMS = [
    ObjectType.OLARNEYE, ObjectType.OORBOFDRAGON, ObjectType.OSPIRITSCARAB,
    ObjectType.OCUBEofUNDEAD, ObjectType.ONOTHEFT, ObjectType.OBRASSLAMP,
    ObjectType.OHANDofFEAR, ObjectType.OSPHTAILSMAN, ObjectType.OWWAND,
    ObjectType.OPSTAFF, ObjectType.OAMULET, ObjectType.OBELT,
  ];

  let worstSlot: number | null = null;
  let worstScore = Infinity;

  for (let i = 0; i < player.inventory.length; i++) {
    const item = player.inventory[i];
    if (!item) continue;
    // Never drop quest items
    if (QUEST_ITEMS.includes(item.type)) continue;

    const score = evaluateItemUtility(item, player);
    // Prefer dropping weapons/armor that are worse than equipped
    if (isWeapon(item.type) && player.weapon && item.enchantment <= player.weapon.enchantment) {
      // Already have better — heavily penalize to prefer dropping
      const dropScore = score - 100;
      if (dropScore < worstScore) { worstScore = dropScore; worstSlot = i; }
    } else if (isArmor(item.type) && player.armor && item.enchantment <= player.armor.enchantment) {
      const dropScore = score - 100;
      if (dropScore < worstScore) { worstScore = dropScore; worstSlot = i; }
    } else if (score < worstScore) {
      worstScore = score;
      worstSlot = i;
    }
  }

  return worstSlot;
}

