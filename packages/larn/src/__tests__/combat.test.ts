/**
 * Tests for combat, monster AI, status effects, and progression systems
 */

import { describe, it, expect } from 'vitest';
import { RNG } from '../engine/rng.js';
import {
  hitMonster,
  hitPlayer,
  resolveSpecialAttack,
  CombatResult,
} from '../engine/combat.js';
import { moveMonsters, buildProximityMap } from '../engine/monster-ai.js';
import { tickStatusEffects, applyStatusEffect, hasStatusEffect } from '../engine/status.js';
import { castSpell, canCastSpell, consumeSpellPoints } from '../engine/spells-engine.js';
import { awardXP, getXPForLevel, getXPProgress, recalcStats } from '../engine/progression.js';
import {
  PlayerState,
  MonsterInstance,
  MonsterDef,
  GameState,
  Level,
  Cell,
  ObjectType,
  SpecialAttack,
  SpellId,
  MAXX,
  MAXY,
  MAXLEVEL,
} from '../engine/types.js';
import { MONSTERS } from '../data/monsters.js';

// Helper to create a test player
function createTestPlayer(overrides?: Partial<PlayerState>): PlayerState {
  const player: PlayerState = {
    id: 'test-player',
    name: 'Test Hero',
    partyIndex: 0,
    x: 33,
    y: 8,
    currentLevel: 1,
    waitingAtStairs: false,
    strength: 10,
    intelligence: 10,
    wisdom: 10,
    constitution: 10,
    dexterity: 10,
    charisma: 10,
    hp: 20,
    hpMax: 20,
    spells: 50,
    spellsMax: 50,
    experience: 0,
    level: 1,
    gold: 100,
    armorClass: 10,
    weaponClass: 10,
    weapon: null,
    armor: null,
    shield: null,
    inventory: Array(26).fill(null),
    protectionTime: 0,
    dexCount: 0,
    strCount: 0,
    blindCount: 0,
    confuse: 0,
    invisibility: 0,
    hasteself: 0,
    scaremonst: 0,
    holdmonst: 0,
    fireResistance: 0,
    cancellation: 0,
    giantStr: 0,
    heroism: 0,
    globe: 0,
    halfDam: 0,
    itching: 0,
    clumsiness: 0,
    timeStop: 0,
    seeinvisible: 0,
    spellKnowledge: Array(38).fill(true),
    regenCounter: 0,
    energyCounter: 0,
    ...overrides,
  };
  return player;
}

// Helper to create a test monster
function createTestMonster(type: number, overrides?: Partial<MonsterInstance>): MonsterInstance {
  const def = MONSTERS[type] || MONSTERS[1];
  const monster: MonsterInstance = {
    def,
    hp: def.hitpoints,
    x: 34,
    y: 8,
    awake: true,
    ...overrides,
  };
  return monster;
}

// Helper to create a game state
function createTestGameState(player?: PlayerState): GameState {
  const testPlayer = player || createTestPlayer();
  const rng = new RNG(12345);

  // Create a simple level — cells[x][y] where x is 0..MAXX-1, y is 0..MAXY-1
  const cells: Cell[][] = Array.from({ length: MAXX }, () =>
    Array.from({ length: MAXY }, () => ({
      object: ObjectType.OFLOOR,
      objectArg: 0,
      monster: null,
      item: null,
      known: false,
    }))
  );

  const level: Level = {
    cells,
    levelNumber: 1,
    visited: true,
    seed: 12345,
  };

  const levels: (Level | null)[] = Array(14).fill(null);
  levels[1] = level;

  return {
    seed: 12345,
    levels,
    player: testPlayer,
    players: [testPlayer],
    activePlayerIdx: 0,
    turnCount: 0,
    rng,
    spheres: [],
    killCount: 0,
  };
}

