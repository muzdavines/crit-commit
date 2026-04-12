/**
 * Caverns of Larn - Spell Data
 * Ported from spells.c and data.c
 * All 38 spells with effects, codes, tiers, and descriptions
 */

export type SpellType = 'damage' | 'buff' | 'utility' | 'heal' | 'summon' | 'special';

export interface SpellDef {
  id: number;
  name: string;
  code: string; // 3-letter code
  tier: number; // 1-6: which spell level tier
  type: SpellType;
  description: string;
  manaCost?: number; // spell points required
  damageFormula?: string; // for damage spells, formula description
  duration?: number; // turns for buff spells (0 = permanent until overwritten)
}

// Spell IDs
export const PRO = 0;
export const MLE = 1;
export const DEX = 2;
export const SLE = 3;
export const CHM = 4;
export const SSP = 5;

export const WEB = 6;
export const STR = 7;
export const ENL = 8;
export const HEL = 9;
export const CBL = 10;
export const CRE = 11;
export const PHA = 12;
export const INV = 13;

export const BAL = 14;
export const CLD = 15;
export const PLY = 16;
export const CAN = 17;
export const HAS = 18;
export const CKL = 19;
export const VPR = 20;

export const DRY = 21;
export const LIT = 22;
export const DRL = 23;
export const GLO = 24;
export const FLO = 25;
export const FGR = 26;

export const SCA = 27;
export const HLD = 28;
export const STP = 29;
export const TEL = 30;
export const MFI = 31;

export const SPH = 32;
export const GEN = 33;
export const SUM = 34;
export const WTW = 35;
export const ALT = 36;
export const PER = 37;

export const SPNUM = 38; // Total spell count

