/**
 * Caverns of Larn - Item Data
 * Ported from store.c, object.c, moreobj.c, and data.c
 *
 * All weapons, armor, rings, potions, scrolls, artifacts, and gems
 */

// Object type constants from larncons.h
export const OLEATHER = 25;
export const OSTUDLEATHER = 61;
export const ORING = 60;
export const OCHAIN = 24;
export const OSPLINT = 62;
export const OPLATE = 23;
export const OPLATEARMOR = 63;
export const OSSPLATE = 64;
export const OSHIELD = 68;
export const OELVENCHAIN = 92;

export const ODAGGER = 31;
export const OSPEAR = 30;
export const OBATTLEAXE = 57;
export const OLONGSWORD = 58;
export const O2SWORD = 29;
export const OSWORD = 28;
export const OSWORDofSLASHING = 26;
export const OHAMMER = 27;
export const OLANCE = 65;
export const OVORPAL = 90;
export const OSLAYER = 91;

export const OPROTRING = 34;
export const OSTRRING = 37;
export const ODEXRING = 36;
export const OCLEVERRING = 38;
export const OENERGYRING = 35;
export const ODAMRING = 39;
export const OREGENRING = 33;
export const ORINGOFEXTRA = 32;

export const OBELT = 40;
export const OAMULET = 45;

export const OPOTION = 42;
export const OSCROLL = 41;

export const OORBOFDRAGON = 46;
export const OSPIRITSCARAB = 47;
export const OCUBEofUNDEAD = 48;
export const ONOTHEFT = 49;

export const ODIAMOND = 50;
export const ORUBY = 51;
export const OEMERALD = 52;
export const OSAPPHIRE = 53;

export const OBOOK = 43;
export const OCHEST = 44;
export const OCOOKIE = 83;

// Item data interfaces
export interface ArmorDef {
  objectId: number;
  name: string;
  armorBonus: number; // AC improvement (lower is better)
  baseValue: number; // gold
}

export interface WeaponDef {
  objectId: number;
  name: string;
  wclass: number; // damage class
  baseValue: number; // gold
}

export interface RingDef {
  objectId: number;
  name: string;
  effect: string; // effect type or stat affected
  bonus: number; // typical bonus provided
  baseValue: number; // gold
}

export interface PotionDef {
  index: number;
  objectId: number;
  name: string;
  effect: string;
  baseValue: number; // gold
}

export interface ScrollDef {
  index: number;
  objectId: number;
  name: string;
  effect: string;
  baseValue: number; // gold
}

export interface ArtifactDef {
  objectId: number;
  name: string;
  effect: string;
  baseValue: number;
}

export interface GemDef {
  objectId: number;
  name: string;
  minValue: number;
  maxValue: number;
}

// Armor data from dnd_item[] and objectname[]
export const ARMOR: ArmorDef[] = [
  { objectId: OLEATHER, name: "leather armor", armorBonus: 2, baseValue: 2 },
  { objectId: OSTUDLEATHER, name: "studded leather armor", armorBonus: 3, baseValue: 10 },
  { objectId: ORING, name: "ring mail", armorBonus: 5, baseValue: 40 },
  { objectId: OCHAIN, name: "chain mail", armorBonus: 6, baseValue: 85 },
  { objectId: OSPLINT, name: "splint mail", armorBonus: 7, baseValue: 220 },
  { objectId: OPLATE, name: "plate mail", armorBonus: 9, baseValue: 400 },
  { objectId: OPLATEARMOR, name: "plate armor", armorBonus: 10, baseValue: 900 },
  { objectId: OSSPLATE, name: "stainless plate armor", armorBonus: 12, baseValue: 2600 },
  { objectId: OSHIELD, name: "shield", armorBonus: 2, baseValue: 150 },
  { objectId: OELVENCHAIN, name: "elven chain", armorBonus: 5, baseValue: 5000 }, // Special artifact
];