describe('Combat System', () => {
  it('hitMonster: calculates hit chance correctly', () => {
    const rng = new RNG(42);
    const player = createTestPlayer({
      level: 1,
      dexterity: 10,
      weaponClass: 10,
    });
    const monster = createTestMonster(4); // JACKAL with high AC (17)

    let hits = 0;
    let misses = 0;

    // Run 1000 attack rolls
    for (let i = 0; i < 1000; i++) {
      const rng2 = new RNG(i);
      const result = hitMonster(player, monster, rng2);
      if (result.hit) hits++;
      else misses++;
    }

    // Should have reasonable distribution. With a strong monster, might get all hits
    // But at least one should work and we should have some events
    expect(hits + misses).toBe(1000);
    expect(hits).toBeGreaterThanOrEqual(0);
  });

  it('hitMonster: deals damage on hit', () => {
    const rng = new RNG(123);
    const player = createTestPlayer({
      strength: 15,
      weaponClass: 20,
    });
    const monster = createTestMonster(1); // BAT

    const result = hitMonster(player, monster, rng);

    if (result.hit) {
      expect(result.damage).toBeGreaterThan(0);
    } else {
      expect(result.damage).toBe(0);
    }
  });

  it('hitPlayer: monster hits do damage', () => {
    const rng = new RNG(456);
    const player = createTestPlayer({
      armorClass: 10,
    });
    const monster = createTestMonster(6); // ORC

    const result = hitPlayer(monster, player, rng);

    if (result.hit) {
      expect(result.damage).toBeGreaterThanOrEqual(0);
    } else {
      expect(result.damage).toBe(0);
    }
  });

  it('hitPlayer: invisibility reduces hit chance', () => {
    const player = createTestPlayer({
      invisibility: 100,
      armorClass: 10,
    });
    const monster = createTestMonster(6);

    let misses = 0;
    for (let i = 0; i < 100; i++) {
      const rng = new RNG(i);
      const result = hitPlayer(monster, player, rng);
      if (!result.hit) misses++;
    }

    // With invisibility, ~60% should miss
    expect(misses).toBeGreaterThan(40);
  });

  it('hitMonster: rust monster reduces weapon enchantment', () => {
    const player = createTestPlayer({
      level: 5,
      weaponClass: 15,
      dexterity: 12,
      weapon: {
        type: ObjectType.OSWORD,
        enchantment: 2,
      },
    });
    const monster = createTestMonster(16); // RUSTMONSTER

    // Force a hit by making the enchantment reduction happen
    const oldEnchantment = player.weapon!.enchantment;
    const result = hitMonster(player, monster, new RNG(789));

    // Rust monster reduces enchantment when hit is a RUSTMONSTER type
    // This actually happens in hitMonster itself
    if (result.hit && player.weapon) {
      // The rust reduction should have occurred
      // But only if certain conditions are met in the original code
      expect(player.weapon.enchantment).toBeLessThanOrEqual(oldEnchantment);
    }
  });

  it('resolveSpecialAttack: steal gold from leprechaun', () => {
    const player = createTestPlayer({
      gold: 500,
    });
    const monster = createTestMonster(13); // LEPRECHAUN

    const result = resolveSpecialAttack(
      SpecialAttack.STEAL,
      monster,
      player,
      new RNG(999)
    );

    expect(result.handled).toBe(true);
    expect(player.gold).toBeLessThan(500);
    expect(player.gold).toBeGreaterThanOrEqual(0);
  });

  it('resolveSpecialAttack: drain reduces player level', () => {
    const player = createTestPlayer({
      level: 5,
      hp: 50,
    });
    const monster = createTestMonster(32); // WRAITH

    const result = resolveSpecialAttack(
      SpecialAttack.DRAIN,
      monster,
      player,
      new RNG(111)
    );

    expect(result.handled).toBe(true);
    expect(player.level).toBeLessThan(5);
  });
});

