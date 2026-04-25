import { describe, it, expect, beforeEach } from 'vitest';
import {
  initMatch,
  drawCard,
  damageHero,
  healHero,
  damageMinion,
  applyEffect,
  playCard,
  attack,
  activateHeroPower,
  endTurn,
  computeOutcome,
  getCard,
  newBoardMinion,
  shuffle,
  buildPlayerDeck,
  _resetDataCache,
  STARTING_HULL,
  BOARD_SIZE_MAX,
} from '../server/battle-engine.js';
import {
  createCrewMember,
  Department,
  CCGCard,
  MatchState,
  AbilityEffect,
} from '../types.js';

// Deterministic RNG helper: returns provided values, cycles to 0.5.
function seq(...vals: number[]): () => number {
  let i = 0;
  return () => (i < vals.length ? vals[i++] : 0.5);
}

function mkCrew(dept: Department = Department.SECURITY) {
  const c = createCrewMember('test-crew', 'Test', dept);
  c.skills[Object.keys(c.skills)[0]] = 5; // unlock T2/T3
  return c;
}

function mkMatch(overrides: Partial<Parameters<typeof initMatch>[0]> = {}): MatchState {
  const crew = overrides.crew ?? mkCrew();
  return initMatch({
    crew,
    archetypeId: 'romulan_warbird',
    rng: overrides.rng ?? seq(),
    ...overrides,
  });
}

beforeEach(() => {
  _resetDataCache();
});

// ── Initialization ───────────────────────────────────

describe('initMatch', () => {
  it('creates a match with proper starting state', () => {
    const s = mkMatch();
    expect(s.player.hull).toBe(STARTING_HULL);
    expect(s.enemy.hull).toBe(STARTING_HULL);
    expect(s.player.mana).toBe(1);
    expect(s.player.maxMana).toBe(1);
    expect(s.enemy.maxMana).toBe(0); // hasn't had a turn yet
    expect(s.player.hand.length).toBe(3);
    expect(s.enemy.hand.length).toBe(3);
    expect(s.status).toBe('in_progress');
    expect(s.turn).toBe('player');
    expect(s.turnNumber).toBe(1);
  });

  it('fails for unknown archetype', () => {
    expect(() => initMatch({ crew: mkCrew(), archetypeId: 'invalid_archetype' })).toThrow();
  });

  it('player hero power matches department', () => {
    const sec = mkMatch({ crew: mkCrew(Department.SECURITY) });
    expect(sec.player.heroPower.name).toBe('Return Fire');
    const eng = mkMatch({ crew: mkCrew(Department.ENGINEERING) });
    expect(eng.player.heroPower.name).toBe('Reinforce');
  });
});

// ── Shuffle ──────────────────────────────────────────