// All spells from data.c
export const SPELLS: SpellDef[] = [
  // Tier 1 spells (IDs 0-5)
  {
    id: PRO,
    name: "protection",
    code: "pro",
    tier: 1,
    type: "buff",
    description: "generates a +2 protection field",
    manaCost: 10,
    duration: 300,
  },
  {
    id: MLE,
    name: "magic missile",
    code: "mle",
    tier: 1,
    type: "damage",
    description: "creates and hurls a magic missile equivalent to a +1 magic arrow",
    manaCost: 15,
    damageFormula: "1d6 + level/2",
  },
  {
    id: DEX,
    name: "dexterity",
    code: "dex",
    tier: 1,
    type: "buff",
    description: "adds +2 to the casters dexterity",
    manaCost: 10,
    duration: 300,
  },
  {
    id: SLE,
    name: "sleep",
    code: "sle",
    tier: 1,
    type: "utility",
    description: "causes some monsters to go to sleep",
    manaCost: 20,
  },
  {
    id: CHM,
    name: "charm monster",
    code: "chm",
    tier: 1,
    type: "utility",
    description: "some monsters may be awed at your magnificence",
    manaCost: 25,
  },
  {
    id: SSP,
    name: "sonic spear",
    code: "ssp",
    tier: 1,
    type: "damage",
    description: "causes your hands to emit a screeching sound toward what they point",
    manaCost: 20,
    damageFormula: "2d6 + level",
  },

  // Tier 2 spells (IDs 6-13)
  {
    id: WEB,
    name: "web",
    code: "web",
    tier: 2,
    type: "utility",
    description: "causes strands of sticky thread to entangle an enemy",
    manaCost: 30,
  },
  {
    id: STR,
    name: "strength",
    code: "str",
    tier: 2,
    type: "buff",
    description: "adds +2 to the casters strength for a short term",
    manaCost: 20,
    duration: 200,
  },
  {
    id: ENL,
    name: "enlightenment",
    code: "enl",
    tier: 2,
    type: "utility",
    description: "the caster becomes aware of things around him",
    manaCost: 30,
  },
  {
    id: HEL,
    name: "healing",
    code: "hel",
    tier: 2,
    type: "heal",
    description: "restores some hp to the caster",
    manaCost: 25,
    damageFormula: "2d8 + level",
  },
  {
    id: CBL,
    name: "cure blindness",
    code: "cbl",
    tier: 2,
    type: "heal",
    description: "restores sight to one so unfortunate as to be blinded",
    manaCost: 20,
  },
  {
    id: CRE,
    name: "create monster",
    code: "cre",
    tier: 2,
    type: "summon",
    description: "creates a monster near the caster appropriate for the location",
    manaCost: 50,
  },
  {
    id: PHA,
    name: "phantasmal forces",
    code: "pha",
    tier: 2,
    type: "damage",
    description: "creates illusions, and if believed, monsters die",
    manaCost: 40,
    damageFormula: "3d6 + level",
  },
  {
    id: INV,
    name: "invisibility",
    code: "inv",
    tier: 2,
    type: "buff",
    description: "the caster becomes invisible",
    manaCost: 50,
    duration: 350,
  },

  // Tier 3 spells (IDs 14-20)
  {
    id: BAL,
    name: "fireball",
    code: "bal",
    tier: 3,
    type: "damage",
    description: "makes a ball of fire that burns on what it hits",
    manaCost: 50,
    damageFormula: "4d8 + level*2",
  },
  {
    id: CLD,
    name: "cold",
    code: "cld",
    tier: 3,
    type: "damage",
    description: "sends forth a cone of cold which freezes what it touches",
    manaCost: 50,
    damageFormula: "4d8 + level*2",
  },
  {
    id: PLY,
    name: "polymorph",
    code: "ply",
    tier: 3,
    type: "utility",
    description: "you can find out what this does for yourself",
    manaCost: 60,
  },
  {
    id: CAN,
    name: "cancellation",
    code: "can",
    tier: 3,
    type: "utility",
    description: "negates the ability of a monster to use his special abilities",
    manaCost: 40,
  },
  {
    id: HAS,
    name: "haste self",
    code: "has",
    tier: 3,
    type: "buff",
    description: "speeds up the casters movements",
    manaCost: 45,
    duration: 300,
  },
  {
    id: CKL,
    name: "cloud kill",
    code: "ckl",
    tier: 3,
    type: "damage",
    description: "creates a fog of poisonous gas which kills all that is within it",
    manaCost: 60,
    damageFormula: "5d8 + level*3",
  },
  {
    id: VPR,
    name: "vaporize rock",
    code: "vpr",
    tier: 3,
    type: "utility",
    description: "this changes rock to air",
    manaCost: 50,
  },

  // Tier 4 spells (IDs 21-26)
  {
    id: DRY,
    name: "dehydration",
    code: "dry",
    tier: 4,
    type: "damage",
    description: "dries up water in the immediate vicinity",
    manaCost: 55,
    damageFormula: "4d10 + level*2",
  },
  {
    id: LIT,
    name: "lightning",
    code: "lit",
    tier: 4,
    type: "damage",
    description: "you finger will emit a lightning bolt when this spell is cast",
    manaCost: 60,
    damageFormula: "5d10 + level*3",
  },
  {
    id: DRL,
    name: "drain life",
    code: "drl",
    tier: 4,
    type: "damage",
    description: "subtracts hit points from both you and a monster",
    manaCost: 70,
    damageFormula: "4d10 + level*2",
  },
  {
    id: GLO,
    name: "invulnerability",
    code: "glo",
    tier: 4,
    type: "buff",
    description: "this globe helps to protect the player from physical attack",
    manaCost: 80,
    duration: 250,
  },
  {
    id: FLO,
    name: "flood",
    code: "flo",
    tier: 4,
    type: "damage",
    description: "this creates an avalanche of H2O to flood the immediate chamber",
    manaCost: 65,
    damageFormula: "5d10 + level*3",
  },
  {
    id: FGR,
    name: "finger of death",
    code: "fgr",
    tier: 4,
    type: "damage",
    description: "this is a holy spell and calls upon your god to back you up",
    manaCost: 100,
    damageFormula: "6d12 + level*4",
  },

  // Tier 5 spells (IDs 27-31)
  {
    id: SCA,
    name: "scare monster",
    code: "sca",
    tier: 5,
    type: "utility",
    description: "terrifies the monster so that hopefully he wont hit the magic user",
    manaCost: 50,
  },
  {
    id: HLD,
    name: "hold monster",
    code: "hld",
    tier: 5,
    type: "utility",
    description: "the monster is frozen in his tracks if this is successful",
    manaCost: 70,
    duration: 200,
  },
  {
    id: STP,
    name: "time stop",
    code: "stp",
    tier: 5,
    type: "utility",
    description: "all movement in the caverns ceases for a limited duration",
    manaCost: 120,
    duration: 100,
  },
  {
    id: TEL,
    name: "teleport away",
    code: "tel",
    tier: 5,
    type: "utility",
    description: "moves a particular monster around in the dungeon (hopefully away from you)",
    manaCost: 60,
  },
  {
    id: MFI,
    name: "magic fire",
    code: "mfi",
    tier: 5,
    type: "damage",
    description: "this causes a curtain of fire to appear all around you",
    manaCost: 90,
    damageFormula: "6d10 + level*4",
  },

  // Tier 6 spells (IDs 32-37)
  {
    id: SPH,
    name: "sphere of annihilation",
    code: "sph",
    tier: 6,
    type: "damage",
    description: "anything caught in this sphere is instantly killed. Warning -- dangerous",
    manaCost: 200,
  },
  {
    id: GEN,
    name: "genocide",
    code: "gen",
    tier: 6,
    type: "special",
    description: "eliminates a species of monster from the game -- use sparingly",
    manaCost: 150,
  },
  {
    id: SUM,
    name: "summon demon",
    code: "sum",
    tier: 6,
    type: "summon",
    description: "summons a demon who hopefully helps you out",
    manaCost: 180,
  },
  {
    id: WTW,
    name: "walk through walls",
    code: "wtw",
    tier: 6,
    type: "buff",
    description: "allows the player to walk through walls for a short period of time",
    manaCost: 100,
    duration: 250,
  },
  {
    id: ALT,
    name: "alter reality",
    code: "alt",
    tier: 6,
    type: "special",
    description: "god only knows what this will do",
    manaCost: 200,
  },
  {
    id: PER,
    name: "permanence",
    code: "per",
    tier: 6,
    type: "special",
    description: "makes a character spell permanent, i.e. protection, strength, etc.",
    manaCost: 150,
  },
];

// Spell lookup by ID
export function getSpellById(id: number): SpellDef | undefined {
  return SPELLS[id];
}

// Spell lookup by code
export function getSpellByCode(code: string): SpellDef | undefined {
  return SPELLS.find(s => s.code === code.toLowerCase());
}

// Get all spells of a specific tier
export function getSpellsByTier(tier: number): SpellDef[] {
  return SPELLS.filter(s => s.tier === tier);
}

// Get all spells of a specific type
export function getSpellsByType(type: SpellType): SpellDef[] {
  return SPELLS.filter(s => s.type === type);
}