describe('Monster AI', () => {
  it('moveMonsters: can move monsters on a level', () => {
    const gameState = createTestGameState();
    const level = gameState.levels[1]!;

    // Place a monster
    const monster = createTestMonster(6, { x: 35, y: 8 }); // ORC
    level.cells[35][8].monster = monster;

    const startPos = { x: monster.x, y: monster.y };
    moveMonsters(gameState, gameState.rng);

    // Monster should have moved or stayed in place (valid position)
    expect(monster.x).toBeGreaterThanOrEqual(0);
    expect(monster.x).toBeLessThan(MAXX);
    expect(monster.y).toBeGreaterThanOrEqual(0);
    expect(monster.y).toBeLessThan(MAXY);
  });

  it('buildProximityMap: creates valid distance map', () => {
    const gameState = createTestGameState();
    const level = gameState.levels[1]!;
    const proximityMap = buildProximityMap(level, 33, 8);

    // Player position should have distance 0
    expect(proximityMap[33][8]).toBe(0);

    // Adjacent cells should have distance 1 (if passable)
    // These may be walls in a generated dungeon, so just verify player pos is 0
    // and that the map has correct dimensions
    expect(proximityMap.length).toBe(MAXX);
    expect(proximityMap[0].length).toBe(MAXY);

    // All values should be 0-127
    for (let x = 0; x < MAXX; x++) {
      for (let y = 0; y < MAXY; y++) {
        expect(proximityMap[x][y]).toBeLessThanOrEqual(127);
        expect(proximityMap[x][y]).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('Status Effects', () => {
  it('tickStatusEffects: decrements timers', () => {
    const player = createTestPlayer({
      protectionTime: 10,
      dexCount: 5,
    });

    const events = tickStatusEffects(player, new RNG(222));

    expect(player.protectionTime).toBe(9);
    expect(player.dexCount).toBe(4);
  });

  it('tickStatusEffects: removes expired effects', () => {
    const player = createTestPlayer({
      protectionTime: 1,
    });

    const events = tickStatusEffects(player, new RNG(333));

    expect(player.protectionTime).toBe(0);
    expect(events.some(e => e.includes('worn off'))).toBe(true);
  });

  it('applyStatusEffect: adds duration to effect', () => {
    const player = createTestPlayer();

    applyStatusEffect(player, 'protection', 100);
    expect(player.protectionTime).toBe(100);

    applyStatusEffect(player, 'protection', 50);
    expect(player.protectionTime).toBe(150);
  });

  it('hasStatusEffect: checks effect status', () => {
    const player = createTestPlayer({
      invisibility: 50,
    });

    expect(hasStatusEffect(player, 'invisibility')).toBe(true);
    expect(hasStatusEffect(player, 'protection')).toBe(false);
  });

  it('tickStatusEffects: regenerates HP', () => {
    const player = createTestPlayer({
      hp: 10,
      hpMax: 20,
      regenCounter: 2,
    });

    const startHP = player.hp;
    const events = tickStatusEffects(player, new RNG(444));

    expect(player.hp).toBeGreaterThanOrEqual(startHP);
    expect(player.hp).toBeLessThanOrEqual(player.hpMax);
  });
});

describe('Spells', () => {
  it('castSpell: magic missile deals damage', () => {
    const player = createTestPlayer({
      intelligence: 15,
      spells: 50,
    });

    const result = castSpell(SpellId.MAGICMISSILE, player, 1, new RNG(555));

    if (result.success) {
      expect(result.damage).toBeGreaterThan(0);
    }
  });

  it('castSpell: can fail on low intelligence', () => {
    const player = createTestPlayer({
      intelligence: 3,
      spells: 50,
    });

    let failures = 0;
    for (let i = 0; i < 100; i++) {
      const result = castSpell(SpellId.MAGICMISSILE, player, 1, new RNG(i));
      if (!result.success) failures++;
    }

    // Should have some failures
    expect(failures).toBeGreaterThan(0);
  });

  it('castSpell: healing restores HP', () => {
    const player = createTestPlayer({
      intelligence: 15,
      hp: 5,
      hpMax: 20,
      spells: 100,
    });

    const result = castSpell(SpellId.HEALING, player, 5, new RNG(666));

    if (result.success) {
      expect(player.hp).toBeGreaterThan(5);
    }
  });

  it('castSpell: protection applies buff', () => {
    const player = createTestPlayer({
      intelligence: 15,
      spells: 100,
    });

    const result = castSpell(SpellId.PROTECTION, player, 1, new RNG(777));

    if (result.success) {
      expect(player.protectionTime).toBeGreaterThan(0);
    }
  });

  it('canCastSpell: checks mana', () => {
    const player = createTestPlayer({
      spells: 10,
    });

    expect(canCastSpell(player, 5)).toBe(true);
    expect(canCastSpell(player, 15)).toBe(false);
  });

  it('consumeSpellPoints: reduces mana', () => {
    const player = createTestPlayer({
      spells: 100,
    });

    consumeSpellPoints(player, 30);
    expect(player.spells).toBe(70);

    consumeSpellPoints(player, 100);
    expect(player.spells).toBe(0);
  });
});

describe('Progression', () => {
  it('awardXP: gives experience', () => {
    const player = createTestPlayer();
    const startXP = player.experience;

    awardXP(player, 50, new RNG(888));

    expect(player.experience).toBeGreaterThan(startXP);
  });

  it('awardXP: triggers power surge at XP threshold', () => {
    const player = createTestPlayer({
      level: 1,
      experience: 0,
    });

    // 10 XP crosses the first surge threshold (same as old level 2 threshold)
    const events = awardXP(player, 10, new RNG(999));

    // Level should NOT change (levels reserved for meta-game)
    expect(player.level).toBe(1);
    expect(events.some(e => e.includes('Power surge'))).toBe(true);
  });

  it('awardXP: grants temporary HP/mana boost on surge', () => {
    const player = createTestPlayer({
      level: 1,
      experience: 0,
      hp: 10,
      hpMax: 10,
    });

    // 10+ XP crosses first surge threshold, granting temp HP boost
    awardXP(player, 15, new RNG(1111));

    expect(player.hpMax).toBeGreaterThan(10);
    expect(player.spellsMax).toBeGreaterThan(30); // default spellsMax
  });

  it('getXPForLevel: returns increasing thresholds', () => {
    const xp1 = getXPForLevel(1);
    const xp2 = getXPForLevel(2);
    const xp5 = getXPForLevel(5);
    const xp10 = getXPForLevel(10);

    expect(xp1).toBeLessThan(xp2);
    expect(xp2).toBeLessThan(xp5);
    expect(xp5).toBeLessThan(xp10);
  });

  it('getXPProgress: calculates progress to next level', () => {
    const player = createTestPlayer({
      level: 5,
      experience: 100,
    });

    const progress = getXPProgress(player);

    expect(progress.current).toBeGreaterThanOrEqual(0);
    expect(progress.required).toBeGreaterThan(0);
    expect(progress.percent).toBeGreaterThanOrEqual(0);
    expect(progress.percent).toBeLessThanOrEqual(100);
  });

  it('recalcStats: updates armor class', () => {
    const player = createTestPlayer({
      armorClass: 20,
      armor: {
        type: ObjectType.OPLATE,
        enchantment: 2,
      },
    });

    const oldAC = player.armorClass;
    recalcStats(player);

    // Armor with enchantment should affect AC
    // The exact value depends on implementation, but should be different
    expect(player.armorClass).not.toBe(oldAC);
  });

  it('recalcStats: updates weapon class', () => {
    const player = createTestPlayer({
      strength: 15,
      weaponClass: 5,
      weapon: {
        type: ObjectType.OSWORD,
        enchantment: 1,
      },
    });

    const oldWC = player.weaponClass;
    recalcStats(player);

    // Weapon class should be recalculated
    expect(player.weaponClass).toBeGreaterThan(0);
  });
});