describe('shuffle', () => {
  it('preserves all elements', () => {
    const out = shuffle([1, 2, 3, 4, 5], seq(0.1, 0.2, 0.3, 0.4));
    expect(out.sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('is deterministic given the same rng', () => {
    const a = shuffle([1, 2, 3, 4, 5], seq(0.1, 0.2, 0.3, 0.4));
    const b = shuffle([1, 2, 3, 4, 5], seq(0.1, 0.2, 0.3, 0.4));
    expect(a).toEqual(b);
  });
});

// ── Draw + fatigue ───────────────────────────────────

describe('drawCard', () => {
  it('draws a card from deck to hand', () => {
    const s = mkMatch();
    const before = s.player.hand.length;
    drawCard(s, 'player');
    expect(s.player.hand.length).toBe(before + 1);
  });

  it('triggers fatigue when deck is empty', () => {
    const s = mkMatch();
    s.player.deck = [];
    const hpBefore = s.player.hull;
    drawCard(s, 'player');
    expect(s.player.fatigueDamage).toBe(1);
    expect(s.player.hull).toBe(hpBefore - 1);
  });

  it('fatigue damage escalates', () => {
    const s = mkMatch();
    s.player.deck = [];
    drawCard(s, 'player'); // 1
    drawCard(s, 'player'); // 2
    drawCard(s, 'player'); // 3
    expect(s.player.fatigueDamage).toBe(3);
    expect(s.player.hull).toBe(STARTING_HULL - 1 - 2 - 3);
  });

  it('burns card when hand is full', () => {
    const s = mkMatch();
    s.player.hand = Array(10).fill(getCard('sec-tactical-ensign')!);
    const deckBefore = s.player.deck.length;
    drawCard(s, 'player');
    expect(s.player.hand.length).toBe(10);
    expect(s.player.deck.length).toBe(deckBefore - 1);
  });
});

// ── Hero damage + heal + armor ───────────────────────

describe('damageHero + healHero', () => {
  it('damage reduces hull', () => {
    const s = mkMatch();
    damageHero(s, 'player', 5);
    expect(s.player.hull).toBe(STARTING_HULL - 5);
  });

  it('armor absorbs damage first', () => {
    const s = mkMatch();
    s.player.armor = 3;
    damageHero(s, 'player', 5);
    expect(s.player.armor).toBe(0);
    expect(s.player.hull).toBe(STARTING_HULL - 2);
  });

  it('hull <= 0 sets defeat status', () => {
    const s = mkMatch();
    damageHero(s, 'player', 100);
    expect(s.status).toBe('defeat');
  });

  it('enemy hull <= 0 sets victory status', () => {
    const s = mkMatch();
    damageHero(s, 'enemy', 100);
    expect(s.status).toBe('victory');
  });

  it('heal cannot exceed hullMax', () => {
    const s = mkMatch();
    s.player.hull = 20;
    healHero(s, 'player', 100);
    expect(s.player.hull).toBe(STARTING_HULL);
  });
});

// ── Minion damage with keywords ──────────────────────

describe('damageMinion keywords', () => {
  it('shielded minion absorbs first damage', () => {
    const s = mkMatch();
    const shieldedCard: CCGCard = {
      id: 'test-shielded', name: 'Shielded', type: 'minion', cost: 2, department: 'neutral', tier: 1, rarity: 'common',
      attack: 2, health: 2, keywords: ['shielded'], text: '',
    };
    const m = newBoardMinion(shieldedCard);
    s.player.board.push(m);
    damageMinion(s, 'player', m, 5);
    expect(m.health).toBe(2); // shield absorbed
    expect(m.shieldedUsed).toBe(true);
    // second hit goes through
    damageMinion(s, 'player', m, 1);
    expect(m.health).toBe(1);
  });
});

// ── Play minion ──────────────────────────────────────

describe('playCard — minion', () => {
  it('plays a minion to the board, deducts mana', () => {
    const s = mkMatch();
    const crew = mkCrew();
    // Stock the hand with a known card
    const ensign = getCard('sec-tactical-ensign')!;
    s.player.hand = [{ ...ensign }];
    s.player.mana = 5;
    const r = playCard({ state: s, side: 'player', cardIndex: 0, crew });
    expect(r.ok).toBe(true);
    expect(s.player.board).toHaveLength(1);
    expect(s.player.board[0].name).toBe('Tactical Ensign');
    expect(s.player.mana).toBe(5 - ensign.cost);
    expect(s.player.hand).toHaveLength(0);
  });

  it('rejects if not enough mana', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const squad = getCard('sec-assault-squad')!;
    s.player.hand = [{ ...squad }];
    s.player.mana = 1;
    const r = playCard({ state: s, side: 'player', cardIndex: 0, crew });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('not_enough_mana');
  });

  it('rejects if board is full', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const ensign = getCard('sec-tactical-ensign')!;
    s.player.board = Array(BOARD_SIZE_MAX).fill(null).map(() => newBoardMinion(ensign));
    s.player.hand = [{ ...ensign }];
    s.player.mana = 5;
    const r = playCard({ state: s, side: 'player', cardIndex: 0, crew });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('board_full');
  });

  it('triggers Protocol (battlecry) on play', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const repair = getCard('eng-repair-team')!;
    s.player.hand = [{ ...repair }];
    s.player.mana = 5;
    s.player.hull = 20;
    playCard({ state: s, side: 'player', cardIndex: 0, crew });
    // Repair Team's protocol: restore 2 hull
    expect(s.player.hull).toBe(22);
  });

  it('minion without rapid_deploy is summoning sick', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const ensign = getCard('sec-tactical-ensign')!;
    s.player.hand = [{ ...ensign }];
    s.player.mana = 5;
    playCard({ state: s, side: 'player', cardIndex: 0, crew });
    expect(s.player.board[0].summoningSick).toBe(true);
  });

  it('rapid_deploy minion is not summoning sick', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const breaching = getCard('sec-breaching-team')!;
    s.player.hand = [{ ...breaching }];
    s.player.mana = 5;
    playCard({ state: s, side: 'player', cardIndex: 0, crew });
    expect(s.player.board[0].summoningSick).toBe(false);
  });
});