// Weapon data from dnd_item[] and objectname[]
export const WEAPONS: WeaponDef[] = [
  { objectId: ODAGGER, name: "dagger", wclass: 3, baseValue: 2 },
  { objectId: OSPEAR, name: "spear", wclass: 10, baseValue: 20 },
  { objectId: OBATTLEAXE, name: "battle axe", wclass: 17, baseValue: 150 },
  { objectId: OLONGSWORD, name: "longsword", wclass: 22, baseValue: 450 },
  { objectId: O2SWORD, name: "two-handed sword", wclass: 26, baseValue: 1000 },
  { objectId: OSWORD, name: "sunsword", wclass: 32, baseValue: 5000 },
  { objectId: OLANCE, name: "lance of death", wclass: 35, baseValue: 30000 }, // Special artifact
  { objectId: OSWORDofSLASHING, name: "sword of slashing", wclass: 30, baseValue: 6000 }, // Special artifact
  { objectId: OHAMMER, name: "Bessman's flailing hammer", wclass: 35, baseValue: 10000 }, // Special artifact
  { objectId: OVORPAL, name: "Vorpal Blade", wclass: 40, baseValue: 15000 }, // Special artifact
  { objectId: OSLAYER, name: "Slayer", wclass: 40, baseValue: 15000 }, // Special artifact
];

// Ring data from dnd_item[]
export const RINGS: RingDef[] = [
  { objectId: OPROTRING, name: "ring of protection", effect: "protection", bonus: 1, baseValue: 150 },
  { objectId: OSTRRING, name: "ring of strength", effect: "strength", bonus: 1, baseValue: 85 },
  { objectId: ODEXRING, name: "ring of dexterity", effect: "dexterity", bonus: 1, baseValue: 120 },
  { objectId: OCLEVERRING, name: "ring of cleverness", effect: "intelligence", bonus: 1, baseValue: 120 },
  { objectId: OENERGYRING, name: "energy ring", effect: "spell points", bonus: 100, baseValue: 180 },
  { objectId: ODAMRING, name: "ring of increase damage", effect: "damage", bonus: 1, baseValue: 125 },
  { objectId: OREGENRING, name: "ring of regeneration", effect: "regeneration", bonus: 1, baseValue: 220 },
  { objectId: ORINGOFEXTRA, name: "ring of extra regeneration", effect: "regeneration", bonus: 2, baseValue: 1000 },
];

// Potion data from data.c potionname[] and store.c dnd_item[]
export const POTIONS: PotionDef[] = [
  { index: 0, objectId: OPOTION, name: "sleep", effect: "puts monsters to sleep", baseValue: 20 },
  { index: 1, objectId: OPOTION, name: "healing", effect: "restores hit points", baseValue: 90 },
  { index: 2, objectId: OPOTION, name: "empowerment", effect: "temporarily boosts max HP and a stat", baseValue: 520 },
  { index: 3, objectId: OPOTION, name: "increase ability", effect: "increases an ability score", baseValue: 100 },
  { index: 4, objectId: OPOTION, name: "wisdom", effect: "increases wisdom", baseValue: 50 },
  { index: 5, objectId: OPOTION, name: "strength", effect: "increases strength", baseValue: 150 },
  { index: 6, objectId: OPOTION, name: "raise charisma", effect: "increases charisma", baseValue: 70 },
  { index: 7, objectId: OPOTION, name: "dizziness", effect: "causes confusion and dizziness", baseValue: 30 },
  { index: 8, objectId: OPOTION, name: "learning", effect: "increases learning ability", baseValue: 200 },
  { index: 9, objectId: OPOTION, name: "object detection", effect: "reveals nearby objects", baseValue: 50 },
  { index: 10, objectId: OPOTION, name: "monster detection", effect: "reveals nearby monsters", baseValue: 80 },
  { index: 11, objectId: OPOTION, name: "forgetfulness", effect: "causes memory loss", baseValue: 30 },
  { index: 12, objectId: OPOTION, name: "water", effect: "plain water, no effect", baseValue: 20 },
  { index: 13, objectId: OPOTION, name: "blindness", effect: "causes blindness", baseValue: 40 },
  { index: 14, objectId: OPOTION, name: "confusion", effect: "causes confusion", baseValue: 35 },
  { index: 15, objectId: OPOTION, name: "heroism", effect: "grants heroic powers", baseValue: 520 },
  { index: 16, objectId: OPOTION, name: "sturdiness", effect: "increases constitution", baseValue: 90 },
  { index: 17, objectId: OPOTION, name: "giant strength", effect: "grants giant strength", baseValue: 200 },
  { index: 18, objectId: OPOTION, name: "fire resistance", effect: "grants fire resistance", baseValue: 220 },
  { index: 19, objectId: OPOTION, name: "treasure finding", effect: "reveals treasure locations", baseValue: 80 },
  { index: 20, objectId: OPOTION, name: "instant healing", effect: "instantly restores full HP", baseValue: 370 },
  { index: 22, objectId: OPOTION, name: "cure dianthroritis", effect: "cures disease", baseValue: 50 },
  { index: 23, objectId: OPOTION, name: "poison", effect: "causes poison damage", baseValue: 150 },
];

