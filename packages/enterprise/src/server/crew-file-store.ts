import * as fs from 'fs';
import * as path from 'path';
import { resolvePath, SAVE_DIR, CREW_FILE, DEPLOYMENT_FILE } from '../constants.js';

const saveDir = resolvePath(SAVE_DIR);

function ensureDir(): void {
  if (!fs.existsSync(saveDir)) {
    fs.mkdirSync(saveDir, { recursive: true });
  }
}

export function readCrewFile(): string | null {
  try { return fs.readFileSync(path.join(saveDir, CREW_FILE), 'utf-8'); } catch { return null; }
}

export function writeCrewFile(json: string): void {
  ensureDir();
  fs.writeFileSync(path.join(saveDir, CREW_FILE), json, 'utf-8');
}

export function readDeploymentFile(): string | null {
  try { return fs.readFileSync(path.join(saveDir, DEPLOYMENT_FILE), 'utf-8'); } catch { return null; }
}

export function writeDeploymentFile(json: string): void {
  ensureDir();
  fs.writeFileSync(path.join(saveDir, DEPLOYMENT_FILE), json, 'utf-8');
}

export function deleteDeploymentFile(): void {
  try { fs.unlinkSync(path.join(saveDir, DEPLOYMENT_FILE)); } catch {}
}

export function getSaveDir(): string { return saveDir; }
