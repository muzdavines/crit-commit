/**
 * Caverns of Larn - Dungeon Generation Engine
 * Ported from create.c - maze generation, room creation, object/monster placement
 */

import { RNG } from './rng.js';
import {
  Cell,
  Level,
  ObjectType,
  MonsterType,
  MonsterDef,
  MonsterInstance,
  ItemInstance,
  MAXX,
  MAXY,
  MAXLEVEL,
  MAXVLEVEL,
  TOTALLEVELS,
  MAXMONST,
  MAXDEMON,
} from './types.js';
import { MONSTERS } from '../data/monsters.js';
import { getRandomPotion, getRandomScroll } from '../data/items.js';

// ============================================================================
// MAZE GENERATION
// ============================================================================

/**
 * Recursive maze carving algorithm (eat() from create.c)
 * Starts with a grid full of walls and recursively carves passages
 * by removing walls 2 cells at a time in random cardinal directions.
 */
function eat(grid: ObjectType[][], x: number, y: number, rng: RNG): void {
  let dir = rng.rnd(4); // random direction 1-4
  let tries = 2; // try 2 directions before backtracking

  while (tries > 0) {
    switch (dir) {
      case 1: // west
        if (x <= 2) break;
        if (grid[x - 1][y] !== ObjectType.OWALL || grid[x - 2][y] !== ObjectType.OWALL) break;
        grid[x - 1][y] = ObjectType.OFLOOR;
        grid[x - 2][y] = ObjectType.OFLOOR;
        eat(grid, x - 2, y, rng);
        break;

      case 2: // east
        if (x >= MAXX - 3) break;
        if (grid[x + 1][y] !== ObjectType.OWALL || grid[x + 2][y] !== ObjectType.OWALL) break;
        grid[x + 1][y] = ObjectType.OFLOOR;
        grid[x + 2][y] = ObjectType.OFLOOR;
        eat(grid, x + 2, y, rng);
        break;

      case 3: // south
        if (y <= 2) break;
        if (grid[x][y - 1] !== ObjectType.OWALL || grid[x][y - 2] !== ObjectType.OWALL) break;
        grid[x][y - 1] = ObjectType.OFLOOR;
        grid[x][y - 2] = ObjectType.OFLOOR;
        eat(grid, x, y - 2, rng);
        break;

      case 4: // north
        if (y >= MAXY - 3) break;
        if (grid[x][y + 1] !== ObjectType.OWALL || grid[x][y + 2] !== ObjectType.OWALL) break;
        grid[x][y + 1] = ObjectType.OFLOOR;
        grid[x][y + 2] = ObjectType.OFLOOR;
        eat(grid, x, y + 2, rng);
        break;
    }

    dir++;
    if (dir > 4) {
      dir = 1;
      tries--;
    }
  }
}

/**
 * Create open rooms in the dungeon
 */
function createOpenRooms(grid: ObjectType[][], levelNumber: number, rng: RNG): void {
  // Don't create rooms on level 10 (MAXLEVEL - 1)
  if (levelNumber === MAXLEVEL - 1) return;

  const roomCount = rng.rnd(3) + 3; // 3-5 rooms

  for (let room = 0; room < roomCount; room++) {
    const roomHeight = rng.rnd(2) + 2; // 2-3 height
    const roomTopBound = roomHeight - rng.rnd(2);
    const roomBottomBound = roomHeight + rng.rnd(2);

    let roomLeft: number;
    let roomRight: number;
    let roomWidth: number;

    if (levelNumber < MAXLEVEL) {
      roomWidth = rng.rnd(12) + 5; // 5-16 width
      const roomX = rng.rnd(44) + 5; // 5-48
      roomLeft = roomX - rng.rnd(4);
      roomRight = roomX + rng.rnd(12) + 3;
    } else {
      roomWidth = rng.rnd(2) + 3; // 3-4 width (volcano is tighter)
      const roomX = rng.rnd(60) + 3; // 3-62
      roomLeft = roomX - rng.rnd(2);
      roomRight = roomX + rng.rnd(2);
    }

    // Clear out the room area
    for (let y = Math.max(0, roomTopBound - 1); y < Math.min(MAXY, roomBottomBound + 2); y++) {
      for (let x = Math.max(0, roomLeft); x < Math.min(MAXX, roomRight); x++) {
        grid[x][y] = ObjectType.OFLOOR;
      }
    }
  }
}

