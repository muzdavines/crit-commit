/**
 * Caverns of Larn - Monster Data
 * Ported from data.c - All 57 monsters + 7 demon lords + demon prince
 *
 * Monster struct (C original): {name, level, ac, damage, attack, defense, genocided, intelligence, gold, hitpoints, experience}
 */

export interface MonsterDef {
  type: number;
  name: string;
  level: number;
  armorClass: number;
  damage: number;
  attack: number; // 0=none, 1-16=special attack type
  intelligence: number;
  gold: number;
  hitpoints: number;
  experience: number;
  stealth?: boolean; // true for ROTHE, POLTERGEIST, VAMPIRE
  halfSpeed?: boolean; // true for TROGLODYTE, HOBGOBLIN, METAMORPH, XVART, INVISIBLESTALKER, ICELIZARD
}

// Monster type constants
export const BAT = 1;
export const GNOME = 2;
export const HOBGOBLIN = 3;
export const JACKAL = 4;
export const KOBOLD = 5;
export const ORC = 6;
export const SNAKE = 7;
export const CENTIPEDE = 8;
export const JACULI = 9;
export const TROGLODYTE = 10;
export const ANT = 11;
export const EYE = 12;
export const LEPRECHAUN = 13;
export const NYMPH = 14;
export const QUASIT = 15;
export const RUSTMONSTER = 16;
export const ZOMBIE = 17;
export const ASSASSINBUG = 18;
export const BUGBEAR = 19;
export const HELLHOUND = 20;
export const ICELIZARD = 21;
export const CENTAUR = 22;
export const TROLL = 23;
export const YETI = 24;
export const WHITEDRAGON = 25;
export const ELF = 26;
export const CUBE = 27;
export const METAMORPH = 28;
export const VORTEX = 29;
export const ZILLER = 30;
export const VIOLETFUNGI = 31;
export const WRAITH = 32;
export const FORVALAKA = 33;
export const LAMANOBE = 34;
export const OSEQUIP = 35;
export const ROTHE = 36;
export const XORN = 37;
export const VAMPIRE = 38;
export const INVISIBLESTALKER = 39;
export const POLTERGEIST = 40;
export const DISENCHANTRESS = 41;
export const SHAMBLINGMOUND = 42;
export const YELLOWMOLD = 43;
export const UMBERHULK = 44;
export const GNOMEKING = 45;
export const MIMIC = 46;
export const WATERLORD = 47;
export const BRONZEDRAGON = 48;
export const GREENDRAGON = 49;
export const PURPLEWORM = 50;
export const XVART = 51;
export const SPIRITNAGA = 52;
export const SILVERDRAGON = 53;
export const PLATINUMDRAGON = 54;
export const GREENURCHIN = 55;
export const REDDRAGON = 56;
export const DEMONLORD = 57;
export const DEMONPRINCE = 64;