// Scroll data from data.c scrollname[] and store.c dnd_item[]
export const SCROLLS: ScrollDef[] = [
  { index: 0, objectId: OSCROLL, name: "enchant armor", effect: "increases armor effectiveness", baseValue: 100 },
  { index: 1, objectId: OSCROLL, name: "enchant weapon", effect: "increases weapon effectiveness", baseValue: 125 },
  { index: 2, objectId: OSCROLL, name: "enlightenment", effect: "grants insight about surroundings", baseValue: 60 },
  { index: 3, objectId: OSCROLL, name: "blank paper", effect: "blank scroll with no effect", baseValue: 10 },
  { index: 4, objectId: OSCROLL, name: "create monster", effect: "summons a monster", baseValue: 100 },
  { index: 5, objectId: OSCROLL, name: "create artifact", effect: "creates a special artifact", baseValue: 200 },
  { index: 6, objectId: OSCROLL, name: "aggravate monsters", effect: "angers all nearby monsters", baseValue: 110 },
  { index: 7, objectId: OSCROLL, name: "time warp", effect: "alters the flow of time", baseValue: 500 },
  { index: 8, objectId: OSCROLL, name: "teleportation", effect: "teleports player away", baseValue: 200 },
  { index: 9, objectId: OSCROLL, name: "expanded awareness", effect: "reveals nearby areas", baseValue: 250 },
  { index: 10, objectId: OSCROLL, name: "haste monsters", effect: "speeds up all monsters", baseValue: 20 },
  { index: 11, objectId: OSCROLL, name: "monster healing", effect: "restores monster health", baseValue: 30 },
  { index: 12, objectId: OSCROLL, name: "spirit protection", effect: "protects from spirits", baseValue: 340 },
  { index: 13, objectId: OSCROLL, name: "undead protection", effect: "protects from undead", baseValue: 340 },
  { index: 14, objectId: OSCROLL, name: "stealth", effect: "grants stealth ability", baseValue: 300 },
  { index: 15, objectId: OSCROLL, name: "magic mapping", effect: "reveals map of area", baseValue: 400 },
  { index: 16, objectId: OSCROLL, name: "hold monsters", effect: "freezes monsters in place", baseValue: 500 },
  { index: 17, objectId: OSCROLL, name: "gem perfection", effect: "perfects gem quality", baseValue: 1000 },
  { index: 18, objectId: OSCROLL, name: "spell extension", effect: "extends spell duration", baseValue: 500 },
  { index: 19, objectId: OSCROLL, name: "identify", effect: "identifies unknown items", baseValue: 340 },
  { index: 20, objectId: OSCROLL, name: "remove curse", effect: "removes item curses", baseValue: 220 },
  { index: 21, objectId: OSCROLL, name: "annihilation", effect: "annihilates all nearby", baseValue: 3900 },
  { index: 22, objectId: OSCROLL, name: "pulverization", effect: "destroys rocks and walls", baseValue: 610 },
  { index: 23, objectId: OSCROLL, name: "life protection", effect: "protects from death", baseValue: 3000 },
];

// Special artifacts and amulets
export const ARTIFACTS: ArtifactDef[] = [
  { objectId: OORBOFDRAGON, name: "Orb of Dragon Slaying", effect: "increases dragon damage x3", baseValue: 6500 },
  { objectId: OSPIRITSCARAB, name: "Scarab of Negate Spirit", effect: "protection from spirits", baseValue: 5500 },
  { objectId: OCUBEofUNDEAD, name: "Cube of Undead Control", effect: "controls undead monsters", baseValue: 5000 },
  { objectId: ONOTHEFT, name: "Device of Antitheft", effect: "prevents item theft", baseValue: 6000 },
  { objectId: OAMULET, name: "Amulet of Invisibility", effect: "grants invisibility", baseValue: 400 },
  { objectId: OBELT, name: "Belt of Striking", effect: "increases combat damage", baseValue: 280 },
];