/**
 * Create a horizontal corridor across the level
 */
function createMainCorridor(grid: ObjectType[][], levelNumber: number, rng: RNG): void {
  // Don't create corridor on level 10
  if (levelNumber === MAXLEVEL - 1) return;

  const corridorY = rng.rnd(MAXY - 2);
  for (let x = 1; x < MAXX - 1; x++) {
    grid[x][corridorY] = ObjectType.OFLOOR;
  }
}

/**
 * Initialize maze grid for a given level
 */
function makeMazeGrid(levelNumber: number, rng: RNG): ObjectType[][] {
  const grid: ObjectType[][] = Array(MAXX)
    .fill(null)
    .map(() => Array(MAXY).fill(ObjectType.OWALL));

  // Level 0 is the town - start empty
  if (levelNumber === 0) {
    for (let y = 0; y < MAXY; y++) {
      for (let x = 0; x < MAXX; x++) {
        grid[x][y] = ObjectType.OFLOOR;
      }
    }
    return grid;
  }

  // Carve the main maze passage
  eat(grid, 1, 1, rng);

  // Create open rooms
  createOpenRooms(grid, levelNumber, rng);

  // Create main corridor
  createMainCorridor(grid, levelNumber, rng);

  // Special entrance for level 1
  if (levelNumber === 1) {
    grid[33][MAXY - 1] = ObjectType.OENTRANCE;
  }

  return grid;
}

// ============================================================================
// TREASURE ROOMS
// ============================================================================

/**
 * Create treasure room at a given location
 */
function createTreasureRoom(
  grid: ObjectType[][],
  levelNumber: number,
  tx: number,
  ty: number,
  xsize: number,
  ysize: number,
  doorGlyph: number,
  rng: RNG
): void {
  // Clear the area around the room
  for (let y = Math.max(0, ty - 1); y <= Math.min(MAXY - 1, ty + ysize); y++) {
    for (let x = Math.max(0, tx - 1); x <= Math.min(MAXX - 1, tx + xsize); x++) {
      grid[x][y] = ObjectType.OFLOOR;
    }
  }

  // Put in walls
  for (let y = ty; y < ty + ysize && y < MAXY; y++) {
    for (let x = tx; x < tx + xsize && x < MAXX; x++) {
      grid[x][y] = ObjectType.OWALL;
    }
  }

  // Clear interior
  for (let y = ty + 1; y < ty + ysize - 1 && y < MAXY; y++) {
    for (let x = tx + 1; x < tx + xsize - 1 && x < MAXX; x++) {
      grid[x][y] = ObjectType.OFLOOR;
    }
  }

  // Place door on one wall
  const doorSide = rng.rnd(2);
  let doorX: number;
  let doorY: number;

  if (doorSide === 1) {
    // Door on horizontal wall
    doorX = tx + rng.rnd0(xsize);
    doorY = ty + (ysize - 1) * rng.rnd0(2);
  } else {
    // Door on vertical wall
    doorX = tx + (xsize - 1) * rng.rnd0(2);
    doorY = ty + rng.rnd0(ysize);
  }

  if (doorX >= 0 && doorX < MAXX && doorY >= 0 && doorY < MAXY) {
    grid[doorX][doorY] = ObjectType.OCLOSEDDOOR;
  }
}

/**
 * Generate treasure rooms for a level
 */
