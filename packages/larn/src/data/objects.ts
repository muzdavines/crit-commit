/**
 * Caverns of Larn - Dungeon Object Data
 * Ported from larncons.h and object.c
 * All interactive dungeon objects and their effects
 */

export enum ObjectType {
  // Special/Empty
  EMPTY = 0,

  // Interactive Objects
  OALTAR = 1,
  OTHRONE = 2,
  OORB = 3,
  OPIT = 4,
  OSTAIRSUP = 5,
  OELEVATORUP = 6,
  OFOUNTAIN = 7,
  OSTATUE = 8,
  OTELEPORTER = 9,
  OSCHOOL = 10,
  OMIRROR = 11,
  ODNDSTORE = 12,
  OSTAIRSDOWN = 13,
  OELEVATORDOWN = 14,
  OBANK2 = 15,
  OBANK = 16,
  ODEADFOUNTAIN = 17,

  // Gold Piles
  OGOLDPILE = 18,
  OMAXGOLD = 70,
  OKGOLD = 71, // King's gold
  ODGOLD = 72, // Dragon's gold

  // Doors
  OOPENDOOR = 19,
  OCLOSEDDOOR = 20,

  // Walls
  OWALL = 21,

  // Items Found on Ground
  OLARNEYE = 22,

  // Armor
  OPLATE = 23,
  OCHAIN = 24,
  OLEATHER = 25,
  OPLATEARMOR = 63,
  OSSPLATE = 64,
  OSTUDLEATHER = 61,
  OSPLINT = 62,
  OSHIELD = 68,
  OELVENCHAIN = 92,

  // Weapons
  OSWORDofSLASHING = 26,
  OHAMMER = 27,
  OSWORD = 28,
  O2SWORD = 29,
  OSPEAR = 30,
  ODAGGER = 31,
  OLONGSWORD = 58,
  OBATTLEAXE = 57,
  OHSWORD = 59,
  OLANCE = 65,
  OVORPAL = 90,
  OSLAYER = 91,

  // Rings
  ORINGOFEXTRA = 32,
  OREGENRING = 33,
  OPROTRING = 34,
  OENERGYRING = 35,
  ODEXRING = 36,
  OSTRRING = 37,
  OCLEVERRING = 38,
  ODAMRING = 39,

  // Other Equipment
  OBELT = 40,

  // Magic Items
  OSCROLL = 41,
  OPOTION = 42,
  OBOOK = 43,
  OCHEST = 44,
  OAMULET = 45,

  // Special Artifacts
  OORBOFDRAGON = 46,
  OSPIRITSCARAB = 47,
  OCUBEofUNDEAD = 48,
  ONOTHEFT = 49,

  // Gems
  ODIAMOND = 50,
  ORUBY = 51,
  OEMERALD = 52,
  OSAPPHIRE = 53,

  // Dungeon Features
  OENTRANCE = 54,
  OVOLDOWN = 55,
  OVOLUP = 56,

  // Traps and Hazards
  OTRAPARROW = 66,
  OTRAPARROWIV = 67,

  // More Traps
  OIVDARTRAP = 73,
  ODARTRAP = 74,
  OTRAPDOOR = 75,
  OIVTRAPDOOR = 76,
  OTRADEPOST = 77,
  OIVTELETRAP = 78,

  // Special Locations
  ODEADTHRONE = 79,
  OANNIHILATION = 80, // Sphere of annihilation
  OTHRONE2 = 81,
  OLRS = 82, // Larn Revenue Service

  // Consumables
  OCOOKIE = 83,
  OURN = 84,
  OBRASSLAMP = 85,

  // Special Items
  OHANDofFEAR = 86,
  OSPHTAILSMAN = 87,
  OWWAND = 88,
  OPSTAFF = 89,

  // Home
  OHOME = 69,

  // Environment
  OPUDDLE = 93,

  // Dungeon shrine
  OSHRINE = 94,
}

// Object effect descriptions
export interface ObjectDef {
  type: ObjectType;
  name: string;
  description: string;
  effect: string; // What happens when interacted with or stepped on
  isPassable: boolean;
  isInteractive: boolean;
  isDangerous?: boolean;
  isSpecial?: boolean;
}