// All monsters from data.c, indexed by type (1-57, 64 for demon prince)
export const MONSTERS: MonsterDef[] = [
  // Index 0: placeholder (unused)
  {
    type: 0,
    name: "",
    level: 0,
    armorClass: 0,
    damage: 0,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 0,
    experience: 0,
  },

  // Level 1 monsters
  {
    type: BAT,
    name: "bat",
    level: 1,
    armorClass: 0,
    damage: 1,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 1,
    experience: 1,
  },
  {
    type: GNOME,
    name: "gnome",
    level: 1,
    armorClass: 10,
    damage: 1,
    attack: 0,
    intelligence: 8,
    gold: 30,
    hitpoints: 2,
    experience: 2,
  },
  {
    type: HOBGOBLIN,
    name: "hobgoblin",
    level: 1,
    armorClass: 14,
    damage: 2,
    attack: 0,
    intelligence: 5,
    gold: 25,
    hitpoints: 3,
    experience: 2,
    halfSpeed: true,
  },
  {
    type: JACKAL,
    name: "jackal",
    level: 1,
    armorClass: 17,
    damage: 1,
    attack: 0,
    intelligence: 4,
    gold: 0,
    hitpoints: 1,
    experience: 1,
  },
  {
    type: KOBOLD,
    name: "kobold",
    level: 1,
    armorClass: 20,
    damage: 1,
    attack: 0,
    intelligence: 7,
    gold: 10,
    hitpoints: 1,
    experience: 1,
  },

  // Level 2 monsters
  {
    type: ORC,
    name: "orc",
    level: 2,
    armorClass: 12,
    damage: 1,
    attack: 0,
    intelligence: 9,
    gold: 40,
    hitpoints: 4,
    experience: 2,
  },
  {
    type: SNAKE,
    name: "snake",
    level: 2,
    armorClass: 15,
    damage: 1,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 3,
    experience: 1,
  },
  {
    type: CENTIPEDE,
    name: "giant centipede",
    level: 2,
    armorClass: 14,
    damage: 0,
    attack: 4,
    intelligence: 3,
    gold: 0,
    hitpoints: 1,
    experience: 2,
  },
  {
    type: JACULI,
    name: "jaculi",
    level: 2,
    armorClass: 20,
    damage: 1,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 2,
    experience: 1,
  },
  {
    type: TROGLODYTE,
    name: "troglodyte",
    level: 2,
    armorClass: 10,
    damage: 2,
    attack: 0,
    intelligence: 5,
    gold: 80,
    hitpoints: 4,
    experience: 3,
    halfSpeed: true,
  },
  {
    type: ANT,
    name: "giant ant",
    level: 2,
    armorClass: 8,
    damage: 1,
    attack: 4,
    intelligence: 4,
    gold: 0,
    hitpoints: 5,
    experience: 5,
  },

  // Level 3 monsters
  {
    type: EYE,
    name: "floating eye",
    level: 3,
    armorClass: 8,
    damage: 1,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 5,
    experience: 2,
  },
  {
    type: LEPRECHAUN,
    name: "leprechaun",
    level: 3,
    armorClass: 3,
    damage: 0,
    attack: 8,
    intelligence: 3,
    gold: 1500,
    hitpoints: 13,
    experience: 45,
  },
  {
    type: NYMPH,
    name: "nymph",
    level: 3,
    armorClass: 3,
    damage: 0,
    attack: 14,
    intelligence: 9,
    gold: 0,
    hitpoints: 18,
    experience: 45,
  },
  {
    type: QUASIT,
    name: "quasit",
    level: 3,
    armorClass: 5,
    damage: 3,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 10,
    experience: 15,
  },
  {
    type: RUSTMONSTER,
    name: "rust monster",
    level: 3,
    armorClass: 4,
    damage: 0,
    attack: 1,
    intelligence: 3,
    gold: 0,
    hitpoints: 18,
    experience: 25,
  },
  {
    type: ZOMBIE,
    name: "zombie",
    level: 3,
    armorClass: 12,
    damage: 2,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 6,
    experience: 7,
  },

  // Level 4 monsters
  {
    type: ASSASSINBUG,
    name: "assassin bug",
    level: 4,
    armorClass: 9,
    damage: 3,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 20,
    experience: 15,
  },
  {
    type: BUGBEAR,
    name: "bugbear",
    level: 4,
    armorClass: 5,
    damage: 4,
    attack: 15,
    intelligence: 5,
    gold: 40,
    hitpoints: 20,
    experience: 35,
  },
  {
    type: HELLHOUND,
    name: "hell hound",
    level: 4,
    armorClass: 5,
    damage: 2,
    attack: 2,
    intelligence: 6,
    gold: 0,
    hitpoints: 16,
    experience: 35,
  },
  {
    type: ICELIZARD,
    name: "ice lizard",
    level: 4,
    armorClass: 11,
    damage: 2,
    attack: 10,
    intelligence: 6,
    gold: 50,
    hitpoints: 16,
    experience: 25,
    halfSpeed: true,
  },
  {
    type: CENTAUR,
    name: "centaur",
    level: 4,
    armorClass: 6,
    damage: 4,
    attack: 0,
    intelligence: 10,
    gold: 40,
    hitpoints: 24,
    experience: 45,
  },

  // Level 5 monsters
  {
    type: TROLL,
    name: "troll",
    level: 5,
    armorClass: 4,
    damage: 5,
    attack: 0,
    intelligence: 9,
    gold: 80,
    hitpoints: 50,
    experience: 300,
  },
  {
    type: YETI,
    name: "yeti",
    level: 5,
    armorClass: 6,
    damage: 4,
    attack: 0,
    intelligence: 5,
    gold: 50,
    hitpoints: 35,
    experience: 100,
  },
  {
    type: WHITEDRAGON,
    name: "white dragon",
    level: 5,
    armorClass: 2,
    damage: 4,
    attack: 5,
    intelligence: 16,
    gold: 500,
    hitpoints: 55,
    experience: 1000,
  },
  {
    type: ELF,
    name: "elf",
    level: 5,
    armorClass: 8,
    damage: 1,
    attack: 0,
    intelligence: 15,
    gold: 50,
    hitpoints: 22,
    experience: 35,
  },
  {
    type: CUBE,
    name: "gelatinous cube",
    level: 5,
    armorClass: 9,
    damage: 1,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 22,
    experience: 45,
  },

  // Level 6 monsters
  {
    type: METAMORPH,
    name: "metamorph",
    level: 6,
    armorClass: 7,
    damage: 3,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 30,
    experience: 40,
    halfSpeed: true,
  },
  {
    type: VORTEX,
    name: "vortex",
    level: 6,
    armorClass: 4,
    damage: 3,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 30,
    experience: 55,
  },
  {
    type: ZILLER,
    name: "ziller",
    level: 6,
    armorClass: 15,
    damage: 3,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 30,
    experience: 35,
  },
  {
    type: VIOLETFUNGI,
    name: "violet fungi",
    level: 6,
    armorClass: 12,
    damage: 3,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 38,
    experience: 100,
  },
  {
    type: WRAITH,
    name: "wraith",
    level: 6,
    armorClass: 3,
    damage: 1,
    attack: 6,
    intelligence: 3,
    gold: 0,
    hitpoints: 30,
    experience: 325,
  },
  {
    type: FORVALAKA,
    name: "forvalaka",
    level: 6,
    armorClass: 2,
    damage: 5,
    attack: 0,
    intelligence: 7,
    gold: 0,
    hitpoints: 50,
    experience: 280,
  },

  // Level 7 monsters
  {
    type: LAMANOBE,
    name: "lama nobe",
    level: 7,
    armorClass: 7,
    damage: 3,
    attack: 0,
    intelligence: 6,
    gold: 0,
    hitpoints: 35,
    experience: 80,
  },
  {
    type: OSEQUIP,
    name: "osequip",
    level: 7,
    armorClass: 4,
    damage: 3,
    attack: 16,
    intelligence: 4,
    gold: 0,
    hitpoints: 35,
    experience: 100,
  },
  {
    type: ROTHE,
    name: "rothe",
    level: 7,
    armorClass: 15,
    damage: 5,
    attack: 0,
    intelligence: 3,
    gold: 100,
    hitpoints: 50,
    experience: 250,
    stealth: true,
  },
  {
    type: XORN,
    name: "xorn",
    level: 7,
    armorClass: 0,
    damage: 6,
    attack: 0,
    intelligence: 13,
    gold: 0,
    hitpoints: 60,
    experience: 300,
  },
  {
    type: VAMPIRE,
    name: "vampire",
    level: 7,
    armorClass: 3,
    damage: 4,
    attack: 6,
    intelligence: 17,
    gold: 0,
    hitpoints: 50,
    experience: 1000,
    stealth: true,
  },
  {
    type: INVISIBLESTALKER,
    name: "invisible stalker",
    level: 7,
    armorClass: 3,
    damage: 6,
    attack: 0,
    intelligence: 5,
    gold: 0,
    hitpoints: 50,
    experience: 350,
    halfSpeed: true,
  },

  // Level 8 monsters
  {
    type: POLTERGEIST,
    name: "poltergeist",
    level: 8,
    armorClass: 1,
    damage: 4,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 50,
    experience: 450,
    stealth: true,
  },
  {
    type: DISENCHANTRESS,
    name: "disenchantress",
    level: 8,
    armorClass: 3,
    damage: 0,
    attack: 9,
    intelligence: 3,
    gold: 0,
    hitpoints: 50,
    experience: 500,
  },
  {
    type: SHAMBLINGMOUND,
    name: "shambling mound",
    level: 8,
    armorClass: 2,
    damage: 5,
    attack: 0,
    intelligence: 6,
    gold: 0,
    hitpoints: 45,
    experience: 400,
  },
  {
    type: YELLOWMOLD,
    name: "yellow mold",
    level: 8,
    armorClass: 12,
    damage: 4,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 35,
    experience: 250,
  },
  {
    type: UMBERHULK,
    name: "umber hulk",
    level: 8,
    armorClass: 3,
    damage: 7,
    attack: 11,
    intelligence: 14,
    gold: 0,
    hitpoints: 65,
    experience: 600,
  },

  // Level 9 monsters
  {
    type: GNOMEKING,
    name: "gnome king",
    level: 9,
    armorClass: -1,
    damage: 10,
    attack: 0,
    intelligence: 18,
    gold: 2000,
    hitpoints: 100,
    experience: 3000,
  },
  {
    type: MIMIC,
    name: "mimic",
    level: 9,
    armorClass: 5,
    damage: 6,
    attack: 0,
    intelligence: 8,
    gold: 0,
    hitpoints: 55,
    experience: 99,
  },
  {
    type: WATERLORD,
    name: "water lord",
    level: 9,
    armorClass: -10,
    damage: 15,
    attack: 7,
    intelligence: 20,
    gold: 0,
    hitpoints: 150,
    experience: 15000,
  },
  {
    type: BRONZEDRAGON,
    name: "bronze dragon",
    level: 9,
    armorClass: 2,
    damage: 9,
    attack: 3,
    intelligence: 16,
    gold: 300,
    hitpoints: 80,
    experience: 4000,
  },
  {
    type: GREENDRAGON,
    name: "green dragon",
    level: 9,
    armorClass: 3,
    damage: 8,
    attack: 10,
    intelligence: 15,
    gold: 200,
    hitpoints: 70,
    experience: 2500,
  },
  {
    type: PURPLEWORM,
    name: "purple worm",
    level: 9,
    armorClass: -1,
    damage: 11,
    attack: 0,
    intelligence: 3,
    gold: 100,
    hitpoints: 120,
    experience: 15000,
  },
  {
    type: XVART,
    name: "xvart",
    level: 9,
    armorClass: -2,
    damage: 12,
    attack: 0,
    intelligence: 13,
    gold: 0,
    hitpoints: 90,
    experience: 1000,
    halfSpeed: true,
  },

  // Level 10 monsters
  {
    type: SPIRITNAGA,
    name: "spirit naga",
    level: 10,
    armorClass: -20,
    damage: 12,
    attack: 12,
    intelligence: 23,
    gold: 0,
    hitpoints: 95,
    experience: 20000,
  },
  {
    type: SILVERDRAGON,
    name: "silver dragon",
    level: 10,
    armorClass: -1,
    damage: 12,
    attack: 3,
    intelligence: 20,
    gold: 700,
    hitpoints: 100,
    experience: 10000,
  },
  {
    type: PLATINUMDRAGON,
    name: "platinum dragon",
    level: 10,
    armorClass: -5,
    damage: 15,
    attack: 13,
    intelligence: 22,
    gold: 1000,
    hitpoints: 130,
    experience: 24000,
  },
  {
    type: GREENURCHIN,
    name: "green urchin",
    level: 10,
    armorClass: -3,
    damage: 12,
    attack: 0,
    intelligence: 3,
    gold: 0,
    hitpoints: 85,
    experience: 5000,
  },
  {
    type: REDDRAGON,
    name: "red dragon",
    level: 10,
    armorClass: -2,
    damage: 13,
    attack: 3,
    intelligence: 19,
    gold: 800,
    hitpoints: 110,
    experience: 14000,
  },

  // Demon Lords (Type I - VII)
  {
    type: DEMONLORD,
    name: "type I demon lord",
    level: 12,
    armorClass: -30,
    damage: 18,
    attack: 0,
    intelligence: 20,
    gold: 0,
    hitpoints: 140,
    experience: 50000,
  },
  {
    type: 58,
    name: "type II demon lord",
    level: 13,
    armorClass: -30,
    damage: 18,
    attack: 0,
    intelligence: 21,
    gold: 0,
    hitpoints: 160,
    experience: 75000,
  },
  {
    type: 59,
    name: "type III demon lord",
    level: 14,
    armorClass: -30,
    damage: 18,
    attack: 0,
    intelligence: 22,
    gold: 0,
    hitpoints: 180,
    experience: 100000,
  },
  {
    type: 60,
    name: "type IV demon lord",
    level: 15,
    armorClass: -35,
    damage: 20,
    attack: 0,
    intelligence: 23,
    gold: 0,
    hitpoints: 200,
    experience: 125000,
  },
  {
    type: 61,
    name: "type V demon lord",
    level: 16,
    armorClass: -40,
    damage: 22,
    attack: 0,
    intelligence: 24,
    gold: 0,
    hitpoints: 220,
    experience: 150000,
  },
  {
    type: 62,
    name: "type VI demon lord",
    level: 17,
    armorClass: -45,
    damage: 24,
    attack: 0,
    intelligence: 25,
    gold: 0,
    hitpoints: 240,
    experience: 175000,
  },
  {
    type: 63,
    name: "type VII demon lord",
    level: 18,
    armorClass: -70,
    damage: 27,
    attack: 6,
    intelligence: 26,
    gold: 0,
    hitpoints: 260,
    experience: 200000,
  },

  // Demon Prince
  {
    type: DEMONPRINCE,
    name: "demon prince",
    level: 25,
    armorClass: -127,
    damage: 30,
    attack: 6,
    intelligence: 28,
    gold: 0,
    hitpoints: 345,
    experience: 300000,
  },
];

// Convenience lookup by monster type
export function getMonsterByType(type: number): MonsterDef | undefined {
  return MONSTERS.find(m => m.type === type);
}

// Total monster count
export const TOTAL_MONSTER_TYPES = 57 + 7 + 1; // 57 base + 7 demon lords + 1 prince = 65