function generateTreasureRooms(grid: ObjectType[][], levelNumber: number, rng: RNG): void {
  // Treasure rooms on level 10 and level 13, or 50% chance on other levels
  const shouldHaveTreasure =
    levelNumber === MAXLEVEL - 1 ||
    levelNumber === MAXLEVEL + MAXVLEVEL - 1 ||
    rng.rnd(10) === 5;

  if (!shouldHaveTreasure) return;

  for (let tx = 1 + rng.rnd(10); tx < MAXX - 10; tx += 10) {
    const xsize = rng.rnd(6) + 3; // 3-8
    const ysize = rng.rnd(3) + 3; // 3-5

    let roomX = tx;
    let roomY = rng.rnd(MAXY - 9) + 1;

    // Special rooms on level 10 and 13 get repositioned
    if (levelNumber === MAXLEVEL - 1 || levelNumber === MAXLEVEL + MAXVLEVEL - 1) {
      roomX = tx + rng.rnd(MAXX - 24);
    }

    const doorGlyph = rng.rnd(3) + 6;
    createTreasureRoom(grid, levelNumber, roomX, roomY, xsize, ysize, doorGlyph, rng);
  }
}

// ============================================================================
// OBJECT PLACEMENT
// ============================================================================

/**
 * Place an object in a random empty location using random walk
 */
function placeObject(
  grid: ObjectType[][],
  objectGrid: { object: ObjectType; objectArg: number }[][],
  what: ObjectType,
  arg: number = 0,
  rng: RNG
): void {
  let x = rng.rnd(MAXX - 2);
  let y = rng.rnd(MAXY - 2);
  let attempts = 0;
  const maxAttempts = 1000; // Prevent infinite loops

  while (objectGrid[x][y].object !== ObjectType.OFLOOR && attempts < maxAttempts) {
    x += rng.rnd(3) - 2; // -1, 0, or 1
    y += rng.rnd(3) - 2;

    // Clamp to map boundaries
    if (x > MAXX - 2) x = 1;
    if (x < 1) x = MAXX - 2;
    if (y > MAXY - 2) y = 1;
    if (y < 1) y = MAXY - 2;

    attempts++;
  }

  if (attempts < maxAttempts) {
    objectGrid[x][y].object = what;
    objectGrid[x][y].objectArg = arg;
  }
}

/**
 * Place multiple objects of the same type
 */
function placeObjects(
  grid: ObjectType[][],
  objectGrid: { object: ObjectType; objectArg: number }[][],
  count: number,
  what: ObjectType,
  arg: number | (() => number),
  rng: RNG
): void {
  for (let i = 0; i < count; i++) {
    const actualArg = typeof arg === 'function' ? arg() : arg;
    placeObject(grid, objectGrid, what, actualArg, rng);
  }
}

/**
 * Probabilistic object placement
 */
function placeProbabilisticObject(
  grid: ObjectType[][],
  objectGrid: { object: ObjectType; objectArg: number }[][],
  chance: number,
  what: ObjectType,
  arg: number | (() => number),
  rng: RNG
): void {
  if (rng.rnd(151) < chance) {
    const actualArg = typeof arg === 'function' ? arg() : arg;
    placeObject(grid, objectGrid, what, actualArg, rng);
  }
}

/**
 * Get monster type appropriate for a given level
 */
function getMonsterForLevel(levelNumber: number, rng: RNG): MonsterType {
  // Determine level range of monsters to pick from
  let minMonster = 1;
  let maxMonster = MAXMONST;

  if (levelNumber <= 1) {
    maxMonster = 5; // BAT through KOBOLD
  } else if (levelNumber <= 2) {
    maxMonster = 11; // through ANT
  } else if (levelNumber <= 3) {
    maxMonster = 17; // through ZOMBIE
  } else if (levelNumber <= 4) {
    maxMonster = 22; // through CENTAUR
  } else if (levelNumber <= 5) {
    maxMonster = 27; // through CUBE
  } else if (levelNumber <= 6) {
    maxMonster = 33; // through FORVALAKA
  } else if (levelNumber <= 7) {
    maxMonster = 39; // through INVISIBLESTALKER
  } else if (levelNumber <= 8) {
    maxMonster = 44; // through UMBERHULK
  } else if (levelNumber <= 9) {
    maxMonster = 51; // through XVART
  } else if (levelNumber <= 10) {
    maxMonster = MAXMONST; // through REDDRAGON (56)
  }

  // Demon lords on level 10 and 13
  if (levelNumber === MAXLEVEL - 1 || levelNumber === MAXLEVEL + MAXVLEVEL - 1) {
    minMonster = MAXMONST + 1;
    maxMonster = MAXMONST + MAXDEMON;
  }

  const range = maxMonster - minMonster + 1;
  return (minMonster + rng.rnd0(range)) as MonsterType;
}

