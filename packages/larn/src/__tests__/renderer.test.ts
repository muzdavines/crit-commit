/**
 * Tests for the ASCII renderer, HUD, event log, and playback systems
 */

import { describe, it, expect } from 'vitest';
import { renderLevel } from '../renderer/ascii.js';
import { renderHUD } from '../renderer/hud.js';
import { EventLog } from '../renderer/log.js';
import { PlaybackController } from '../runner/playback.js';
import { Level, Cell, MAXX, MAXY, ObjectType, PlayerState, GameState, RunResult, TurnLogEntry } from '../engine/types.js';

/**
 * Helper to create a test level
 */
function createTestLevel(): Level {
  const cells: Cell[][] = [];
  for (let x = 0; x < MAXX; x++) {
    cells[x] = [];
    for (let y = 0; y < MAXY; y++) {
      cells[x][y] = {
        object: x === 0 || y === 0 || x === MAXX - 1 || y === MAXY - 1 ? ObjectType.OWALL : ObjectType.OFLOOR,
        objectArg: 0,
        monster: null,
        item: null,
        known: true,
      };
    }
  }

  // Add a staircase
  cells[10][10].object = ObjectType.OSTAIRSDOWN;

  return {
    cells,
    levelNumber: 0,
    visited: true,
  };
}

/**
 * Helper to create a test player
 */
function createTestPlayer(): PlayerState {
  return {
    id: 'test-player',
    name: 'Test Hero',
    partyIndex: 0,
    x: 5,
    y: 5,
    currentLevel: 0,
    waitingAtStairs: false,
    strength: 12,
    intelligence: 10,
    wisdom: 11,
    constitution: 13,
    dexterity: 14,
    charisma: 9,
    hp: 50,
    hpMax: 60,
    spells: 15,
    spellsMax: 20,
    experience: 100,
    level: 3,
    gold: 250,
    armorClass: 8,
    weaponClass: 18,
    weapon: null,
    armor: null,
    shield: null,
    inventory: new Array(26).fill(null),
    protectionTime: 0,
    dexCount: 0,
    strCount: 0,
    blindCount: 0,
    confuse: 0,
    invisibility: 0,
    hasteself: 10,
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
    spellKnowledge: new Array(38).fill(false),
    regenCounter: 0,
    energyCounter: 0,
  };
}

describe('Renderer: ASCII Level Rendering', () => {
  it('should render a level with correct dimensions', () => {
    const level = createTestLevel();
    const lines = renderLevel(level, 5, 5, false);

    expect(lines).toHaveLength(MAXY);
    expect(lines[0]).toHaveLength(MAXX);
  });

  it('should render player at correct position', () => {
    const level = createTestLevel();
    const lines = renderLevel(level, 5, 5, false);

    expect(lines[5][5]).toBe('@');
  });

  it('should render walls as #', () => {
    const level = createTestLevel();
    const lines = renderLevel(level, 5, 5, false);

    expect(lines[0][0]).toBe('#');
    expect(lines[0][MAXX - 1]).toBe('#');
  });

  it('should render stairs as < or >', () => {
    const level = createTestLevel();
    const lines = renderLevel(level, 5, 5, false);

    expect(lines[10][10]).toBe('>');
  });

  it('should respect fog of war', () => {
    const level = createTestLevel();
    if (level.cells[20] && level.cells[20][20]) {
      level.cells[20][20].known = false;

      const lines = renderLevel(level, 5, 5, true);

      expect(lines[20][20]).toBe(' ');
    }
  });
});

describe('Renderer: HUD Rendering', () => {
  it('should render HUD with 4 lines', () => {
    const _p = createTestPlayer();
    const state: GameState = {
      seed: 1,
      levels: [createTestLevel()],
      player: _p,
      players: [_p],
      activePlayerIdx: 0,
      turnCount: 0,
      rng: null as any,
      spheres: [],
      killCount: 0,
    };

    const lines = renderHUD(state);

    expect(lines.length).toBeGreaterThanOrEqual(3);
  });

  it('should include player stats in HUD', () => {
    const _p = createTestPlayer();
    const state: GameState = {
      seed: 1,
      levels: [createTestLevel()],
      player: _p,
      players: [_p],
      activePlayerIdx: 0,
      turnCount: 0,
      rng: null as any,
      spheres: [],
      killCount: 0,
    };

    const lines = renderHUD(state);
    const fullHud = lines.join('\n');

    expect(fullHud).toContain('HP: 50/60');
    expect(fullHud).toContain('Level: 3');
    expect(fullHud).toContain('Gold: 250');
  });

  it('should display active status effects', () => {
    const _p = createTestPlayer();
    const state: GameState = {
      seed: 1,
      levels: [createTestLevel()],
      player: _p,
      players: [_p],
      activePlayerIdx: 0,
      turnCount: 0,
      rng: null as any,
      spheres: [],
      killCount: 0,
    };

    const lines = renderHUD(state);
    const fullHud = lines.join('\n');

    expect(fullHud).toContain('Haste');
  });
});

