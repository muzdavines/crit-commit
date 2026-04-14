/**
 * File-based town state persistence.
 * Reads/writes town state to ~/.crit-commit/save/town.json
 * Used by both the Vite dev server API and the MCP server.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const SAVE_DIR = join(homedir(), '.crit-commit', 'save');
const TOWN_FILE = join(SAVE_DIR, 'town.json');

/**
 * Ensure the save directory exists.
 */
function ensureDir(): void {
  if (!existsSync(SAVE_DIR)) {
    mkdirSync(SAVE_DIR, { recursive: true });
  }
}

/**
 * Read the town state from disk. Returns null if no save file exists.
 */
export function readTownFile(): string | null {
  ensureDir();
  if (!existsSync(TOWN_FILE)) return null;
  try {
    return readFileSync(TOWN_FILE, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * Write the town state JSON string to disk.
 */
export function writeTownFile(json: string): void {
  ensureDir();
  writeFileSync(TOWN_FILE, json, 'utf-8');
}

/**
 * Delete the town save file (for reset).
 */
export function deleteTownFile(): void {
  ensureDir();
  try {
    const { unlinkSync } = require('node:fs');
    unlinkSync(TOWN_FILE);
  } catch {
    // File didn't exist, fine
  }
}

/**
 * Get the path to the town save file (for diagnostics).
 */
export function getTownFilePath(): string {
  return TOWN_FILE;
}
