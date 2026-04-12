/**
 * Monster AI and movement system
 * Ported from movem.c: smart pathfinding, dumb random movement, AI behavior
 */

import { RNG } from './rng.js';
import { GameState, Level, MonsterInstance, Position, MAXX, MAXY } from './types.js';

/**
 * Move all monsters on the current level
 *
 * Behavior varies by monster intelligence:
 * - Smart (intelligence > 10): Pathfind toward player using BFS proximity ripple
 * - Dumb (intelligence <= 10): Random adjacent movement
 * - Half-speed: Only move on even turns
 * - Stealth: Don't move unless awake
 * - Held: Don't move
 * - Scared: Move away from player
 */
export function moveMonsters(gameState: GameState, rng: RNG): void {
  const level = gameState.levels[gameState.player.currentLevel];
  if (!level) return;

  const playerPos = { x: gameState.player.x, y: gameState.player.y };

  // Build proximity map for smart pathfinding
  const proximityMap = buildProximityMap(level, playerPos.x, playerPos.y);

  // Iterate all cells on the level
  for (let y = 0; y < MAXY; y++) {
    for (let x = 0; x < MAXX; x++) {
      const monster = level.cells[y][x]?.monster;
      if (!monster) continue;

      // Check hold/scared status
      if (gameState.player.holdmonst > 0 && isMonsterHeld(monster)) {
        continue; // Don't move held monsters
      }

      if (gameState.player.scaremonst > 0) {
        moveMonsterAwayFromPlayer(monster, playerPos, level, rng);
        continue;
      }

      // Check stealth (don't move if asleep and undetected)
      if (monster.def.stealth && !monster.awake) {
        continue;
      }

      // Half-speed check: only move on even turns
      if (monster.def.halfSpeed && gameState.turnCount % 2 !== 0) {
        continue;
      }

      // Check if monster is adjacent to player
      const distance = Math.max(
        Math.abs(monster.x - playerPos.x),
        Math.abs(monster.y - playerPos.y)
      );

      if (distance === 1) {
        // Adjacent to player: attack instead of move
        monster.awake = true; // Wake up stealth monsters
        continue; // Caller handles attacks
      }

      // Move based on intelligence
      if (monster.def.intelligence > 10) {
        // Smart: pathfind toward player using proximity map
        moveMonsterTowardPlayer(monster, proximityMap, level, rng);
      } else {
        // Dumb: random adjacent movement
        moveMonsterRandomly(monster, level, rng);
      }

      // Update awake status (become aware of player if nearby)
      if (distance < 5) {
        monster.awake = true;
      }
    }
  }
}

/**
 * Build a BFS proximity map for pathfinding
 *
 * Each cell contains the distance to the player, or 127 for walls/obstacles
 */
export function buildProximityMap(level: Level, playerX: number, playerY: number): number[][] {
  const map: number[][] = Array.from({ length: MAXY }, () =>
    Array(MAXX).fill(127)
  );

  const queue: Position[] = [{ x: playerX, y: playerY }];
  map[playerY][playerX] = 0;

  let qIdx = 0;
  while (qIdx < queue.length) {
    const { x, y } = queue[qIdx++];

    // Check 4-adjacent cells (not diagonals)
    const neighbors: Position[] = [
      { x: x - 1, y },
      { x: x + 1, y },
      { x, y: y - 1 },
      { x, y: y + 1 },
    ];

    for (const { x: nx, y: ny } of neighbors) {
      // Bounds check
      if (nx < 0 || nx >= MAXX || ny < 0 || ny >= MAXY) continue;

      // Already visited
      if (map[ny][nx] !== 127) continue;

      const cell = level.cells[ny][nx];

      // Check for walls and impassable obstacles
      if (
        cell.object === 21 || // OWALL
        cell.object === 20 || // OCLOSEDDOOR
        cell.object === 4 || // OPIT
        cell.object === 80 || // OANNIHILATION
        cell.object === 9 // OTELEPORTER
      ) {
        map[ny][nx] = 127; // Mark as impassable
        continue;
      }

      // Passable
      map[ny][nx] = map[y][x] + 1;
      queue.push({ x: nx, y: ny });
    }
  }

  return map;
}