// ── Play spell ───────────────────────────────────────

describe('playCard — spell', () => {
  it('plays a targeted damage spell on an enemy minion', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const phaser = getCard('sec-hand-phaser')!;
    const targetCard = getCard('sec-tactical-ensign')!;
    const target = newBoardMinion(targetCard);
    s.enemy.board.push(target);
    s.player.hand = [{ ...phaser }];
    s.player.mana = 5;
    const r = playCard({ state: s, side: 'player', cardIndex: 0, target: target.instanceId, crew });
    expect(r.ok).toBe(true);
    // Phaser deals 2 damage; ensign has 2 hp → dies
    expect(s.enemy.board).toHaveLength(0);
  });

  it('rejects targeted spell without target', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const phaser = getCard('sec-hand-phaser')!;
    s.player.hand = [{ ...phaser }];
    s.player.mana = 5;
    const r = playCard({ state: s, side: 'player', cardIndex: 0, crew });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('target_required');
  });

  it('plays an untargeted AOE spell', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const sweep = getCard('sec-perimeter-sweep')!;
    const targetCard = getCard('sec-tactical-ensign')!;
    s.enemy.board = [newBoardMinion(targetCard), newBoardMinion(targetCard)];
    s.player.hand = [{ ...sweep }];
    s.player.mana = 5;
    const r = playCard({ state: s, side: 'player', cardIndex: 0, crew });
    expect(r.ok).toBe(true);
    // Each enemy takes 1, ensign has 2 hp, so both survive at 1 hp
    expect(s.enemy.board).toHaveLength(2);
    for (const m of s.enemy.board) expect(m.health).toBe(1);
  });
});

// ── Play weapon ──────────────────────────────────────

describe('playCard — weapon', () => {
  it('equips a weapon', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const bank = getCard('sec-phaser-bank')!;
    s.player.hand = [{ ...bank }];
    s.player.mana = 5;
    const r = playCard({ state: s, side: 'player', cardIndex: 0, crew });
    expect(r.ok).toBe(true);
    expect(s.player.weapon).toBeTruthy();
    expect(s.player.weapon!.attack).toBe(3);
    expect(s.player.weapon!.durability).toBe(2);
  });
});

// ── Attack ───────────────────────────────────────────

