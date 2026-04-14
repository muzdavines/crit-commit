/**
 * ASCII dungeon level renderer
 * Converts game state into a 2D array of ASCII characters suitable for terminal display.
 */

import { Level, Cell, MAXX, MAXY, ObjectType, MonsterInstance } from '../engine/types.js';
import { MONSTERS, getMonsterByType } from '../data/monsters.js';

/** Party member position for multi-player rendering */
export interface PartyRenderPos {
  x: number;
  y: number;
  char: string; // '@', '2', '3' etc.
  alive: boolean;
}

/**
 * Render a dungeon level as ASCII art
 * Returns MAXY lines of MAXX characters each
 *
 * @param level The dungeon level to render
 * @param playerX Primary player X position
 * @param playerY Primary player Y position
 * @param fogOfWar If true, only render cells marked as known
 * @param partyPositions Optional array of party member positions for multi-player rendering
 * @returns Array of MAXY strings, each MAXX chars wide
 */
export function renderLevel(
  level: Level,
  playerX: number,
  playerY: number,
  fogOfWar: boolean = true,
  partyPositions?: PartyRenderPos[],
): string[] {
  const lines: string[] = [];

  // Build a lookup map for party positions
  const partyMap = new Map<string, string>();
  if (partyPositions && partyPositions.length > 0) {
    for (const pp of partyPositions) {
      if (pp.alive) {
        partyMap.set(`${pp.x},${pp.y}`, pp.char);
      }
    }
  } else {
    // Solo mode — just the primary player
    partyMap.set(`${playerX},${playerY}`, '@');
  }

  for (let y = 0; y < MAXY; y++) {
    let line = '';
    for (let x = 0; x < MAXX; x++) {
      const cell = level.cells[x][y];

      // If fog of war is on and cell not known, render as space
      if (fogOfWar && !cell.known) {
        line += ' ';
        continue;
      }

      // Check for party member at this position
      const partyChar = partyMap.get(`${x},${y}`);
      if (partyChar) {
        line += partyChar;
        continue;
      }

      // Check for monster on this cell
      if (cell.monster !== null) {
        line += getMonsterChar(cell.monster);
        continue;
      }

      // Check for item on this cell
      if (cell.item !== null) {
        line += getItemChar(cell.item.type);
        continue;
      }

      // Render terrain/object
      line += getObjectChar(cell.object);
    }
    lines.push(line);
  }

  return lines;
}

/**
 * Get the character representation for an object/terrain type
 */
function getObjectChar(objectType: ObjectType): string {
  switch (objectType) {
    case ObjectType.OWALL:
      return '#';
    case ObjectType.OFLOOR:
      return '.';
    case ObjectType.OSTAIRSUP:
      return '<';
    case ObjectType.OSTAIRSDOWN:
      return '>';
    case ObjectType.OELEVATORUP:
      return '<';
    case ObjectType.OELEVATORDOWN:
      return '>';
    case ObjectType.OCLOSEDDOOR:
      return '+';
    case ObjectType.OOPENDOOR:
      return '-';
    case ObjectType.OALTAR:
      return '_';
    case ObjectType.OFOUNTAIN:
      return '{';
    case ObjectType.ODEADFOUNTAIN:
      return '{';
    case ObjectType.OTHRONE:
      return '\\';
    case ObjectType.ODEADTHRONE:
      return '\\';
    case ObjectType.OTHRONE2:
      return '\\';
    case ObjectType.OPIT:
      return 'O';
    case ObjectType.OTRAPARROW:
    case ObjectType.OTRAPARROWIV:
    case ObjectType.ODARTRAP:
    case ObjectType.OIVDARTRAP:
    case ObjectType.OTRAPDOOR:
    case ObjectType.OIVTRAPDOOR:
    case ObjectType.OIVTELETRAP:
    case ObjectType.OTELEPORTER:
      return '^';
    case ObjectType.OPUDDLE:
      return '~';
    case ObjectType.OORB:
      return 'O';
    case ObjectType.OENTRANCE:
      return '@';
    case ObjectType.OHOME:
      return '@';
    case ObjectType.ODNDSTORE:
      return 'S';
    case ObjectType.OBANK:
    case ObjectType.OBANK2:
      return 'B';
    case ObjectType.OSCHOOL:
      return 'S';
    case ObjectType.OMIRROR:
      return 'M';
    case ObjectType.OSTATUE:
      return 'T';
    case ObjectType.OTRADEPOST:
      return 'T';
    case ObjectType.OLRS:
      return 'L';
    case ObjectType.OANNIHILATION:
      return '@';
    case ObjectType.OSHRINE:
      return '&';
    default:
      return '.';
  }
}