// Gems from objectname[]
export const GEMS: GemDef[] = [
  { objectId: ODIAMOND, name: "diamond", minValue: 50000, maxValue: 100000 },
  { objectId: ORUBY, name: "ruby", minValue: 30000, maxValue: 80000 },
  { objectId: OEMERALD, name: "emerald", minValue: 20000, maxValue: 70000 },
  { objectId: OSAPPHIRE, name: "sapphire", minValue: 20000, maxValue: 60000 },
];

// Miscellaneous items
export const MISC_ITEMS = [
  { objectId: OBOOK, name: "book", effect: "teaches a spell when read", baseValue: 200 },
  { objectId: OCHEST, name: "chest", effect: "contains treasure or traps", baseValue: 590 },
  { objectId: OCOOKIE, name: "fortune cookie", effect: "reveals fortune", baseValue: 10 },
];

// All purchasable items in store (from dnd_item[])
export interface StoreDndItem {
  cost: number; // base cost in gold (multiplied by 10 for actual price in store)
  objType: number; // object constant (OPOTION, OSCROLL, etc)
  arg: number; // potion/scroll index or ring type
  available: number; // how many in stock
}

export const DND_STORE_ITEMS: StoreDndItem[] = [
  // Armor (9 items)
  { cost: 2, objType: OLEATHER, arg: 0, available: 3 },
  { cost: 10, objType: OSTUDLEATHER, arg: 0, available: 2 },
  { cost: 40, objType: ORING, arg: 0, available: 2 },
  { cost: 85, objType: OCHAIN, arg: 0, available: 2 },
  { cost: 220, objType: OSPLINT, arg: 0, available: 1 },
  { cost: 400, objType: OPLATE, arg: 0, available: 1 },
  { cost: 900, objType: OPLATEARMOR, arg: 0, available: 1 },
  { cost: 2600, objType: OSSPLATE, arg: 0, available: 1 },
  { cost: 150, objType: OSHIELD, arg: 0, available: 1 },

  // Weapons (9 items)
  { cost: 2, objType: ODAGGER, arg: 0, available: 3 },
  { cost: 20, objType: OSPEAR, arg: 0, available: 3 },
  { cost: 150, objType: OBATTLEAXE, arg: 0, available: 2 },
  { cost: 450, objType: OLONGSWORD, arg: 0, available: 2 },
  { cost: 1000, objType: O2SWORD, arg: 0, available: 2 },
  { cost: 5000, objType: OSWORD, arg: 0, available: 1 },
  { cost: 30000, objType: OLANCE, arg: 0, available: 1 },
  { cost: 6000, objType: OSWORDofSLASHING, arg: 0, available: 0 },
  { cost: 10000, objType: OHAMMER, arg: 0, available: 0 },

  // Rings (8 items)
  { cost: 150, objType: OPROTRING, arg: 1, available: 1 },
  { cost: 85, objType: OSTRRING, arg: 1, available: 1 },
  { cost: 120, objType: ODEXRING, arg: 1, available: 1 },
  { cost: 120, objType: OCLEVERRING, arg: 1, available: 1 },
  { cost: 180, objType: OENERGYRING, arg: 0, available: 1 },
  { cost: 125, objType: ODAMRING, arg: 0, available: 1 },
  { cost: 220, objType: OREGENRING, arg: 0, available: 1 },
  { cost: 1000, objType: ORINGOFEXTRA, arg: 0, available: 1 },

  // Belt & Amulet (2 items)
  { cost: 280, objType: OBELT, arg: 0, available: 1 },
  { cost: 400, objType: OAMULET, arg: 0, available: 1 },

  // Special Artifacts (4 items)
  { cost: 6500, objType: OORBOFDRAGON, arg: 0, available: 0 },
  { cost: 5500, objType: OSPIRITSCARAB, arg: 0, available: 0 },
  { cost: 5000, objType: OCUBEofUNDEAD, arg: 0, available: 0 },
  { cost: 6000, objType: ONOTHEFT, arg: 0, available: 0 },

  // Chests, Books, Cookies (3 items)
  { cost: 590, objType: OCHEST, arg: 6, available: 1 },
  { cost: 200, objType: OBOOK, arg: 8, available: 1 },
  { cost: 10, objType: OCOOKIE, arg: 0, available: 3 },

  // Potions (11 items, indices 0-10)
  { cost: 20, objType: OPOTION, arg: 0, available: 6 },
  { cost: 90, objType: OPOTION, arg: 1, available: 5 },
  { cost: 520, objType: OPOTION, arg: 2, available: 1 },
  { cost: 100, objType: OPOTION, arg: 3, available: 2 },
  { cost: 50, objType: OPOTION, arg: 4, available: 2 },
  { cost: 150, objType: OPOTION, arg: 5, available: 2 },
  { cost: 70, objType: OPOTION, arg: 6, available: 1 },
  { cost: 30, objType: OPOTION, arg: 7, available: 7 },
  { cost: 200, objType: OPOTION, arg: 8, available: 1 },
  { cost: 50, objType: OPOTION, arg: 9, available: 1 },
  { cost: 80, objType: OPOTION, arg: 10, available: 1 },

  // More Potions (12 items, indices 11-23)
  { cost: 30, objType: OPOTION, arg: 11, available: 3 },
  { cost: 20, objType: OPOTION, arg: 12, available: 5 },
  { cost: 40, objType: OPOTION, arg: 13, available: 3 },
  { cost: 35, objType: OPOTION, arg: 14, available: 2 },
  { cost: 520, objType: OPOTION, arg: 15, available: 1 },
  { cost: 90, objType: OPOTION, arg: 16, available: 2 },
  { cost: 200, objType: OPOTION, arg: 17, available: 2 },
  { cost: 220, objType: OPOTION, arg: 18, available: 4 },
  { cost: 80, objType: OPOTION, arg: 19, available: 6 },
  { cost: 370, objType: OPOTION, arg: 20, available: 3 },
  { cost: 50, objType: OPOTION, arg: 22, available: 1 },
  { cost: 150, objType: OPOTION, arg: 23, available: 3 },

  // Scrolls (12 items, indices 0-11)
  { cost: 100, objType: OSCROLL, arg: 0, available: 2 },
  { cost: 125, objType: OSCROLL, arg: 1, available: 2 },
  { cost: 60, objType: OSCROLL, arg: 2, available: 4 },
  { cost: 10, objType: OSCROLL, arg: 3, available: 4 },
  { cost: 100, objType: OSCROLL, arg: 4, available: 3 },
  { cost: 200, objType: OSCROLL, arg: 5, available: 2 },
  { cost: 110, objType: OSCROLL, arg: 6, available: 1 },
  { cost: 500, objType: OSCROLL, arg: 7, available: 2 },
  { cost: 200, objType: OSCROLL, arg: 8, available: 2 },
  { cost: 250, objType: OSCROLL, arg: 9, available: 4 },
  { cost: 20, objType: OSCROLL, arg: 10, available: 5 },
  { cost: 30, objType: OSCROLL, arg: 11, available: 3 },

  // More Scrolls (12 items, indices 12-23)
  { cost: 340, objType: OSCROLL, arg: 12, available: 1 },
  { cost: 340, objType: OSCROLL, arg: 13, available: 1 },
  { cost: 300, objType: OSCROLL, arg: 14, available: 2 },
  { cost: 400, objType: OSCROLL, arg: 15, available: 2 },
  { cost: 500, objType: OSCROLL, arg: 16, available: 2 },
  { cost: 1000, objType: OSCROLL, arg: 17, available: 1 },
  { cost: 500, objType: OSCROLL, arg: 18, available: 1 },
  { cost: 340, objType: OSCROLL, arg: 19, available: 2 },
  { cost: 220, objType: OSCROLL, arg: 20, available: 3 },
  { cost: 3900, objType: OSCROLL, arg: 21, available: 0 },
  { cost: 610, objType: OSCROLL, arg: 22, available: 1 },
  { cost: 3000, objType: OSCROLL, arg: 23, available: 0 },
];

// Helper functions for dungeon generation
import type { RNG } from '../engine/rng.js';

/**
 * Get a random potion index for dungeon placement
 */
export function getRandomPotion(rng: RNG): number {
  // Pick from available potion types (0-23, excluding 21 which is special)
  const potionIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 23];
  return potionIndices[rng.rnd0(potionIndices.length)];
}

/**
 * Get a random scroll index for dungeon placement
 */
export function getRandomScroll(rng: RNG): number {
  // Pick from available scroll types (0-23)
  return rng.rnd0(24);
}