describe('attack', () => {
  it('minion attacks enemy hero for attack damage', () => {
    const s = mkMatch();
    const ensign = newBoardMinion(getCard('sec-tactical-ensign')!);
    ensign.summoningSick = false;
    s.player.board.push(ensign);
    const r = attack({ state: s, attackerSide: 'player', attackerId: ensign.instanceId, targetId: 'hero' });
    expect(r.ok).toBe(true);
    expect(s.enemy.hull).toBe(STARTING_HULL - ensign.attack);
  });

  it('rejects attacks from summoning-sick minions', () => {
    const s = mkMatch();
    const ensign = newBoardMinion(getCard('sec-tactical-ensign')!);
    s.player.board.push(ensign);
    const r = attack({ state: s, attackerSide: 'player', attackerId: ensign.instanceId, targetId: 'hero' });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('summoning_sick');
  });

  it('minion trade deals bidirectional damage', () => {
    const s = mkMatch();
    const pA = newBoardMinion(getCard('sec-assault-squad')!); // 4/4
    pA.summoningSick = false;
    s.player.board.push(pA);
    const eA = newBoardMinion(getCard('sec-assault-squad')!); // 4/4
    s.enemy.board.push(eA);
    attack({ state: s, attackerSide: 'player', attackerId: pA.instanceId, targetId: eA.instanceId });
    // Both die
    expect(s.player.board).toHaveLength(0);
    expect(s.enemy.board).toHaveLength(0);
  });

  it('Intercept forces the attacker to target the Intercept minion', () => {
    const s = mkMatch();
    const attacker = newBoardMinion(getCard('sec-tactical-ensign')!);
    attacker.summoningSick = false;
    s.player.board.push(attacker);
    // Enemy has an Intercept minion
    const intercept = newBoardMinion(getCard('sec-tactical-officer')!);
    s.enemy.board.push(intercept);
    // Attempt to attack hero directly → should fail
    const r = attack({ state: s, attackerSide: 'player', attackerId: attacker.instanceId, targetId: 'hero' });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('must_target_intercept');
    // Attacking the intercept is allowed
    const r2 = attack({ state: s, attackerSide: 'player', attackerId: attacker.instanceId, targetId: intercept.instanceId });
    expect(r2.ok).toBe(true);
  });

  it('weapon attack uses durability', () => {
    const s = mkMatch();
    s.player.weapon = { name: 'Phaser Bank', attack: 3, durability: 2 };
    attack({ state: s, attackerSide: 'player', attackerId: 'hero', targetId: 'hero' });
    expect(s.enemy.hull).toBe(STARTING_HULL - 3);
    expect(s.player.weapon!.durability).toBe(1);
    attack({ state: s, attackerSide: 'player', attackerId: 'hero', targetId: 'hero' });
    expect(s.player.weapon).toBeNull(); // broken
  });

  it('cannot attack twice per turn', () => {
    const s = mkMatch();
    const m = newBoardMinion(getCard('sec-tactical-ensign')!);
    m.summoningSick = false;
    s.player.board.push(m);
    attack({ state: s, attackerSide: 'player', attackerId: m.instanceId, targetId: 'hero' });
    const r = attack({ state: s, attackerSide: 'player', attackerId: m.instanceId, targetId: 'hero' });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('already_attacked');
  });
});

// ── Hero power ───────────────────────────────────────

describe('activateHeroPower', () => {
  it('Return Fire deals 2 damage to enemy hero', () => {
    const s = mkMatch({ crew: mkCrew(Department.SECURITY) });
    s.player.mana = 2;
    const r = activateHeroPower({ state: s, side: 'player', target: 'enemy_hero' });
    expect(r.ok).toBe(true);
    expect(s.enemy.hull).toBe(STARTING_HULL - 2);
    expect(s.player.heroPowerUsedThisTurn).toBe(true);
    expect(s.player.mana).toBe(0);
  });

  it('cannot be used twice', () => {
    const s = mkMatch({ crew: mkCrew(Department.SECURITY) });
    s.player.mana = 4;
    activateHeroPower({ state: s, side: 'player', target: 'enemy_hero' });
    const r = activateHeroPower({ state: s, side: 'player', target: 'enemy_hero' });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('already_used');
  });

  it('Reinforce gives Enterprise 2 armor', () => {
    const s = mkMatch({ crew: mkCrew(Department.ENGINEERING) });
    s.player.mana = 2;
    activateHeroPower({ state: s, side: 'player' });
    expect(s.player.armor).toBe(2);
  });

  it('Analyze draws a card', () => {
    const s = mkMatch({ crew: mkCrew(Department.SCIENCE) });
    s.player.mana = 2;
    // Seed a deck so we have something to draw
    s.player.deck = [getCard('sec-tactical-ensign')!];
    const handBefore = s.player.hand.length;
    activateHeroPower({ state: s, side: 'player' });
    expect(s.player.hand.length).toBe(handBefore + 1);
  });

  it('Cross-route Power gains +1 mana this turn', () => {
    const s = mkMatch({ crew: mkCrew(Department.OPERATIONS) });
    s.player.mana = 2;
    activateHeroPower({ state: s, side: 'player' });
    // Cost 2, plus 1 mana gained this turn = net -1
    expect(s.player.mana).toBe(1);
  });
});