export const OBJECTS: { [key in ObjectType]: ObjectDef } = {
  // Empty
  [ObjectType.EMPTY]: {
    type: ObjectType.EMPTY,
    name: "empty space",
    description: "open floor",
    effect: "none",
    isPassable: true,
    isInteractive: false,
  },

  // Stairs and Elevators
  [ObjectType.OSTAIRSUP]: {
    type: ObjectType.OSTAIRSUP,
    name: "staircase up",
    description: "a staircase leading upwards",
    effect: "ascends to upper dungeon level",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OELEVATORUP]: {
    type: ObjectType.OELEVATORUP,
    name: "elevator up",
    description: "an elevator going up",
    effect: "descends to upper dungeon level via shaft",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSTAIRSDOWN]: {
    type: ObjectType.OSTAIRSDOWN,
    name: "staircase down",
    description: "a staircase going down",
    effect: "descends to lower dungeon level",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OELEVATORDOWN]: {
    type: ObjectType.OELEVATORDOWN,
    name: "elevator down",
    description: "an elevator going down",
    effect: "ascends to lower dungeon level via shaft",
    isPassable: true,
    isInteractive: true,
  },

  // Religious Objects
  [ObjectType.OALTAR]: {
    type: ObjectType.OALTAR,
    name: "altar",
    description: "a holy altar",
    effect: "pray for blessing or curse (random effect)",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OTHRONE]: {
    type: ObjectType.OTHRONE,
    name: "throne",
    description: "a handsome jewel encrusted throne",
    effect: "sit to gain treasure or magical effects, pry for gold",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.ODEADTHRONE]: {
    type: ObjectType.ODEADTHRONE,
    name: "dead throne",
    description: "a massive throne",
    effect: "inert, provides no effect",
    isPassable: true,
    isInteractive: false,
  },
  [ObjectType.OTHRONE2]: {
    type: ObjectType.OTHRONE2,
    name: "throne",
    description: "a handsome jewel encrusted throne",
    effect: "variant throne with different effects",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },

  // Special Items and Artifacts
  [ObjectType.OORB]: {
    type: ObjectType.OORB,
    name: "orb",
    description: "the orb",
    effect: "victory item - take to dungeon entrance to win",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OLARNEYE]: {
    type: ObjectType.OLARNEYE,
    name: "Eye of Larn",
    description: "The Eye of Larn",
    effect: "seeing eye - grants 'eye' status for map vision",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },

  // Water Features
  [ObjectType.OFOUNTAIN]: {
    type: ObjectType.OFOUNTAIN,
    name: "fountain",
    description: "a bubbling fountain",
    effect: "drink for random effect (healing, poison, stat change, curse)",
    isPassable: true,
    isInteractive: true,
    isDangerous: true,
    isSpecial: true,
  },
  [ObjectType.ODEADFOUNTAIN]: {
    type: ObjectType.ODEADFOUNTAIN,
    name: "dead fountain",
    description: "a dead fountain",
    effect: "no water - provides no effect",
    isPassable: true,
    isInteractive: false,
  },

  // Statue and Mirror
  [ObjectType.OSTATUE]: {
    type: ObjectType.OSTATUE,
    name: "statue",
    description: "a great marble statue",
    effect: "observe for insight or effect",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OMIRROR]: {
    type: ObjectType.OMIRROR,
    name: "mirror",
    description: "a mirror",
    effect: "look to see reflection (random effect)",
    isPassable: true,
    isInteractive: true,
    isDangerous: true,
  },

  // Shops and Banks
  [ObjectType.ODNDSTORE]: {
    type: ObjectType.ODNDSTORE,
    name: "D&D store",
    description: "the DND store",
    effect: "enter to buy and sell equipment",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OBANK]: {
    type: ObjectType.OBANK,
    name: "bank",
    description: "the Bank of Larn",
    effect: "enter to deposit/withdraw gold",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OBANK2]: {
    type: ObjectType.OBANK2,
    name: "bank",
    description: "the 5th branch of the Bank of Larn",
    effect: "enter to deposit/withdraw gold",
    isPassable: true,
    isInteractive: true,
  },

  // Education
  [ObjectType.OSCHOOL]: {
    type: ObjectType.OSCHOOL,
    name: "school",
    description: "the college of Larn",
    effect: "enter to learn spells",
    isPassable: true,
    isInteractive: true,
  },

  // Teleportation
  [ObjectType.OTELEPORTER]: {
    type: ObjectType.OTELEPORTER,
    name: "teleport trap",
    description: "a teleport trap",
    effect: "stepping on it teleports you randomly",
    isPassable: true,
    isInteractive: false,
    isDangerous: true,
  },

  // Dungeon Hazards
  [ObjectType.OPIT]: {
    type: ObjectType.OPIT,
    name: "pit",
    description: "a pit",
    effect: "falling in causes damage and drops to lower level",
    isPassable: true,
    isInteractive: false,
    isDangerous: true,
  },

  // Traps
  [ObjectType.OTRAPARROW]: {
    type: ObjectType.OTRAPARROW,
    name: "arrow trap",
    description: "an arrow trap",
    effect: "fires arrows when triggered (damage)",
    isPassable: true,
    isInteractive: false,
    isDangerous: true,
  },
  [ObjectType.OTRAPARROWIV]: {
    type: ObjectType.OTRAPARROWIV,
    name: "arrow trap",
    description: "an arrow trap",
    effect: "invisible arrow trap (damage)",
    isPassable: true,
    isInteractive: false,
    isDangerous: true,
  },
  [ObjectType.ODARTRAP]: {
    type: ObjectType.ODARTRAP,
    name: "dart trap",
    description: "a dart trap",
    effect: "fires poisoned darts when triggered",
    isPassable: true,
    isInteractive: false,
    isDangerous: true,
  },
  [ObjectType.OIVDARTRAP]: {
    type: ObjectType.OIVDARTRAP,
    name: "dart trap",
    description: "a dart trap",
    effect: "invisible dart trap",
    isPassable: true,
    isInteractive: false,
    isDangerous: true,
  },
  [ObjectType.OTRAPDOOR]: {
    type: ObjectType.OTRAPDOOR,
    name: "trapdoor",
    description: "a trapdoor",
    effect: "opening causes fall to lower dungeon level",
    isPassable: true,
    isInteractive: false,
    isDangerous: true,
  },
  [ObjectType.OIVTRAPDOOR]: {
    type: ObjectType.OIVTRAPDOOR,
    name: "trapdoor",
    description: "a trapdoor",
    effect: "invisible trapdoor",
    isPassable: true,
    isInteractive: false,
    isDangerous: true,
  },
  [ObjectType.OIVTELETRAP]: {
    type: ObjectType.OIVTELETRAP,
    name: "teleport trap",
    description: "a teleport trap",
    effect: "invisible teleportation trap",
    isPassable: true,
    isInteractive: false,
    isDangerous: true,
  },

  // Containers
  [ObjectType.OCHEST]: {
    type: ObjectType.OCHEST,
    name: "chest",
    description: "a chest",
    effect: "open to find treasure or traps",
    isPassable: true,
    isInteractive: true,
    isDangerous: true,
  },

  // Books and Knowledge
  [ObjectType.OBOOK]: {
    type: ObjectType.OBOOK,
    name: "book",
    description: "a book",
    effect: "read to learn a spell or gain knowledge",
    isPassable: true,
    isInteractive: true,
  },

  // Food
  [ObjectType.OCOOKIE]: {
    type: ObjectType.OCOOKIE,
    name: "fortune cookie",
    description: "a fortune cookie",
    effect: "eat to receive a fortune message",
    isPassable: true,
    isInteractive: true,
  },

  // Structures
  [ObjectType.OENTRANCE]: {
    type: ObjectType.OENTRANCE,
    name: "dungeon entrance",
    description: "the dungeon entrance",
    effect: "exit to surface (bring orb for victory)",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OHOME]: {
    type: ObjectType.OHOME,
    name: "home",
    description: "your home",
    effect: "provides healing and rest",
    isPassable: true,
    isInteractive: true,
  },

  // Special Locations
  [ObjectType.OTRADEPOST]: {
    type: ObjectType.OTRADEPOST,
    name: "trading post",
    description: "the local trading post",
    effect: "enter to trade and buy items",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OLRS]: {
    type: ObjectType.OLRS,
    name: "Larn Revenue Service",
    description: "the Larn Revenue Service",
    effect: "tax collection - beware!",
    isPassable: true,
    isInteractive: true,
  },

  // Spheres and Magical Effects
  [ObjectType.OANNIHILATION]: {
    type: ObjectType.OANNIHILATION,
    name: "sphere of annihilation",
    description: "a sphere of annihilation",
    effect: "destroys everything in its path (instant death)",
    isPassable: false,
    isInteractive: false,
    isDangerous: true,
    isSpecial: true,
  },

  // Volcano Features
  [ObjectType.OVOLUP]: {
    type: ObjectType.OVOLUP,
    name: "volcanic shaft",
    description: "the base of a volcanic shaft",
    effect: "leads to upper volcano level",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OVOLDOWN]: {
    type: ObjectType.OVOLDOWN,
    name: "volcanic shaft",
    description: "a volcanic shaft leaning downward",
    effect: "leads to lower volcano level",
    isPassable: true,
    isInteractive: true,
  },

  // Doors
  [ObjectType.OOPENDOOR]: {
    type: ObjectType.OOPENDOOR,
    name: "open door",
    description: "an open door",
    effect: "passage between rooms",
    isPassable: true,
    isInteractive: false,
  },
  [ObjectType.OCLOSEDDOOR]: {
    type: ObjectType.OCLOSEDDOOR,
    name: "closed door",
    description: "a closed door",
    effect: "blocks passage - can be opened",
    isPassable: false,
    isInteractive: true,
  },

  // Walls
  [ObjectType.OWALL]: {
    type: ObjectType.OWALL,
    name: "wall",
    description: "a wall",
    effect: "blocks movement",
    isPassable: false,
    isInteractive: false,
  },

  // Gold
  [ObjectType.OGOLDPILE]: {
    type: ObjectType.OGOLDPILE,
    name: "gold",
    description: "gold",
    effect: "pick up for currency",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OKGOLD]: {
    type: ObjectType.OKGOLD,
    name: "gold",
    description: "gold",
    effect: "pick up for currency (king's treasure)",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.ODGOLD]: {
    type: ObjectType.ODGOLD,
    name: "gold",
    description: "gold",
    effect: "pick up for currency (dragon's hoard)",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OMAXGOLD]: {
    type: ObjectType.OMAXGOLD,
    name: "gold",
    description: "gold",
    effect: "pick up for currency (maximum pile)",
    isPassable: true,
    isInteractive: true,
  },

  // Equipment (Armor)
  [ObjectType.OPLATE]: {
    type: ObjectType.OPLATE,
    name: "plate mail",
    description: "plate mail",
    effect: "wear for armor protection",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OCHAIN]: {
    type: ObjectType.OCHAIN,
    name: "chain mail",
    description: "chain mail",
    effect: "wear for armor protection",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OLEATHER]: {
    type: ObjectType.OLEATHER,
    name: "leather armor",
    description: "leather armor",
    effect: "wear for armor protection",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSTUDLEATHER]: {
    type: ObjectType.OSTUDLEATHER,
    name: "studded leather armor",
    description: "studded leather armor",
    effect: "wear for armor protection",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSPLINT]: {
    type: ObjectType.OSPLINT,
    name: "splint mail",
    description: "splint mail",
    effect: "wear for armor protection",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OPLATEARMOR]: {
    type: ObjectType.OPLATEARMOR,
    name: "plate armor",
    description: "plate armor",
    effect: "wear for armor protection",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSSPLATE]: {
    type: ObjectType.OSSPLATE,
    name: "stainless plate armor",
    description: "stainless plate armor",
    effect: "wear for armor protection",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSHIELD]: {
    type: ObjectType.OSHIELD,
    name: "shield",
    description: "a shield",
    effect: "wear for additional armor protection",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OELVENCHAIN]: {
    type: ObjectType.OELVENCHAIN,
    name: "elven chain",
    description: "elven chain",
    effect: "legendary armor - excellent protection",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },

  // Equipment (Weapons)
  [ObjectType.ODAGGER]: {
    type: ObjectType.ODAGGER,
    name: "dagger",
    description: "a dagger",
    effect: "wield for combat",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSPEAR]: {
    type: ObjectType.OSPEAR,
    name: "spear",
    description: "a spear",
    effect: "wield for combat",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OBATTLEAXE]: {
    type: ObjectType.OBATTLEAXE,
    name: "battle axe",
    description: "a battle axe",
    effect: "wield for combat",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OLONGSWORD]: {
    type: ObjectType.OLONGSWORD,
    name: "longsword",
    description: "a longsword",
    effect: "wield for combat",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.O2SWORD]: {
    type: ObjectType.O2SWORD,
    name: "two-handed sword",
    description: "a two-handed sword",
    effect: "wield for combat",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSWORD]: {
    type: ObjectType.OSWORD,
    name: "sunsword",
    description: "a sunsword",
    effect: "legendary weapon - powerful combat",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OLANCE]: {
    type: ObjectType.OLANCE,
    name: "lance of death",
    description: "a lance of death",
    effect: "legendary weapon - massive damage",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OSWORDofSLASHING]: {
    type: ObjectType.OSWORDofSLASHING,
    name: "sword of slashing",
    description: "a sword of slashing",
    effect: "legendary weapon - enhanced slashing damage",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OHAMMER]: {
    type: ObjectType.OHAMMER,
    name: "Bessman's flailing hammer",
    description: "Bessman's flailing hammer",
    effect: "legendary weapon - powerful blunt force",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OVORPAL]: {
    type: ObjectType.OVORPAL,
    name: "Vorpal Blade",
    description: "Vorpal Blade",
    effect: "artifact weapon - instant death on critical hit",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OSLAYER]: {
    type: ObjectType.OSLAYER,
    name: "Slayer",
    description: "Slayer",
    effect: "artifact weapon - extra damage to all monsters",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OHSWORD]: {
    type: ObjectType.OHSWORD,
    name: "longsword",
    description: "a longsword",
    effect: "wield for combat",
    isPassable: true,
    isInteractive: true,
  },

  // Rings
  [ObjectType.ORINGOFEXTRA]: {
    type: ObjectType.ORINGOFEXTRA,
    name: "ring of extra regeneration",
    description: "a ring of extra regeneration",
    effect: "wear to regenerate HP faster",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OREGENRING]: {
    type: ObjectType.OREGENRING,
    name: "ring of regeneration",
    description: "a ring of regeneration",
    effect: "wear to regenerate HP",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OPROTRING]: {
    type: ObjectType.OPROTRING,
    name: "ring of protection",
    description: "a ring of protection",
    effect: "wear for protection bonus",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OENERGYRING]: {
    type: ObjectType.OENERGYRING,
    name: "energy ring",
    description: "an energy ring",
    effect: "wear to gain spell points",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.ODEXRING]: {
    type: ObjectType.ODEXRING,
    name: "ring of dexterity",
    description: "a ring of dexterity",
    effect: "wear to increase dexterity",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSTRRING]: {
    type: ObjectType.OSTRRING,
    name: "ring of strength",
    description: "a ring of strength",
    effect: "wear to increase strength",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OCLEVERRING]: {
    type: ObjectType.OCLEVERRING,
    name: "ring of cleverness",
    description: "a ring of cleverness",
    effect: "wear to increase intelligence",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.ODAMRING]: {
    type: ObjectType.ODAMRING,
    name: "ring of increase damage",
    description: "a ring of increase damage",
    effect: "wear to increase damage output",
    isPassable: true,
    isInteractive: true,
  },

  // Other Equipment
  [ObjectType.OBELT]: {
    type: ObjectType.OBELT,
    name: "belt of striking",
    description: "a belt of striking",
    effect: "wear for combat bonus",
    isPassable: true,
    isInteractive: true,
  },

  // Magic Items
  [ObjectType.OPOTION]: {
    type: ObjectType.OPOTION,
    name: "magic potion",
    description: "a magic potion",
    effect: "drink for magical effect",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSCROLL]: {
    type: ObjectType.OSCROLL,
    name: "magic scroll",
    description: "a magic scroll",
    effect: "read to cast spell or gain effect",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OAMULET]: {
    type: ObjectType.OAMULET,
    name: "amulet of invisibility",
    description: "an amulet of invisibility",
    effect: "wear to become invisible",
    isPassable: true,
    isInteractive: true,
  },

  // Artifacts
  [ObjectType.OORBOFDRAGON]: {
    type: ObjectType.OORBOFDRAGON,
    name: "orb of dragon slaying",
    description: "an orb of dragon slaying",
    effect: "triples damage vs dragons",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OSPIRITSCARAB]: {
    type: ObjectType.OSPIRITSCARAB,
    name: "scarab of negate spirit",
    description: "a scarab of negate spirit",
    effect: "protection from spirit creatures",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OCUBEofUNDEAD]: {
    type: ObjectType.OCUBEofUNDEAD,
    name: "cube of undead control",
    description: "a cube of undead control",
    effect: "controls undead monsters",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.ONOTHEFT]: {
    type: ObjectType.ONOTHEFT,
    name: "device of antitheft",
    description: "device of theft prevention",
    effect: "prevents leprechaun theft",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },

  // Gems
  [ObjectType.ODIAMOND]: {
    type: ObjectType.ODIAMOND,
    name: "diamond",
    description: "a brilliant diamond",
    effect: "pick up for high value",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.ORUBY]: {
    type: ObjectType.ORUBY,
    name: "ruby",
    description: "a ruby",
    effect: "pick up for high value",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OEMERALD]: {
    type: ObjectType.OEMERALD,
    name: "emerald",
    description: "an enchanting emerald",
    effect: "pick up for high value",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OSAPPHIRE]: {
    type: ObjectType.OSAPPHIRE,
    name: "sapphire",
    description: "a sparkling sapphire",
    effect: "pick up for high value",
    isPassable: true,
    isInteractive: true,
  },

  // Miscellaneous
  [ObjectType.OURN]: {
    type: ObjectType.OURN,
    name: "urn",
    description: "an urn",
    effect: "examine for secrets",
    isPassable: true,
    isInteractive: true,
  },
  [ObjectType.OBRASSLAMP]: {
    type: ObjectType.OBRASSLAMP,
    name: "brass lamp",
    description: "a brass lamp",
    effect: "rub for magical effect",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OHANDofFEAR]: {
    type: ObjectType.OHANDofFEAR,
    name: "hand of fear",
    description: "a hand of fear",
    effect: "terrifying artifact - use with caution",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OSPHTAILSMAN]: {
    type: ObjectType.OSPHTAILSMAN,
    name: "talisman of the sphere",
    description: "a talisman of the sphere",
    effect: "controls sphere of annihilation",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OWWAND]: {
    type: ObjectType.OWWAND,
    name: "wand of wonder",
    description: "a wand of wonder",
    effect: "zap for random magical effect",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
  [ObjectType.OPSTAFF]: {
    type: ObjectType.OPSTAFF,
    name: "staff of power",
    description: "a staff of power",
    effect: "wield for magical combat bonus",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },

  // Floor
  [ObjectType.OPUDDLE]: {
    type: ObjectType.OPUDDLE,
    name: "puddle",
    description: "a puddle",
    effect: "water on the floor",
    isPassable: true,
    isInteractive: false,
  },

  // Dungeon shrine
  [ObjectType.OSHRINE]: {
    type: ObjectType.OSHRINE,
    name: "shrine",
    description: "a glowing shrine of power",
    effect: "grants temporary HP boost and stat increase",
    isPassable: true,
    isInteractive: true,
    isSpecial: true,
  },
};

// Get object definition by type
export function getObjectDef(type: ObjectType): ObjectDef | undefined {
  return OBJECTS[type];
}

// Check if object blocks movement
export function isBlocking(type: ObjectType): boolean {
  const obj = OBJECTS[type];
  return obj ? !obj.isPassable : false;
}

// Check if object is interactive
export function isInteractive(type: ObjectType): boolean {
  const obj = OBJECTS[type];
  return obj ? obj.isInteractive : false;
}

// Check if object is dangerous
export function isDangerous(type: ObjectType): boolean {
  const obj = OBJECTS[type];
  return obj ? obj.isDangerous === true : false;
}