/**
 * Place monsters on a level
 */
function placeMonsters(
  monsters: (MonsterInstance | null)[][],
  grid: ObjectType[][],
  levelNumber: number,
  rng: RNG
): void {
  // Determine number of monsters for this level
  let monsterCount: number;
  if (levelNumber === 0) {
    monsterCount = 0; // No monsters in town
  } else {
    monsterCount = rng.rnd(12) + 2 + (levelNumber >> 1);
  }

  let placed = 0;
  let attempts = 0;
  const maxAttempts = monsterCount * 10; // Safety valve

  while (placed < monsterCount && attempts < maxAttempts) {
    attempts++;

    const x = rng.rnd(MAXX - 2);
    const y = rng.rnd(MAXY - 2);

    // Check if position is valid (no wall, no other monster)
    if (grid[x][y] !== ObjectType.OWALL && !monsters[x][y]) {
      const monsterType = getMonsterForLevel(levelNumber, rng);
      const monsterDef = MONSTERS[monsterType];

      if (monsterDef) {
        monsters[x][y] = {
          def: monsterDef,
          hp: monsterDef.hitpoints,
          x,
          y,
          awake: false,
        };
        placed++;
      }
    }
  }
}

// ============================================================================
// LEVEL GENERATION
// ============================================================================

/**
 * Generate a complete level
 */