// ── End turn ─────────────────────────────────────────

describe('endTurn', () => {
  it('flips side, ramps mana, refills, draws', () => {
    const s = mkMatch();
    const handBefore = s.enemy.hand.length;
    endTurn(s);
    expect(s.turn).toBe('enemy');
    expect(s.enemy.maxMana).toBe(1);
    expect(s.enemy.mana).toBe(1);
    expect(s.enemy.hand.length).toBe(handBefore + 1);
  });

  it('clears summoning sickness for the incoming side', () => {
    const s = mkMatch();
    const m = newBoardMinion(getCard('sec-tactical-ensign')!);
    s.enemy.board.push(m);
    expect(m.summoningSick).toBe(true);
    // player ends → enemy's turn starts
    endTurn(s);
    expect(m.summoningSick).toBe(false);
  });

  it('mana caps at 10', () => {
    const s = mkMatch();
    s.player.maxMana = 10;
    endTurn(s); // enemy
    s.enemy.maxMana = 10;
    endTurn(s); // player
    expect(s.player.maxMana).toBe(10);
  });

  it('turn counter advances on player turn', () => {
    const s = mkMatch();
    expect(s.turnNumber).toBe(1);
    endTurn(s); // enemy
    expect(s.turnNumber).toBe(1);
    endTurn(s); // player
    expect(s.turnNumber).toBe(2);
  });
});

// ── Skill Check cards ────────────────────────────────

describe('skill check cards', () => {
  it('resolves the band, applies the corresponding effect', () => {
    const s = mkMatch();
    const crew = mkCrew();
    crew.skills.Tactical = 5; // +10 modifier
    const focused = getCard('sec-focused-phaser')!;
    s.player.hand = [{ ...focused }];
    s.player.mana = 5;
    // Force a roll=15 (not nat-20): rng 0.7 → roll 15
    const hpBefore = s.enemy.hull;
    const r = playCard({ state: s, side: 'player', cardIndex: 0, crew, rng: seq(0.7, 0.99) });
    expect(r.ok).toBe(true);
    expect(r.skillCheckBand).toBe('SUCCESS');
    // Focused Phaser SUCCESS = 5 damage
    expect(s.enemy.hull).toBe(hpBefore - 5);
  });

  it('crit success fires on nat 20', () => {
    const s = mkMatch();
    const crew = mkCrew();
    const focused = getCard('sec-focused-phaser')!;
    s.player.hand = [{ ...focused }];
    s.player.mana = 5;
    // Add an enemy minion so "destroy random enemy" has something to destroy
    const enemy = newBoardMinion(getCard('sec-tactical-ensign')!);
    s.enemy.board.push(enemy);
    const hpBefore = s.enemy.hull;
    const r = playCard({ state: s, side: 'player', cardIndex: 0, crew, rng: seq(0.95) });
    expect(r.skillCheckBand).toBe('CRIT_SUCCESS');
    expect(s.enemy.hull).toBe(hpBefore - 8);
    expect(s.enemy.board).toHaveLength(0);
  });
});

// ── Full-match integration ──────────────────────────

