/**
 * Monster AI and movement system
 * Ported from movem.c: smart pathfinding, dumb random movement, AI behavior
 */

import { RNG } from './rng.js';
import { GameState, PlayerState, Level, MonsterInstance, Position, MAXX, MAXY } from './types.js';

/**
 * Get all living players on the current floor
 */
function getLivingPlayersOnFloor(state: GameState): PlayerState[] {
  const floor = state.players[0]?.currentLevel ?? 1;
  return state.players.filter(p => p.hp > 0 && p.currentLevel === floor);
}

/**
 * Find the nearest living player to a position (Chebyshev distance)
 */
function nearestPlayer(players: PlayerState[], x: number, y: number): Position {
  let best: Position = { x: players[0]?.x ?? 0, y: players[0]?.y ?? 0 };
  let bestDist = Infinity;
  for (const p of players) {
    const d = Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
    if (d < bestDist) { bestDist = d; best = { x: p.x, y: p.y }; }
  }
  return best;
}

/**
 * Check distance to nearest player
 */
function distToNearestPlayer(players: PlayerState[], x: number, y: number): number {
  let best = Infinity;
  for (const p of players) {
    const d = Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
    if (d < best) best = d;
  }
  return best;
}

/**
 * Check if any living player has a hold/scare active
 */
function anyPlayerHasHold(players: PlayerState[]): boolean {
  return players.some(p => p.holdmonst > 0);
}
function anyPlayerHasScare(players: PlayerState[]): boolean {
  return players.some(p => p.scaremonst > 0);
}

/**
 * Move all monsters on the current level
 *
 * Behavior varies by monster intelligence:
 * - Smart (intelligence > 10): Pathfind toward nearest player using BFS proximity ripple
 * - Dumb (intelligence <= 10): Random adjacent movement
 * - Half-speed: Only move on even turns
 * - Stealth: Don't move unless awake
 * - Held: Don't move
 * - Scared: Move away from nearest player
 */
export function moveMonsters(gameState: GameState, rng: RNG): void {
  const level = gameState.levels[gameState.players[0]?.currentLevel ?? 1];
  if (!level) return;

  const alivePlayers = getLivingPlayersOnFloor(gameState);
  if (alivePlayers.length === 0) return;

  // Build multi-source proximity map from ALL living player positions
  const proximityMap = buildProximityMapMulti(level, alivePlayers);

  const hasHold = anyPlayerHasHold(alivePlayers);
  const hasScare = anyPlayerHasScare(alivePlayers);

  // Iterate all cells on the level
  for (let x = 0; x < MAXX; x++) {
    for (let y = 0; y < MAXY; y++) {
      const monster = level.cells[x][y]?.monster;
      if (!monster) continue;

      // Check hold status (any player's hold spell affects monsters)
      if (hasHold && isMonsterHeld(monster)) {
        continue;
      }

      // Check scare (flee from nearest player)
      if (hasScare) {
        const nearest = nearestPlayer(alivePlayers, monster.x, monster.y);
        moveMonsterAwayFromPlayer(monster, nearest, level, rng);
        continue;
      }

      // Check stealth
      if (monster.def.stealth && !monster.awake) continue;

      // Half-speed
      if (monster.def.halfSpeed && gameState.turnCount % 2 !== 0) continue;

      // Check if adjacent to ANY player
      const distNearest = distToNearestPlayer(alivePlayers, monster.x, monster.y);

      if (distNearest === 1) {
        monster.awake = true;
        continue; // Caller handles attacks
      }

      // Move based on intelligence
      if (monster.def.intelligence > 10) {
        moveMonsterTowardPlayer(monster, proximityMap, level, rng);
      } else {
        moveMonsterRandomly(monster, level, rng);
      }

      // Wake up if near any player
      if (distNearest < 5) {
        monster.awake = true;
      }
    }
  }
}

/**
 * Build a BFS proximity map from a single source (kept for external callers like agent-ai).
 */
export function buildProximityMap(level: Level, playerX: number, playerY: number): number[][] {
  return buildProximityMapMulti(level, [{ x: playerX, y: playerY } as any]);
}

/**
 * Build a multi-source BFS proximity map for pathfinding.
 * Starts BFS from ALL player positions simultaneously.
 * Each cell gets the distance to the NEAREST player, or 127 for walls/obstacles.
 */
export function buildProximityMapMulti(level: Level, sources: Array<{ x: number; y: number }>): number[][] {
  const map: number[][] = Array.from({ length: MAXX }, () =>
    Array(MAXY).fill(127)
  );

  const queue: Position[] = [];
  for (const src of sources) {
    if (src.x >= 0 && src.x < MAXX && src.y >= 0 && src.y < MAXY) {
      queue.push({ x: src.x, y: src.y });
      map[src.x][src.y] = 0;
    }
  }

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
      if (map[nx][ny] !== 127) continue;

      const cell = level.cells[nx][ny];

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
      map[nx][ny] = map[x][y] + 1;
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

    const dist = proximityMap[pos.x][pos.y];
    if (dist >= 127) continue; // Impassable

    const cell = level.cells[pos.x][pos.y];

    // Can't move onto another monster
    if (cell.monster) continue;

    neighbors.push({ pos, distance: dist });
  }

  if (neighbors.length === 0) return; // Trapped

  // Sort by distance and pick the best
  neighbors.sort((a, b) => a.distance - b.distance);
  const bestMove = neighbors[0];

  // Move the monster
  level.cells[monster.x][monster.y].monster = null;
  monster.x = bestMove.pos.x;
  monster.y = bestMove.pos.y;
  level.cells[monster.x][monster.y].monster = monster;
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

    const cell = level.cells[pos.x][pos.y];

    // Can't move onto a wall or another monster
    if (cell.object === 21 || cell.monster) return false;

    return true;
  });

  if (validMoves.length === 0) return; // No valid moves

  // Pick random valid move
  const move = validMoves[rng.rnd0(validMoves.length)];

  // Move the monster
  level.cells[monster.x][monster.y].monster = null;
  monster.x = move.x;
  monster.y = move.y;
  level.cells[monster.x][monster.y].monster = monster;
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

      const cell = level.cells[pos.x][pos.y];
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

  level.cells[monster.x][monster.y].monster = null;
  monster.x = move.pos.x;
  monster.y = move.pos.y;
  level.cells[monster.x][monster.y].monster = monster;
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
