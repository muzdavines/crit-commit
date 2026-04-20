/**
 * Simulation runner for Caverns of Larn
 * Runs games and collects statistics
 */

import { runGame } from '../engine/game.js';
import { RunResult } from '../engine/types.js';

/**
 * Run a single game with the given seed
 */
export async function runSim(seed: number): Promise<RunResult> {
  return runGame(seed);
}

/**
 * Run multiple simulations with different seeds
 */
export async function runMultipleSims(count: number, startSeed: number = 1): Promise<RunResult[]> {
  const results: RunResult[] = [];

  for (let i = 0; i < count; i++) {
    const seed = startSeed + i;
    const result = await runGame(seed);
    results.push(result);
  }

  return results;
}

/**
 * Print a human-readable summary of a run
 */
export function printRunSummary(result: RunResult): string {
  const lines: string[] = [];

  lines.push(`=== Caverns of Larn - Run Summary ===`);
  lines.push(`Seed: ${result.seed}`);
  lines.push(`Floors reached: ${result.floorsReached}`);
  lines.push(`Turns elapsed: ${result.turnsElapsed}`);
  lines.push(`Monsters killed: ${result.monstersKilled}`);
  lines.push(`Loot collected: ${result.lootCollected.length} items`);
  lines.push(`Cause of death: ${result.causeOfDeath}`);
  lines.push(`Log entries: ${result.log.length}`);

  return lines.join('\n');
}

/**
 * Print summary statistics for multiple runs
 */
export function printMultipleRunSummary(results: RunResult[]): string {
  const lines: string[] = [];

  lines.push(`=== Multi-Run Statistics (${results.length} games) ===`);

  const avgFloorsReached = results.reduce((sum, r) => sum + r.floorsReached, 0) / results.length;
  const avgTurns = results.reduce((sum, r) => sum + r.turnsElapsed, 0) / results.length;
  const avgMonstersKilled = results.reduce((sum, r) => sum + r.monstersKilled, 0) / results.length;

  const maxFloorsReached = Math.max(...results.map(r => r.floorsReached));
  const maxTurns = Math.max(...results.map(r => r.turnsElapsed));
  const maxMonstersKilled = Math.max(...results.map(r => r.monstersKilled));

  lines.push(`\nFloors reached:`);
  lines.push(`  Average: ${avgFloorsReached.toFixed(2)}`);
  lines.push(`  Max: ${maxFloorsReached}`);

  lines.push(`\nTurns taken:`);
  lines.push(`  Average: ${avgTurns.toFixed(0)}`);
  lines.push(`  Max: ${maxTurns}`);

  lines.push(`\nMonsters killed:`);
  lines.push(`  Average: ${avgMonstersKilled.toFixed(2)}`);
  lines.push(`  Max: ${maxMonstersKilled}`);

  lines.push(`\nCauses of death:`);
  const deathCounts = new Map<string, number>();
  for (const result of results) {
    const current = deathCounts.get(result.causeOfDeath) || 0;
    deathCounts.set(result.causeOfDeath, current + 1);
  }
  for (const [cause, count] of deathCounts) {
    lines.push(`  ${cause}: ${count}`);
  }

  return lines.join('\n');
}