/**
 * Get the character representation for a monster
 */
function getMonsterChar(monster: MonsterInstance): string {
  const def = monster.def;
  const name = def.name.toLowerCase();

  // Dragons
  if (name.includes('dragon')) return 'D';

  // Use first letter of name, with special cases
  const firstChar = name[0].toUpperCase();

  // Special characters for specific monsters
  if (name.includes('demon') || name.includes('prince')) return '&';
  if (name.includes('wraith')) return 'W';
  if (name.includes('vampire')) return 'V';
  if (name.includes('worm')) return 'W';
  if (name.includes('eye')) return 'E';
  if (name.includes('elf')) return 'E';
  if (name.includes('nymph')) return 'N';

  return firstChar;
}

/**
 * Get the character representation for an item
 */
function getItemChar(itemType: ObjectType): string {
  switch (itemType) {
    // Armor
    case ObjectType.OPLATE:
    case ObjectType.OCHAIN:
    case ObjectType.OLEATHER:
    case ObjectType.OSTUDLEATHER:
    case ObjectType.OSPLINT:
    case ObjectType.OPLATEARMOR:
    case ObjectType.OSSPLATE:
    case ObjectType.OSHIELD:
    case ObjectType.OELVENCHAIN:
      return ']';

    // Weapons
    case ObjectType.OSWORDofSLASHING:
    case ObjectType.OHAMMER:
    case ObjectType.OSWORD:
    case ObjectType.O2SWORD:
    case ObjectType.OSPEAR:
    case ObjectType.ODAGGER:
    case ObjectType.OLONGSWORD:
    case ObjectType.OBATTLEAXE:
    case ObjectType.OHSWORD:
    case ObjectType.OLANCE:
    case ObjectType.OVORPAL:
    case ObjectType.OSLAYER:
      return ')';

    // Rings
    case ObjectType.ORINGOFEXTRA:
    case ObjectType.OREGENRING:
    case ObjectType.OPROTRING:
    case ObjectType.OENERGYRING:
    case ObjectType.ODEXRING:
    case ObjectType.OSTRRING:
    case ObjectType.OCLEVERRING:
    case ObjectType.ODAMRING:
    case ObjectType.ORING:
      return '=';

    // Potions
    case ObjectType.OPOTION:
      return '!';

    // Scrolls
    case ObjectType.OSCROLL:
      return '?';

    // Books
    case ObjectType.OBOOK:
      return '+';

    // Gems
    case ObjectType.ODIAMOND:
    case ObjectType.ORUBY:
    case ObjectType.OEMERALD:
    case ObjectType.OSAPPHIRE:
      return '*';

    // Gold
    case ObjectType.OGOLDPILE:
    case ObjectType.OMAXGOLD:
    case ObjectType.OKGOLD:
    case ObjectType.ODGOLD:
      return '$';

    // Special items
    case ObjectType.OLARNEYE:
      return '!';

    // Artifacts
    case ObjectType.OORBOFDRAGON:
    case ObjectType.OSPIRITSCARAB:
    case ObjectType.OCUBEofUNDEAD:
    case ObjectType.ONOTHEFT:
    case ObjectType.OBRASSLAMP:
    case ObjectType.OHANDofFEAR:
    case ObjectType.OSPHTAILSMAN:
    case ObjectType.OWWAND:
    case ObjectType.OPSTAFF:
      return '*';

    // Chest
    case ObjectType.OCHEST:
      return '%';

    // Cookie
    case ObjectType.OCOOKIE:
      return '~';

    // Urn
    case ObjectType.OURN:
      return 'U';

    // Amulet
    case ObjectType.OAMULET:
      return '*';

    // Belt
    case ObjectType.OBELT:
      return '=';

    default:
      return '.';
  }
}
