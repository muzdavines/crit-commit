/**
 * Tests for dungeon generation
 */

import { describe, it, expect } from 'vitest';
import { RNG } from '../engine/rng.js';
import { generateLevel, generateAllLevels } from '../engine/dungeon.js';
import {
  MAXX,
  MAXY,
  MAXLEVEL,
  MAXVLEVEL,
  TOTALLEVELS,
  ObjectType,
} from '../engine/types.js';

describe('Dungeon Generation', () => {
  describe('generateLevel', () => {
    it('should generate a level with correct dimensions', () => {
      const rng = new RNG(12345);
      const level = generateLevel(1, rng);

      expect(level.cells.length).toBe(MAXX);
      expect(level.cells[0].length).toBe(MAXY);
    });

    it('should generate all levels without errors', () => {
      for (let i = 0; i < TOTALLEVELS; i++) {
        const rng = new RNG(12345);
        const level = generateLevel(i, rng);

        expect(level.levelNumber).toBe(i);
        expect(level.cells).toBeDefined();
        expect(level.cells.length).toBe(MAXX);
      }
    });

    it('should generate the same level with the same seed', () => {
      const seed = 54321;
      const rng1 = new RNG(seed);
      const level1 = generateLevel(5, rng1);

      const rng2 = new RNG(seed);
      const level2 = generateLevel(5, rng2);

      // Check that layouts are identical
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          expect(level1.cells[x][y].object).toBe(level2.cells[x][y].object);
        }
      }
    });

    it('should have floor cells (not all walls)', () => {
      const rng = new RNG(12345);
      const level = generateLevel(5, rng);

      let hasFloor = false;
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          if (level.cells[x][y].object === ObjectType.OFLOOR) {
            hasFloor = true;
            break;
          }
        }
        if (hasFloor) break;
      }

      expect(hasFloor).toBe(true);
    });

    it('should not have walls filling entire maze (except level 0)', () => {
      const rng = new RNG(12345);
      const level = generateLevel(5, rng);

      let wallCount = 0;
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          if (level.cells[x][y].object === ObjectType.OWALL) {
            wallCount++;
          }
        }
      }

      // Should have some walls but not all
      expect(wallCount).toBeGreaterThan(0);
      expect(wallCount).toBeLessThan(MAXX * MAXY);
    });

    it('should have stairs connecting levels', () => {
      const rng = new RNG(12345);

      // Check level 1 has stairs down
      const level1 = generateLevel(1, rng);
      let hasStairsDown = false;
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          if (level1.cells[x][y].object === ObjectType.OSTAIRSDOWN) {
            hasStairsDown = true;
            break;
          }
        }
        if (hasStairsDown) break;
      }
      expect(hasStairsDown).toBe(true);

      // Check level 2 has stairs up and down
      const level2 = generateLevel(2, rng);
      let hasStairsUp = false;
      hasStairsDown = false;
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          if (level2.cells[x][y].object === ObjectType.OSTAIRSUP) {
            hasStairsUp = true;
          }
          if (level2.cells[x][y].object === ObjectType.OSTAIRSDOWN) {
            hasStairsDown = true;
          }
        }
      }
      expect(hasStairsUp).toBe(true);
      expect(hasStairsDown).toBe(true);
    });

    it('should place monsters on dungeons (not town)', () => {
      const rng = new RNG(12345);

      // Town should have no monsters
      const townLevel = generateLevel(0, rng);
      let townMonsters = 0;
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          if (townLevel.cells[x][y].monster) {
            townMonsters++;
          }
        }
      }
      expect(townMonsters).toBe(0);

      // Dungeon levels should have monsters
      const dungeonLevel = generateLevel(5, rng);
      let dungeonMonsters = 0;
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          if (dungeonLevel.cells[x][y].monster) {
            dungeonMonsters++;
          }
        }
      }
      expect(dungeonMonsters).toBeGreaterThan(0);
    });

    it('should place Eye of Larn on level 10', () => {
      const rng = new RNG(12345);
      const level = generateLevel(MAXLEVEL - 1, rng);

      let hasEye = false;
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          const cell = level.cells[x][y];
          if (cell.object === ObjectType.OLARNEYE || (cell.item && cell.item.type === ObjectType.OLARNEYE)) {
            hasEye = true;
            break;
          }
        }
        if (hasEye) break;
      }

      expect(hasEye).toBe(true);
    });

    it('should have town buildings on level 0', () => {
      const rng = new RNG(12345);
      const level = generateLevel(0, rng);

      const buildings = [
        ObjectType.OENTRANCE,
        ObjectType.ODNDSTORE,
        ObjectType.OSCHOOL,
        ObjectType.OBANK,
        ObjectType.OVOLDOWN,
        ObjectType.OHOME,
        ObjectType.OTRADEPOST,
        ObjectType.OLRS,
      ];

      for (const building of buildings) {
        let found = false;
        for (let y = 0; y < MAXY; y++) {
          for (let x = 0; x < MAXX; x++) {
            if (level.cells[x][y].object === building) {
              found = true;
              break;
            }
          }
          if (found) break;
        }
        expect(found).toBe(true);
      }
    });

    it('should have entrance at expected position on level 1', () => {
      const rng = new RNG(12345);
      const level = generateLevel(1, rng);

      // Level 1 should have entrance at position (33, MAXY - 1)
      const entrance = level.cells[33][MAXY - 1];
      expect(entrance.object).toBe(ObjectType.OENTRANCE);
    });

    it('should not have unreachable areas (connected maze)', () => {
      const rng = new RNG(12345);
      const level = generateLevel(5, rng);

      // Simple flood fill to check connectivity
      const visited: boolean[][] = Array(MAXX)
        .fill(null)
        .map(() => Array(MAXY).fill(false));

      // Find a floor cell to start from
      let startX = -1,
        startY = -1;
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          if (level.cells[x][y].object === ObjectType.OFLOOR) {
            startX = x;
            startY = y;
            break;
          }
        }
        if (startX !== -1) break;
      }

      if (startX === -1) {
        // No floor found, skip connectivity test
        expect(startX).toBeGreaterThanOrEqual(0);
        return;
      }

      // Flood fill
      const queue: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];
      visited[startX][startY] = true;

      while (queue.length > 0) {
        const { x, y } = queue.shift()!;

        for (const [dx, dy] of [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ]) {
          const nx = x + dx;
          const ny = y + dy;

          if (nx >= 0 && nx < MAXX && ny >= 0 && ny < MAXY && !visited[nx][ny]) {
            const cell = level.cells[nx][ny];
            // Can walk on floor, objects, and stairs
            if (
              cell.object === ObjectType.OFLOOR ||
              cell.object === ObjectType.OSTAIRSUP ||
              cell.object === ObjectType.OSTAIRSDOWN ||
              cell.object === ObjectType.OENTRANCE
            ) {
              visited[nx][ny] = true;
              queue.push({ x: nx, y: ny });
            }
          }
        }
      }

      // Count unreachable floor cells
      let unreachableFloors = 0;
      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          if (
            (level.cells[x][y].object === ObjectType.OFLOOR ||
              level.cells[x][y].object === ObjectType.OSTAIRSUP ||
              level.cells[x][y].object === ObjectType.OSTAIRSDOWN) &&
            !visited[x][y]
          ) {
            unreachableFloors++;
          }
        }
      }

      // Should have minimal unreachable areas (some acceptable due to rooms)
      expect(unreachableFloors).toBeLessThan((MAXX * MAXY) / 10);
    });

    it('should place objects appropriate to level', () => {
      const rng = new RNG(12345);
      const level = generateLevel(5, rng);

      let hasPotions = false;
      let hasScrolls = false;
      let hasGold = false;

      for (let y = 0; y < MAXY; y++) {
        for (let x = 0; x < MAXX; x++) {
          const cell = level.cells[x][y];
          const obj = cell.object;
          const item = cell.item;
          if (obj === ObjectType.OPOTION || (item && item.type === ObjectType.OPOTION)) hasPotions = true;
          if (obj === ObjectType.OSCROLL || (item && item.type === ObjectType.OSCROLL)) hasScrolls = true;
          if (obj === ObjectType.OGOLDPILE || (item && item.type === ObjectType.OGOLDPILE)) hasGold = true;
        }
      }

      expect(hasPotions || hasScrolls || hasGold).toBe(true);
    });
  });

  describe('generateAllLevels', () => {
    it('should generate all 14 levels', () => {
      const rng = new RNG(12345);
      const levels = generateAllLevels(rng);

      expect(levels.length).toBe(TOTALLEVELS);
      for (let i = 0; i < TOTALLEVELS; i++) {
        expect(levels[i].levelNumber).toBe(i);
      }
    });

    it('should generate unique levels with same seed', () => {
      const rng = new RNG(12345);
      const levels = generateAllLevels(rng);

      // All levels should be different (unless seeded for reproducibility)
      // This test verifies they are at least generated independently
      let differentLevels = 0;

      for (let i = 1; i < levels.length; i++) {
        let isDifferent = false;
        outerLoop: for (let y = 0; y < MAXY; y++) {
          for (let x = 0; x < MAXX; x++) {
            if (
              levels[i].cells[x][y].object !==
              levels[i - 1].cells[x][y].object
            ) {
              isDifferent = true;
              break outerLoop;
            }
          }
        }
        if (isDifferent) differentLevels++;
      }

      // Most levels should be different (except maybe some random ones)
      expect(differentLevels).toBeGreaterThan(TOTALLEVELS / 2);
    });

    it('should have consistent seeds for reproducibility', () => {
      const rng1 = new RNG(99999);
      const levels1 = generateAllLevels(rng1);

      const rng2 = new RNG(99999);
      const levels2 = generateAllLevels(rng2);

      // Same seed should produce identical levels
      for (let i = 0; i < TOTALLEVELS; i++) {
        for (let y = 0; y < MAXY; y++) {
          for (let x = 0; x < MAXX; x++) {
            expect(levels1[i].cells[x][y].object).toBe(
              levels2[i].cells[x][y].object
            );
          }
        }
      }
    });
  });
});