describe('full match integration', () => {
  it('plays ~3 player turns without crashing', () => {
    const s = mkMatch();
    // End player turn (enemy plays default — their turn will draw + do nothing more since we're not driving AI here)
    endTurn(s);
    endTurn(s);
    endTurn(s);
    endTurn(s);
    expect(s.turnNumber).toBeGreaterThanOrEqual(2);
    expect(s.status).toBe('in_progress');
  });

  it('victory when enemy hull reaches 0', () => {
    const s = mkMatch();
    damageHero(s, 'enemy', 30);
    expect(s.status).toBe('victory');
    const outcome = computeOutcome(s);
    expect(outcome.status).toBe('victory');
    expect(outcome.evalDelta).toBeGreaterThan(0);
  });

  it('defeat when player hull reaches 0', () => {
    const s = mkMatch();
    damageHero(s, 'player', 30);
    expect(s.status).toBe('defeat');
    const outcome = computeOutcome(s);
    expect(outcome.status).toBe('defeat');
    expect(outcome.consequences).toContain('reprimand');
  });
});

// ── Effect resolution ────────────────────────────────

describe('applyEffect', () => {
  it('damage+draw compound effect', () => {
    const s = mkMatch();
    const effect: AbilityEffect = { kind: 'compound', effects: [
      { kind: 'damage', target: 'enemy_hero', amount: 3 },
      { kind: 'draw', count: 1 },
    ]};
    const handBefore = s.player.hand.length;
    applyEffect(s, 'player', effect);
    expect(s.enemy.hull).toBe(STARTING_HULL - 3);
    expect(s.player.hand.length).toBe(handBefore + 1);
  });

  it('armor gain', () => {
    const s = mkMatch();
    applyEffect(s, 'player', { kind: 'armor', amount: 5 });
    expect(s.player.armor).toBe(5);
  });

  it('buff all friendly minions', () => {
    const s = mkMatch();
    const m1 = newBoardMinion(getCard('sec-tactical-ensign')!);
    const m2 = newBoardMinion(getCard('sec-security-detail')!);
    s.player.board = [m1, m2];
    applyEffect(s, 'player', { kind: 'buff', target: 'all_friendly_minions', attack: 1 });
    expect(m1.attack).toBe(2); // was 1
    expect(m2.attack).toBe(3); // was 2
  });
});

// ── buildPlayerDeck — owned cards seeding ────────────

describe('buildPlayerDeck — owned cards seeding', () => {
  it('seeds owned legendary into the deck (1 copy)', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = { 'sec-leg-picard': 1 };
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.length).toBe(20);
    expect(deck.filter(c => c.id === 'sec-leg-picard').length).toBe(1);
  });

  it('seeds owned non-legendary up to its owned count (e.g., 2 copies)', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = { 'sec-phaser-cycle': 2 };
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.filter(c => c.id === 'sec-phaser-cycle').length).toBe(2);
  });

  it('caps seeded copies at the rarity copy-cap even if ownedCards has more', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = { 'sec-leg-picard': 5 }; // illegal state, but defensive
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.filter(c => c.id === 'sec-leg-picard').length).toBe(1);
  });

  it('never includes cards flagged deckExclude', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = { 'sec-boarding-team': 5 };
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.filter(c => c.id === 'sec-boarding-team').length).toBe(0);
  });

  it('keeps deck size at 20 even when seeding pushes things out', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 4;
    crew.ownedCards = {
      'sec-leg-picard': 1,
      'sec-leg-worf': 1,
      'sec-leg-riker': 1,
      'sec-leg-data': 1,
      'sec-phaser-cycle': 2,
      'sec-shield-escort': 2,
    };
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.length).toBe(20);
    expect(deck.filter(c => c.id === 'sec-leg-picard').length).toBe(1);
    expect(deck.filter(c => c.id === 'sec-phaser-cycle').length).toBe(2);
  });

  it('falls back to existing tier-gated behavior for crew with no ownedCards', () => {
    const crew = createCrewMember('c1', 'T', Department.SECURITY);
    crew.skills.Tactical = 1;
    const deck = buildPlayerDeck(crew, Department.SECURITY);
    expect(deck.length).toBe(20);
    const purchasables = deck.filter(c => c.purchasable);
    expect(purchasables.length).toBe(0);
  });
});