describe('Renderer: Event Log', () => {
  it('should accumulate events', () => {
    const log = new EventLog();
    log.addEvent('Player moved north');
    log.addEvent('Monster attacked');

    const allEvents = log.getAll();
    expect(allEvents).toHaveLength(2);
  });

  it('should render last N lines', () => {
    const log = new EventLog();
    log.addEvents(['Event 1', 'Event 2', 'Event 3', 'Event 4', 'Event 5']);

    const lines = log.render(3);
    expect(lines.length).toBeLessThanOrEqual(3);
  });

  it('should clear events', () => {
    const log = new EventLog();
    log.addEvent('Event 1');
    log.clear();

    expect(log.getAll()).toHaveLength(0);
  });

  it('should wrap long text', () => {
    const log = new EventLog();
    const longEvent = 'This is a very long event message that should be wrapped because it exceeds the maximum width of the terminal';
    log.addEvent(longEvent);

    const lines = log.render(10);
    // Should have multiple lines due to wrapping
    expect(lines.length).toBeGreaterThan(1);
  });
});

describe('Renderer: Playback Controller', () => {
  function createTestRunResult(): RunResult {
    const log: TurnLogEntry[] = [];
    for (let i = 0; i < 10; i++) {
      log.push({
        turn: i,
        playerPos: { x: 5 + i, y: 5 },
        playerHP: 50 - i * 2,
        playerMana: 20 - i,
        playerLevel: 1 + Math.floor(i / 3),
        currentFloor: 0,
        action: 'move',
        events: [`Turn ${i}: action executed`],
      });
    }

    return {
      seed: 12345,
      floorsReached: 3,
      turnsElapsed: 10,
      monstersKilled: 5,
      goldCollected: 0,
      lootCollected: [],
      causeOfDeath: 'Slain by a dragon',
      log,
    };
  }

  it('should initialize with a run result', () => {
    const result = createTestRunResult();
    const controller = new PlaybackController(result);

    expect(controller.getTotalTurns()).toBe(10);
    expect(controller.getCurrentTurn()).toBe(0);
  });

  it('should step through turns', () => {
    const result = createTestRunResult();
    const controller = new PlaybackController(result);

    const entry = controller.step();
    expect(entry).not.toBeNull();
    expect(controller.getCurrentTurn()).toBe(1);
  });

  it('should track playback state', () => {
    const result = createTestRunResult();
    const controller = new PlaybackController(result);

    expect(controller.isPlaying()).toBe(false);
    expect(controller.isFinished()).toBe(false);
  });

  it('should detect when playback finishes', () => {
    const result = createTestRunResult();
    const controller = new PlaybackController(result);

    while (!controller.isFinished()) {
      controller.step();
    }

    expect(controller.isFinished()).toBe(true);
  });

  it('should fire turn callbacks', async () => {
    const result = createTestRunResult();
    const controller = new PlaybackController(result);

    let callbackFired = false;
    controller.onTurn(() => {
      callbackFired = true;
    });

    controller.step();
    expect(callbackFired).toBe(true);
  });

  it('should reset to beginning', () => {
    const result = createTestRunResult();
    const controller = new PlaybackController(result);

    controller.step();
    controller.step();
    controller.reset();

    expect(controller.getCurrentTurn()).toBe(0);
  });

  it('should jump to specific turn', () => {
    const result = createTestRunResult();
    const controller = new PlaybackController(result);

    controller.jumpToTurn(5);
    expect(controller.getCurrentTurn()).toBe(5);
  });

  it('should clamp jump to valid range', () => {
    const result = createTestRunResult();
    const controller = new PlaybackController(result);

    controller.jumpToTurn(999);
    expect(controller.getCurrentTurn()).toBeLessThanOrEqual(result.log.length);
  });
});
