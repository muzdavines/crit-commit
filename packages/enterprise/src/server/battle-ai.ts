/**
 * Simple heuristic AI for the enemy side of a Hearthstone-style match.
 * Each turn the AI runs:
 *   1. Play phase — drop playable cards, preferring higher-cost first, weighted
 *      by archetype (aggressive = minions, spell-heavy = spells).
 *   2. Hero-power phase — use the power if affordable and useful.
 *   3. Attack phase — each ready minion attacks (Intercept forces target selection;
 *      trades are preferred for defensive archetypes, face for aggressive).
 *   4. End turn.
 *
 * Pure function interface: takes a MatchState, mutates it in place via the engine
 * functions, and returns the same state. Injectable RNG for tests.
 */

import {
  AbilityEffect,
  BoardMinion,
  CCGCard,
  EnemyArchetype,
  MatchState,
  PlayerSide,
} from '../types.js';
import {
  activateHeroPower,
  attack,
  endTurn,
  getArchetype,
  getCard,
  playCard,
} from './battle-engine.js';

export function runEnemyTurn(state: MatchState, rng: () => number = Math.random): void {
  if (state.turn !== 'enemy') return;
  if (state.status !== 'in_progress') return;

  const archetype = inferArchetype(state);
  const bias = archetype?.aiBias ?? { faceAggression: 0.5, spellWeight: 0.5, defensive: 0.3 };

  // 1. Play phase
  playCards(state, bias, rng);
  if (state.status !== 'in_progress') return;

  // 2. Hero power
  tryHeroPower(state, bias, rng);
  if (state.status !== 'in_progress') return;

  // 3. Attacks
  runAttacks(state, bias, rng);
  if (state.status !== 'in_progress') return;

  // 4. End turn
  endTurn(state);
}

// ── Archetype lookup ──────────────────────────────────

function inferArchetype(state: MatchState): EnemyArchetype | null {
  // enemyArchetype holds the archetype name (e.g., "Romulan Warbird"), not the id.
  // Try to find a matching archetype by name.
  const allIds = ['romulan_warbird', 'klingon_bird_of_prey', 'cardassian_galor', 'ferengi_marauder', 'borg_cube'];
  for (const id of allIds) {
    const a = getArchetype(id);
    if (a && (a.name === state.enemyArchetype || a.id === state.enemyArchetype)) return a;
  }
  return null;
}

// ── Play phase ────────────────────────────────────────

function playCards(
  state: MatchState,
  bias: EnemyArchetype['aiBias'],
  rng: () => number,
): void {
  const enemy = state.enemy;
  // Loop: keep playing cards until no mana or nothing playable
  let guard = 20;
  while (guard-- > 0) {
    if (state.status !== 'in_progress') return;
    const choice = pickCardToPlay(state, enemy, bias, rng);
    if (!choice) return;

    const result = playCard({
      state,
      side: 'enemy',
      cardIndex: choice.index,
      target: choice.target,
      // No crew for enemy (skill checks use a synthetic flat resolver if ever invoked)
      crew: undefined,
      rng,
    });
    if (!result.ok) {
      // Remove unplayable card attempt from consideration (probably target validation)
      // Breaking out to avoid infinite loop
      return;
    }
  }
}

function pickCardToPlay(
  state: MatchState,
  enemy: PlayerSide,
  bias: EnemyArchetype['aiBias'],
  rng: () => number,
): { index: number; target?: string } | null {
  // Collect playable cards with a score
  const scored: Array<{ index: number; card: CCGCard; score: number; target?: string }> = [];
  for (let i = 0; i < enemy.hand.length; i++) {
    const c = enemy.hand[i];
    if (c.cost > enemy.mana) continue;
    if (c.type === 'minion' && enemy.board.length >= 7) continue;

    let score = c.cost; // prefer higher-cost plays (cheat — tempo heuristic)

    // Spell weight bias
    if (c.type === 'spell') score += bias.spellWeight * 3;
    if (c.type === 'minion') score += (1 - bias.spellWeight) * 3;

    // Skill-check cards are risky without crew modifiers — slightly down-weight
    if (c.skillCheck) score -= 1;

    // Target selection
    const target = autoTarget(state, c, bias, rng);
    scored.push({ index: i, card: c, score, target });
  }
  if (scored.length === 0) return null;
  // Pick highest-scoring (ties broken randomly)
  scored.sort((a, b) => b.score - a.score || rng() - 0.5);
  return { index: scored[0].index, target: scored[0].target };
}

function autoTarget(
  state: MatchState,
  card: CCGCard,
  bias: EnemyArchetype['aiBias'],
  rng: () => number,
): string | undefined {
  // Inspect card for what kind of target it wants
  const needsTarget =
    card.targeted ||
    (card.spell && effectNeedsTarget(card.spell)) ||
    (card.type === 'minion' && card.protocol && card.protocol.kind === 'buff' && card.protocol.target === 'friendly_minion') ||
    (card.type === 'minion' && card.protocol && effectNeedsTargetedAbility(card.protocol));

  if (!needsTarget) return undefined;

  // Heuristic:
  // - If the effect damages/destroys, target strongest opposing minion or enemy hero depending on faceAggression
  // - If the effect heals/buffs, target most wounded friendly
  const effect = card.spell ?? card.protocol;
  if (!effect) return undefined;

  return pickEffectTarget(state, effect, bias, rng);
}