/**
 * Move a smart monster toward the player using the proximity map
 *
 * Find the neighbor with the lowest distance value
 */
function moveMonsterTowardPlayer(
  monster: MonsterInstance,
  proximityMap: number[][],
  level: Level,
  rng: RNG
): void {
  const neighbors: Array<{ pos: Position; distance: number }> = [];

  const candidates: Position[] = [
    { x: monster.x - 1, y: monster.y },
    { x: monster.x + 1, y: monster.y },
    { x: monster.x, y: monster.y - 1 },
    { x: monster.x, y: monster.y + 1 },
  ];

  for (const pos of candidates) {
    if (pos.x < 0 || pos.x >= MAXX || pos.y < 0 || pos.y >= MAXY) continue;

    const dist = proximityMap[pos.y][pos.x];
    if (dist >= 127) continue; // Impassable

    const cell = level.cells[pos.y][pos.x];

    // Can't move onto another monster
    if (cell.monster) continue;

    neighbors.push({ pos, distance: dist });
  }

  if (neighbors.length === 0) return; // Trapped

  // Sort by distance and pick the best
  neighbors.sort((a, b) => a.distance - b.distance);
  const bestMove = neighbors[0];

  // Move the monster
  level.cells[monster.y][monster.x].monster = null;
  monster.x = bestMove.pos.x;
  monster.y = bestMove.pos.y;
  level.cells[monster.y][monster.x].monster = monster;
}

/**
 * Move a dumb monster randomly to an adjacent cell
 */
function moveMonsterRandomly(monster: MonsterInstance, level: Level, rng: RNG): void {
  const candidates: Position[] = [
    { x: monster.x - 1, y: monster.y },
    { x: monster.x + 1, y: monster.y },
    { x: monster.x, y: monster.y - 1 },
    { x: monster.x, y: monster.y + 1 },
  ];

  // Filter valid moves
  const validMoves = candidates.filter(pos => {
    if (pos.x < 0 || pos.x >= MAXX || pos.y < 0 || pos.y >= MAXY) return false;

    const cell = level.cells[pos.y][pos.x];

    // Can't move onto a wall or another monster
    if (cell.object === 21 || cell.monster) return false;

    return true;
  });

  if (validMoves.length === 0) return; // No valid moves

  // Pick random valid move
  const move = validMoves[rng.rnd0(validMoves.length)];

  // Move the monster
  level.cells[monster.y][monster.x].monster = null;
  monster.x = move.x;
  monster.y = move.y;
  level.cells[monster.y][monster.x].monster = monster;
}

/**
 * Move a monster away from the player (scared)
 */
function moveMonsterAwayFromPlayer(
  monster: MonsterInstance,
  playerPos: Position,
  level: Level,
  rng: RNG
): void {
  const candidates: Position[] = [
    { x: monster.x - 1, y: monster.y },
    { x: monster.x + 1, y: monster.y },
    { x: monster.x, y: monster.y - 1 },
    { x: monster.x, y: monster.y + 1 },
  ];

  // Filter valid moves and rank by distance from player
  const validMoves = candidates
    .filter(pos => {
      if (pos.x < 0 || pos.x >= MAXX || pos.y < 0 || pos.y >= MAXY) return false;

      const cell = level.cells[pos.y][pos.x];
      if (cell.object === 21 || cell.monster) return false;

      return true;
    })
    .map(pos => ({
      pos,
      distance: Math.max(
        Math.abs(pos.x - playerPos.x),
        Math.abs(pos.y - playerPos.y)
      ),
    }))
    .sort((a, b) => b.distance - a.distance); // Sort by distance DESC (away)

  if (validMoves.length === 0) return;

  // Pick the farthest away move (or random if tied)
  const move = validMoves[0];

  level.cells[monster.y][monster.x].monster = null;
  monster.x = move.pos.x;
  monster.y = move.pos.y;
  level.cells[monster.y][monster.x].monster = monster;
}

/**
 * Check if a monster is held by a hold spell
 *
 * In the original, this is done per-monster. We'll do a simple check.
 */
function isMonsterHeld(monster: MonsterInstance): boolean {
  // For now, assume held monsters have a flag or are in a list
  // In the full implementation, this would check player.heldMonsters or similar
  return false;
}