export function generateLevel(levelNumber: number, rng: RNG): Level {
  // Create base maze
  const grid = makeMazeGrid(levelNumber, rng);

  // Create treasure rooms for levels > 1
  if (levelNumber > 1) {
    generateTreasureRooms(grid, levelNumber, rng);
  }

  // Initialize cell grid
  const cells: Cell[][] = Array(MAXX)
    .fill(null)
    .map(() =>
      Array(MAXY)
        .fill(null)
        .map(() => ({
          object: ObjectType.OFLOOR,
          objectArg: 0,
          monster: null,
          item: null,
          known: false,
        }))
    );

  // Copy maze to cells and initialize object grid
  const objectGrid: { object: ObjectType; objectArg: number }[][] = Array(MAXX)
    .fill(null)
    .map(() =>
      Array(MAXY)
        .fill(null)
        .map(() => ({
          object: grid[0][0],
          objectArg: 0,
        }))
    );

  for (let y = 0; y < MAXY; y++) {
    for (let x = 0; x < MAXX; x++) {
      cells[x][y].object = grid[x][y];
      objectGrid[x][y].object = grid[x][y];
    }
  }

  // Place objects based on level
  if (levelNumber === 0) {
    // Town level - place buildings
    placeObject(grid, objectGrid, ObjectType.OENTRANCE, 0, rng);
    placeObject(grid, objectGrid, ObjectType.ODNDSTORE, 0, rng);
    placeObject(grid, objectGrid, ObjectType.OSCHOOL, 0, rng);
    placeObject(grid, objectGrid, ObjectType.OBANK, 0, rng);
    placeObject(grid, objectGrid, ObjectType.OVOLDOWN, 0, rng);
    placeObject(grid, objectGrid, ObjectType.OHOME, 0, rng);
    placeObject(grid, objectGrid, ObjectType.OTRADEPOST, 0, rng);
    placeObject(grid, objectGrid, ObjectType.OLRS, 0, rng);
  } else {
    // Dungeon levels

    // Stairs
    if (levelNumber !== MAXLEVEL - 1 && levelNumber !== MAXLEVEL + MAXVLEVEL - 1) {
      placeObject(grid, objectGrid, ObjectType.OSTAIRSDOWN, 0, rng);
    }
    if (levelNumber > 1 && levelNumber !== MAXLEVEL) {
      placeObject(grid, objectGrid, ObjectType.OSTAIRSUP, 0, rng);
    }
    if (levelNumber === MAXLEVEL) {
      placeObject(grid, objectGrid, ObjectType.OVOLUP, 0, rng);
    }

    // Books
    placeObjects(grid, objectGrid, rng.rnd0(3), ObjectType.OBOOK, 0, rng);

    // Interactive objects
    placeObjects(grid, objectGrid, rng.rnd0(3), ObjectType.OALTAR, 0, rng);
    placeObjects(grid, objectGrid, rng.rnd0(3), ObjectType.OSTATUE, 0, rng);
    placeObjects(grid, objectGrid, rng.rnd0(3), ObjectType.OPIT, 0, rng);
    placeObjects(grid, objectGrid, rng.rnd0(3), ObjectType.OFOUNTAIN, 0, rng);
    placeObjects(grid, objectGrid, rng.rnd0(3) - 1, ObjectType.OTELEPORTER, 0, rng);
    placeObjects(grid, objectGrid, rng.rnd0(2), ObjectType.OTHRONE, 0, rng);
    placeObjects(grid, objectGrid, rng.rnd0(2), ObjectType.OMIRROR, 0, rng);
    placeObjects(grid, objectGrid, rng.rnd0(2), ObjectType.OTRAPARROW, 0, rng);
    placeObjects(grid, objectGrid, rng.rnd0(3) - 1, ObjectType.ODARTRAP, 0, rng);
    placeObjects(grid, objectGrid, rng.rnd0(3), ObjectType.OCOOKIE, 0, rng);

    // Dungeon shrines — grant temporary run buffs (2-3 per floor)
    placeObjects(grid, objectGrid, rng.rnd(2) + 2, ObjectType.OSHRINE, 0, rng);

    // Chests
    if (levelNumber === 1) {
      placeObjects(grid, objectGrid, 1, ObjectType.OCHEST, levelNumber, rng);
    } else {
      placeObjects(grid, objectGrid, rng.rnd0(2), ObjectType.OCHEST, levelNumber, rng);
    }

    // Trap doors
    if (levelNumber !== MAXLEVEL - 1 && levelNumber !== MAXLEVEL + MAXVLEVEL - 1) {
      placeObjects(grid, objectGrid, rng.rnd0(2), ObjectType.OTRAPDOOR, 0, rng);
    }

    // Gems
    if (levelNumber <= 10) {
      placeObjects(
        grid,
        objectGrid,
        rng.rnd0(2),
        ObjectType.ODIAMOND,
        () => rng.rnd(10 * levelNumber + 1) + 10,
        rng
      );
      placeObjects(
        grid,
        objectGrid,
        rng.rnd0(2),
        ObjectType.ORUBY,
        () => rng.rnd(6 * levelNumber + 1) + 6,
        rng
      );
      placeObjects(
        grid,
        objectGrid,
        rng.rnd0(2),
        ObjectType.OEMERALD,
        () => rng.rnd(4 * levelNumber + 1) + 4,
        rng
      );
      placeObjects(
        grid,
        objectGrid,
        rng.rnd0(2),
        ObjectType.OSAPPHIRE,
        () => rng.rnd(3 * levelNumber + 1) + 2,
        rng
      );
    }

    // Potions
    for (let i = 0; i < rng.rnd(5) + 3; i++) {
      placeObject(grid, objectGrid, ObjectType.OPOTION, getRandomPotion(rng), rng);
    }

    // Scrolls
    for (let i = 0; i < rng.rnd(5) + 3; i++) {
      placeObject(grid, objectGrid, ObjectType.OSCROLL, getRandomScroll(rng), rng);
    }

    // Gold piles
    for (let i = 0; i < rng.rnd(12) + 11; i++) {
      const goldAmount = 12 * rng.rnd(levelNumber + 1) + (levelNumber << 3) + 10;
      placeObject(grid, objectGrid, ObjectType.OGOLDPILE, goldAmount, rng);
    }

    // Special level items
    if (levelNumber === MAXLEVEL) {
      placeObject(grid, objectGrid, ObjectType.OBANK2, 0, rng);
    }

    if (levelNumber === MAXLEVEL - 1) {
      // Level 10: Eye of Larn with demon lord
      placeObject(grid, objectGrid, ObjectType.OLARNEYE, 0, rng);
    }

    if (levelNumber === MAXLEVEL + MAXVLEVEL - 1) {
      // Level 13: Cure potion with demon prince
      placeObject(grid, objectGrid, ObjectType.OPOTION, 21, rng); // 21 = cure potion
    }

    // Weapons and armor (probabilistic)
    placeProbabilisticObject(grid, objectGrid, 2, ObjectType.ORING, 0, rng);
    placeProbabilisticObject(grid, objectGrid, 1, ObjectType.OSTUDLEATHER, 0, rng);
    placeProbabilisticObject(grid, objectGrid, 3, ObjectType.OSPLINT, 0, rng);
    placeProbabilisticObject(grid, objectGrid, 5, ObjectType.OSHIELD, () => rng.rnd0(3), rng);
    placeProbabilisticObject(grid, objectGrid, 2, ObjectType.OBATTLEAXE, () => rng.rnd0(3), rng);
    placeProbabilisticObject(grid, objectGrid, 5, ObjectType.OLONGSWORD, () => rng.rnd0(3), rng);
    placeProbabilisticObject(grid, objectGrid, 4, ObjectType.OREGENRING, () => rng.rnd0(3), rng);
    placeProbabilisticObject(grid, objectGrid, 1, ObjectType.OPROTRING, () => rng.rnd0(3), rng);
    placeProbabilisticObject(grid, objectGrid, 2, ObjectType.OSTRRING, () => 1 + rng.rnd(3), rng);
    placeProbabilisticObject(grid, objectGrid, 7, ObjectType.OSPEAR, () => rng.rnd(5), rng);

    // Quest items
    placeProbabilisticObject(grid, objectGrid, 3, ObjectType.OORBOFDRAGON, 0, rng);
    placeProbabilisticObject(grid, objectGrid, 4, ObjectType.OSPIRITSCARAB, 0, rng);
    placeProbabilisticObject(grid, objectGrid, 4, ObjectType.OCUBEofUNDEAD, 0, rng);
    placeProbabilisticObject(grid, objectGrid, 2, ObjectType.ORINGOFEXTRA, 0, rng);
    placeProbabilisticObject(grid, objectGrid, 3, ObjectType.ONOTHEFT, 0, rng);
    placeProbabilisticObject(grid, objectGrid, 2, ObjectType.OSWORDofSLASHING, 0, rng);

    // Legendary items
    if (levelNumber > 3) {
      placeProbabilisticObject(grid, objectGrid, 3, ObjectType.OSWORD, 3, rng);
      placeProbabilisticObject(grid, objectGrid, 5, ObjectType.O2SWORD, () => rng.rnd(4), rng);
      placeProbabilisticObject(grid, objectGrid, 5, ObjectType.OHSWORD, () => rng.rnd(4), rng);
      placeProbabilisticObject(grid, objectGrid, 3, ObjectType.OBELT, 4, rng);
      placeProbabilisticObject(grid, objectGrid, 3, ObjectType.OENERGYRING, 3, rng);
      placeProbabilisticObject(grid, objectGrid, 4, ObjectType.OPLATE, 5, rng);
      placeProbabilisticObject(grid, objectGrid, 3, ObjectType.OCLEVERRING, () => 1 + rng.rnd(2), rng);
    }
  }

  // Copy object grid to cells
  for (let y = 0; y < MAXY; y++) {
    for (let x = 0; x < MAXX; x++) {
      cells[x][y].object = objectGrid[x][y].object;
      cells[x][y].objectArg = objectGrid[x][y].objectArg;
    }
  }

  // Initialize monster grid
  const monsters: (MonsterInstance | null)[][] = Array(MAXX)
    .fill(null)
    .map(() => Array(MAXY).fill(null));

  // Place monsters
  placeMonsters(monsters, grid, levelNumber, rng);

  // Apply monsters to cells
  for (let y = 0; y < MAXY; y++) {
    for (let x = 0; x < MAXX; x++) {
      cells[x][y].monster = monsters[x][y];
    }
  }

  // Convert pickup-able objects into cell.item instances
  // Items live on the item layer; the terrain underneath becomes floor
  for (let x = 0; x < MAXX; x++) {
    for (let y = 0; y < MAXY; y++) {
      const cell = cells[x][y];
      if (isPickupableObject(cell.object)) {
        cell.item = { type: cell.object, enchantment: cell.objectArg };
        cell.object = ObjectType.OFLOOR;
        cell.objectArg = 0;
      }
    }
  }

  // Set initial visibility for town
  if (levelNumber === 0) {
    for (let y = 0; y < MAXY; y++) {
      for (let x = 0; x < MAXX; x++) {
        cells[x][y].known = true;
      }
    }
  }

  return {
    cells,
    levelNumber,
    visited: false,
    seed: rng.getState(),
  };
}