function pickEffectTarget(
  state: MatchState,
  effect: AbilityEffect,
  bias: EnemyArchetype['aiBias'],
  rng: () => number,
): string | undefined {
  // Simple dispatch
  if (effect.kind === 'damage') {
    const aggression = bias.faceAggression;
    if (rng() < aggression) return 'player_hero';
    const targets = state.player.board.filter((m) => m.health > 0);
    if (targets.length === 0) return 'player_hero';
    // Prefer the one we can kill cleanly (hp ≤ damage)
    if (effect.amount) {
      const killable = targets.find((m) => m.health <= effect.amount);
      if (killable) return killable.instanceId;
    }
    // Otherwise, hit the strongest attacker
    targets.sort((a, b) => b.attack - a.attack);
    return targets[0].instanceId;
  }
  if (effect.kind === 'heal') {
    const woundedMinions = state.enemy.board
      .filter((m) => m.health < m.healthMax)
      .sort((a, b) => (a.health / a.healthMax) - (b.health / b.healthMax));
    if (woundedMinions.length > 0) return woundedMinions[0].instanceId;
    return 'enemy_hero';
  }
  if (effect.kind === 'buff' || effect.kind === 'give_keyword') {
    // Buff the strongest friendly
    const friends = state.enemy.board.slice().sort((a, b) => b.attack - a.attack);
    return friends[0]?.instanceId;
  }
  if (effect.kind === 'destroy') {
    const targets = state.player.board.slice().sort((a, b) => (b.attack + b.health) - (a.attack + a.health));
    return targets[0]?.instanceId;
  }
  if (effect.kind === 'compound') {
    // Use the first non-trivial target
    for (const sub of effect.effects) {
      const t = pickEffectTarget(state, sub, bias, rng);
      if (t) return t;
    }
  }
  return undefined;
}

function effectNeedsTarget(e: AbilityEffect): boolean {
  if (e.kind === 'compound') return e.effects.some(effectNeedsTarget);
  if (e.kind === 'damage') return e.target === 'chosen_minion' || e.target === 'any_minion';
  if (e.kind === 'heal') return e.target === 'chosen_minion' || e.target === 'friendly_minion';
  if (e.kind === 'buff') return e.target === 'friendly_minion';
  if (e.kind === 'destroy') return e.target === 'chosen_minion';
  if (e.kind === 'give_keyword') return e.target === 'friendly_minion';
  return false;
}

function effectNeedsTargetedAbility(e: AbilityEffect): boolean {
  return effectNeedsTarget(e);
}

// ── Hero power phase ──────────────────────────────────

function tryHeroPower(
  state: MatchState,
  bias: EnemyArchetype['aiBias'],
  rng: () => number,
): void {
  const enemy = state.enemy;
  if (enemy.heroPowerUsedThisTurn) return;
  if (enemy.mana < enemy.heroPower.cost) return;
  // Heuristic usage: always use if useful
  const hp = enemy.heroPower;
  let target: string | undefined;
  if (hp.targeted) {
    target = pickEffectTarget(state, hp.effect, bias, rng);
    if (!target) return; // nothing sensible to hit
  }
  activateHeroPower({ state, side: 'enemy', target, rng });
}

// ── Attack phase ──────────────────────────────────────

function runAttacks(
  state: MatchState,
  bias: EnemyArchetype['aiBias'],
  rng: () => number,
): void {
  let guard = 20;
  while (guard-- > 0) {
    if (state.status !== 'in_progress') return;
    const attacker = pickAttacker(state.enemy);
    if (!attacker) break;

    // Intercept minions on player side must be cleared first
    const intercepts = state.player.board.filter((m) => m.keywords.includes('intercept'));
    let targetId: string;
    if (intercepts.length > 0) {
      // Attack the first intercept
      targetId = intercepts[0].instanceId;
    } else {
      // Decide between trading vs face
      const playerMinions = state.player.board.filter((m) => m.health > 0);
      const aggression = bias.faceAggression;
      if (playerMinions.length === 0 || rng() < aggression) {
        targetId = 'hero';
      } else {
        // Trade into a high-value target where we can survive
        const targets = playerMinions.slice().sort((a, b) => (b.attack + b.health) - (a.attack + a.health));
        targetId = targets[0].instanceId;
      }
    }

    const result = attack({
      state,
      attackerSide: 'enemy',
      attackerId: attacker.instanceId,
      targetId,
    });
    if (!result.ok) {
      // shouldn't happen with well-formed state; break to avoid infinite loop
      break;
    }
  }

  // Also use weapon if equipped
  if (state.enemy.weapon && state.enemy.weapon.attack > 0) {
    const targetId = state.player.board.some((m) => m.keywords.includes('intercept'))
      ? state.player.board.find((m) => m.keywords.includes('intercept'))!.instanceId
      : 'hero';
    attack({ state, attackerSide: 'enemy', attackerId: 'hero', targetId });
  }
}

function pickAttacker(side: PlayerSide): BoardMinion | null {
  const ready = side.board.filter(
    (m) => !m.summoningSick && m.attacksThisTurn === 0 && m.attack > 0,
  );
  if (ready.length === 0) return null;
  // Prefer the strongest attacker first
  ready.sort((a, b) => b.attack - a.attack);
  return ready[0];
}
