/**
 * Auto-sim AI agent for Caverns of Larn
 * Makes all decisions for the player character with no human input.
 * Priority: Survival > Combat > Loot > Equipment > Navigation
 */

import { RNG } from './rng.js';
import { GameState, Level, MonsterInstance, Position, MAXX, MAXY, SpellId, EquipSlot, ObjectType } from './types.js';
import { buildProximityMap } from './monster-ai.js';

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
    const utility = evaluateItemUtility(currentCell.item, state.player);
    if (utility > 0) {
      return { type: 'pickup' };
    }
  }

  // TIER 4: EQUIPMENT - equip better item if in inventory
  for (let i = 0; i < state.player.inventory.length; i++) {
    const item = state.player.inventory[i];
    if (item && shouldEquipItem(item, state.player)) {
      return { type: 'equip', inventorySlot: i };
    }
  }

  // TIER 5: OBJECT INTERACTION
  if (currentCell.object !== ObjectType.OFLOOR && currentCell.object !== ObjectType.OWALL) {
    if (canInteractWith(currentCell.object)) {
      return { type: 'interact' };
    }
  }

  // TIER 6: NAVIGATION
  // Check for stairs down
  const stairsDown = findStairsDown(level);
  if (stairsDown && shouldDescend(state)) {
    const path = findPathTo(level, state.player.x, state.player.y, stairsDown.x, stairsDown.y);
    if (path.length > 1) {
      const next = path[1];
      return { type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y };
    }
  }

  // Explore unexplored areas
  const unexplored = findNearestUnexplored(level, state.player.x, state.player.y);
  if (unexplored) {
    const path = findPathTo(level, state.player.x, state.player.y, unexplored.x, unexplored.y);
    if (path.length > 1) {
      const next = path[1];
      return { type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y };
    }
  }

  // Random movement if nothing else to do
  const possibleMoves = [
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
  ];

  for (const move of possibleMoves) {
    const nx = state.player.x + move.dx;
    const ny = state.player.y + move.dy;
    if (nx >= 0 && nx < MAXX && ny >= 0 && ny < MAXY) {
      const cell = level.cells[nx][ny];
      if (cell.object !== ObjectType.OWALL && !cell.monster) {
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

  // Potions and scrolls always useful
  if (type === ObjectType.OPOTION || type === ObjectType.OSCROLL) {
    return 100;
  }

  // Gems are valuable
  if (type === ObjectType.ODIAMOND || type === ObjectType.ORUBY || type === ObjectType.OEMERALD || type === ObjectType.OSAPPHIRE) {
    return 50;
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
 * Priority: quaff healing potion > cast healing spell
 */
function getBestHealAction(state: GameState): AgentAction | null {
  const player = state.player;

  // If HP > 50%, don't heal
  if (player.hp > player.hpMax * 0.5) {
    return null;
  }

  // Look for healing potion in inventory
  for (let i = 0; i < player.inventory.length; i++) {
    const item = player.inventory[i];
    if (item && isHealingPotion(item.type)) {
      return { type: 'quaff', inventorySlot: i };
    }
  }

  // Try to cast healing spell
  if (player.spellKnowledge[SpellId.HEALING] && player.spells >= 10) {
    return { type: 'cast', spellId: SpellId.HEALING };
  }

  return null;
}

/**
 * Get the best damage spell to cast
 * Prefers: Fireball/Cloud Kill > Magic Missile
 */
function getBestDamageSpell(state: GameState): number | null {
  const player = state.player;

  // Fireball (high damage, area effect)
  if (player.spellKnowledge[SpellId.FIREBALL] && player.spells >= 20) {
    return SpellId.FIREBALL;
  }

  // Cloud Kill (strong area effect)
  if (player.spellKnowledge[SpellId.CLOUDKILL] && player.spells >= 20) {
    return SpellId.CLOUDKILL;
  }

  // Magic Missile (low level damage)
  if (player.spellKnowledge[SpellId.MAGICMISSILE] && player.spells >= 5) {
    return SpellId.MAGICMISSILE;
  }

  return null;
}

/**
 * Find path from point A to point B using BFS
 */
function findPathTo(level: Level, fromX: number, fromY: number, toX: number, toY: number): Position[] {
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

      visited.add(key);
      parent.set(key, current);
      queue.push(next);
    }
  }

  return [];
}

/**
 * Find the nearest unexplored cell
 */
function findNearestUnexplored(level: Level, fromX: number, fromY: number): Position | null {
  let nearest: Position | null = null;
  let nearestDist = Infinity;

  for (let x = 0; x < MAXX; x++) {
    for (let y = 0; y < MAXY; y++) {
      if (!level.cells[x][y].known && level.cells[x][y].object !== ObjectType.OWALL) {
        const dist = Math.max(Math.abs(x - fromX), Math.abs(y - fromY));
        if (dist < nearestDist) {
          nearestDist = dist;
          nearest = { x, y };
        }
      }
    }
  }

  return nearest;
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
 * Check if we can interact with an object
 */
function canInteractWith(objectType: ObjectType): boolean {
  return (
    objectType === ObjectType.OALTAR ||
    objectType === ObjectType.OTHRONE ||
    objectType === ObjectType.OFOUNTAIN ||
    objectType === ObjectType.OCOOKIE ||
    objectType === ObjectType.OBOOK ||
    objectType === ObjectType.OENTRANCE ||
    objectType === ObjectType.ODEADTHRONE ||
    objectType === ObjectType.OTHRONE2
  );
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
 * Check if item is a healing potion
 */
function isHealingPotion(type: ObjectType): boolean {
  // In the full game, potion type is stored in objectArg
  // For now, we assume OPOTION is the type and check any potion
  return type === ObjectType.OPOTION;
}