/**
 * Check if an object type is a pickup-able item (weapons, armor, rings,
 * potions, scrolls, gems, gold, artifacts, etc.)
 * These get converted from cell.object to cell.item during generation.
 */
function isPickupableObject(obj: ObjectType): boolean {
  switch (obj) {
    // Weapons
    case ObjectType.ODAGGER:
    case ObjectType.OSPEAR:
    case ObjectType.OBATTLEAXE:
    case ObjectType.OLONGSWORD:
    case ObjectType.O2SWORD:
    case ObjectType.OSWORD:
    case ObjectType.OSWORDofSLASHING:
    case ObjectType.OHAMMER:
    case ObjectType.OLANCE:
    case ObjectType.OHSWORD:
    case ObjectType.OVORPAL:
    case ObjectType.OSLAYER:

    // Armor
    case ObjectType.OLEATHER:
    case ObjectType.OSTUDLEATHER:
    case ObjectType.ORING: // ring mail
    case ObjectType.OCHAIN:
    case ObjectType.OSPLINT:
    case ObjectType.OPLATE:
    case ObjectType.OPLATEARMOR:
    case ObjectType.OSSPLATE:
    case ObjectType.OSHIELD:
    case ObjectType.OELVENCHAIN:

    // Rings
    case ObjectType.OPROTRING:
    case ObjectType.OSTRRING:
    case ObjectType.ODEXRING:
    case ObjectType.OCLEVERRING:
    case ObjectType.OENERGYRING:
    case ObjectType.ODAMRING:
    case ObjectType.OREGENRING:
    case ObjectType.ORINGOFEXTRA:

    // Consumables
    case ObjectType.OPOTION:
    case ObjectType.OSCROLL:

    // Gold
    case ObjectType.OGOLDPILE:
    case ObjectType.OMAXGOLD:
    case ObjectType.OKGOLD:
    case ObjectType.ODGOLD:

    // Gems
    case ObjectType.ODIAMOND:
    case ObjectType.ORUBY:
    case ObjectType.OEMERALD:
    case ObjectType.OSAPPHIRE:

    // Quest items and artifacts
    case ObjectType.OLARNEYE:
    case ObjectType.OORBOFDRAGON:
    case ObjectType.OSPIRITSCARAB:
    case ObjectType.OCUBEofUNDEAD:
    case ObjectType.ONOTHEFT:
    case ObjectType.OBRASSLAMP:
    case ObjectType.OHANDofFEAR:
    case ObjectType.OSPHTAILSMAN:
    case ObjectType.OWWAND:
    case ObjectType.OPSTAFF:
    case ObjectType.OAMULET:
    case ObjectType.OBELT:

    // Chests
    case ObjectType.OCHEST:
      return true;

    default:
      return false;
  }
}

/**
 * Generate all 14 levels (0-13)
 */
export function generateAllLevels(rng: RNG): Level[] {
  const levels: Level[] = [];

  for (let i = 0; i < TOTALLEVELS; i++) {
    levels.push(generateLevel(i, rng));
  }

  return levels;
}
