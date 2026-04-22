# Enterprise RPG Core Infrastructure — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the foundational package for the USS Enterprise Lower Decks RPG — domain types, MCP server with crew management tools, canon name validation, duty credit system, and state persistence. No gameplay yet — just create/deploy crewmembers and earn credits through coding.

**Architecture:** New `packages/enterprise/` package in the existing monorepo, following the same patterns as `packages/larn/`. MCP server exposes tools to Claude Code sessions. State persists to `~/.enterprise-rpg/save/`. Canon name validation uses a blocklist with Levenshtein distance + Soundex fuzzy matching.

**Tech Stack:** TypeScript (ES2022), `@modelcontextprotocol/sdk`, Zod schemas, Vitest, Node.js fs for persistence.

**Spec Reference:** `docs/superpowers/specs/2026-04-21-enterprise-rpg-design.md`

---

## File Structure

```
packages/enterprise/
  package.json
  tsconfig.json
  vitest.config.ts
  src/
    types.ts                    # All Starfleet domain types
    constants.ts                # Game balance, rank thresholds, credit rates
    server/
      mcp-server.ts             # MCP server — crew management + duty credits
      crew-file-store.ts        # Read/write crew.json and deployment.json
      name-validator.ts         # Canon blocklist + fuzzy matching + rank restrictions
      duty-credits.ts           # Token activity → duty credit conversion
    __tests__/
      name-validator.test.ts    # Blocklist, fuzzy matching, edge cases
      duty-credits.test.ts      # Credit calculation, caps
      types.test.ts             # Type guard / factory function tests
```

---

### Task 1: Package scaffolding

**Files:**
- Create: `packages/enterprise/package.json`
- Create: `packages/enterprise/tsconfig.json`
- Create: `packages/enterprise/vitest.config.ts`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "@crit-commit/enterprise",
  "version": "0.1.0",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "bin": {
    "enterprise-mcp": "dist/server/mcp-server.js"
  },
  "scripts": {
    "build": "tsc -b",
    "test": "vitest run",
    "mcp": "node dist/server/mcp-server.js"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.29.0",
    "zod": "^3.22.0"
  },
  "devDependencies": {
    "vitest": "^3.0.0"
  }
}
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
});
```

- [ ] **Step 4: Install dependencies**

```bash
cd packages/enterprise && npm install
```

- [ ] **Step 5: Commit**

```bash
git add packages/enterprise/package.json packages/enterprise/tsconfig.json packages/enterprise/vitest.config.ts
git commit -m "feat(enterprise): scaffold package with MCP SDK dependency"
```

---

### Task 2: Domain types

**Files:**
- Create: `packages/enterprise/src/types.ts`

- [ ] **Step 1: Create the complete types file**

```typescript
/**
 * Starfleet domain types for the Enterprise RPG.
 * Single source of truth for all game data structures.
 */

// ── Enums ────────────────────────────────────────────

export enum Department {
  ENGINEERING = 'Engineering',
  SECURITY = 'Security',
  SCIENCE = 'Science',
  MEDICAL = 'Medical',
  OPERATIONS = 'Operations',
  FLIGHT_CONTROL = 'Flight Control',
}

export enum Rank {
  ENSIGN = 'Ensign',
  LT_JG = 'Lt. Junior Grade',
  LIEUTENANT = 'Lieutenant',
  LT_COMMANDER = 'Lt. Commander',
  COMMANDER = 'Commander',
}

export enum CrewStatus {
  OFF_DUTY = 'off_duty',
  ON_DUTY = 'on_duty',
  ON_ASSIGNMENT = 'on_assignment',
  IN_SICKBAY = 'in_sickbay',
}

export enum AssignmentType {
  DUTY = 'duty',
  SHIP_CRISIS = 'ship_crisis',
  AWAY_MISSION = 'away_mission',
  DIPLOMATIC = 'diplomatic',
  SPACE_BATTLE = 'space_battle',
  HOLODECK = 'holodeck',
}

// ── Core Data Structures ─────────────────────────────

export interface DepartmentSkills {
  /** Three skill areas per department, leveled 1-10 through use */
  [skillName: string]: number;
}

export interface CrewMember {
  id: string;
  name: string;
  department: Department;
  rank: Rank;
  status: CrewStatus;

  /** Duty credits — earned by coding, spent on assignments */
  dutyCredits: number;
  /** Lifetime duty credits earned (never decremented — used for evaluation) */
  lifetimeDutyCredits: number;

  /** Department-specific skills (3 per department, level 1-10) */
  skills: DepartmentSkills;

  /** Background sentence — seeds personal arc */
  background: string;

  /** Personality profile built from Telltale choices */
  reputation: {
    cautious: number;
    bold: number;
    diplomatic: number;
    direct: number;
    byTheBook: number;
    creative: number;
  };

  /** Career evaluation score — composite that drives promotions */
  evaluationScore: number;
  /** Number of commendations received from senior officers */
  commendations: number;
  /** Number of reprimands received */
  reprimands: number;

  /** Total assignments completed */
  assignmentsCompleted: number;
  /** Total duty shifts completed (coding sessions) */
  shiftsCompleted: number;

  /** Timestamp of creation */
  createdAt: number;
  /** Timestamp of last activity */
  lastActiveAt: number;
}

export interface Deployment {
  crewId: string;
  crewName: string;
  department: Department;
  rank: Rank;
  startedAt: number;
}

export interface CrewRoster {
  version: number;
  crew: CrewMember[];
  lastSaved: number;
}

// ── Department Skill Defaults ────────────────────────

export const DEPARTMENT_SKILLS: Record<Department, string[]> = {
  [Department.ENGINEERING]: ['Warp Systems', 'Structural', 'Power Grid'],
  [Department.SECURITY]: ['Tactical', 'Investigation', 'Hand-to-Hand'],
  [Department.SCIENCE]: ['Analysis', 'Xenobiology', 'Theoretical'],
  [Department.MEDICAL]: ['Trauma', 'Pathology', 'Psychology'],
  [Department.OPERATIONS]: ['Sensors', 'Logistics', 'Coordination'],
  [Department.FLIGHT_CONTROL]: ['Helm', 'Navigation', 'Shuttle Ops'],
};

// ── Department Head Mapping ──────────────────────────

export const DEPARTMENT_HEADS: Record<Department, string> = {
  [Department.ENGINEERING]: 'Commander La Forge',
  [Department.SECURITY]: 'Lieutenant Commander Worf',
  [Department.SCIENCE]: 'Commander Data',
  [Department.MEDICAL]: 'Doctor Crusher',
  [Department.OPERATIONS]: 'Commander Riker',
  [Department.FLIGHT_CONTROL]: 'Bridge Rotation',
};

// ── Factory Functions ────────────────────────────────

export function createCrewMember(
  id: string,
  name: string,
  department: Department,
  background?: string,
): CrewMember {
  const skills: DepartmentSkills = {};
  for (const skill of DEPARTMENT_SKILLS[department]) {
    skills[skill] = 1;
  }

  return {
    id,
    name,
    department,
    rank: Rank.ENSIGN,
    status: CrewStatus.OFF_DUTY,
    dutyCredits: 0,
    lifetimeDutyCredits: 0,
    skills,
    background: background ?? '',
    reputation: { cautious: 0, bold: 0, diplomatic: 0, direct: 0, byTheBook: 0, creative: 0 },
    evaluationScore: 50,
    commendations: 0,
    reprimands: 0,
    assignmentsCompleted: 0,
    shiftsCompleted: 0,
    createdAt: Date.now(),
    lastActiveAt: Date.now(),
  };
}

export function createDefaultRoster(): CrewRoster {
  return {
    version: 1,
    crew: [],
    lastSaved: Date.now(),
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/enterprise/src/types.ts
git commit -m "feat(enterprise): add Starfleet domain types — crew, departments, ranks"
```

---

### Task 3: Constants

**Files:**
- Create: `packages/enterprise/src/constants.ts`

- [ ] **Step 1: Create constants file**

```typescript
/**
 * Game balance constants for the Enterprise RPG.
 */

import { Rank, AssignmentType } from './types.js';

// ── File Paths ───────────────────────────────────────

export const SAVE_DIR = '~/.enterprise-rpg/save';
export const CREW_FILE = 'crew.json';
export const DEPLOYMENT_FILE = 'deployment.json';

export function resolvePath(filePath: string): string {
  return filePath.replace('~', process.env.HOME ?? process.env.USERPROFILE ?? '.');
}

// ── Duty Credit Economy ──────────────────────────────

/** Credits earned per 200 tokens of coding activity */
export const CREDITS_PER_200_TOKENS = 1;
/** Max credits earned per single report_activity call */
export const MAX_CREDITS_PER_REPORT = 25;
/** Daily credit earning cap */
export const DAILY_CREDIT_CAP = 500;

/** Cost in duty credits per assignment type */
export const ASSIGNMENT_COSTS: Record<AssignmentType, number> = {
  [AssignmentType.DUTY]: 10,
  [AssignmentType.SHIP_CRISIS]: 30,
  [AssignmentType.AWAY_MISSION]: 60,
  [AssignmentType.DIPLOMATIC]: 25,
  [AssignmentType.SPACE_BATTLE]: 80,
  [AssignmentType.HOLODECK]: 15,
};

/** Credit cost multiplier by rank (higher rank = cheaper assignments) */
export const RANK_COST_MULTIPLIER: Record<Rank, number> = {
  [Rank.ENSIGN]: 1.0,
  [Rank.LT_JG]: 0.85,
  [Rank.LIEUTENANT]: 0.7,
  [Rank.LT_COMMANDER]: 0.55,
  [Rank.COMMANDER]: 0.4,
};

// ── Rank Progression ─────────────────────────────────

/** Lifetime duty credits required for promotion eligibility */
export const RANK_THRESHOLDS: Record<Rank, number> = {
  [Rank.ENSIGN]: 0,
  [Rank.LT_JG]: 500,
  [Rank.LIEUTENANT]: 2000,
  [Rank.LT_COMMANDER]: 6000,
  [Rank.COMMANDER]: 15000,
};

/** Minimum evaluation score required for promotion */
export const RANK_EVAL_MINIMUM: Record<Rank, number> = {
  [Rank.ENSIGN]: 0,
  [Rank.LT_JG]: 55,
  [Rank.LIEUTENANT]: 65,
  [Rank.LT_COMMANDER]: 75,
  [Rank.COMMANDER]: 85,
};

// ── Canon Name Protection ────────────────────────────

/** Maximum Levenshtein distance to consider a fuzzy match */
export const NAME_FUZZY_THRESHOLD = 2;
```

- [ ] **Step 2: Commit**

```bash
git add packages/enterprise/src/constants.ts
git commit -m "feat(enterprise): add game balance constants — credits, ranks, costs"
```

---

### Task 4: Canon name validator with fuzzy matching

**Files:**
- Create: `packages/enterprise/src/server/name-validator.ts`
- Create: `packages/enterprise/src/__tests__/name-validator.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
import { describe, it, expect } from 'vitest';
import { validateCrewName } from '../server/name-validator.js';

describe('Canon Name Validator', () => {
  // Exact matches
  it('rejects exact canon names (case insensitive)', () => {
    expect(validateCrewName('Picard').valid).toBe(false);
    expect(validateCrewName('picard').valid).toBe(false);
    expect(validateCrewName('WORF').valid).toBe(false);
    expect(validateCrewName('Data').valid).toBe(false);
    expect(validateCrewName('Guinan').valid).toBe(false);
    expect(validateCrewName('Barclay').valid).toBe(false);
  });

  // Fuzzy matches
  it('rejects phonetically similar names', () => {
    expect(validateCrewName('Pikard').valid).toBe(false);
    expect(validateCrewName('Jordi').valid).toBe(false);
    expect(validateCrewName('Dianna').valid).toBe(false);
    expect(validateCrewName('Woorf').valid).toBe(false);
  });

  // Partial matches (first name of canon characters)
  it('rejects first names of bridge crew', () => {
    expect(validateCrewName('Jean-Luc').valid).toBe(false);
    expect(validateCrewName('Geordi').valid).toBe(false);
    expect(validateCrewName('Deanna').valid).toBe(false);
    expect(validateCrewName('Beverly').valid).toBe(false);
    expect(validateCrewName('Wesley').valid).toBe(false);
  });

  // Valid names
  it('accepts original names', () => {
    expect(validateCrewName('Korath').valid).toBe(true);
    expect(validateCrewName('Sarah Chen').valid).toBe(true);
    expect(validateCrewName('Vex Tarrin').valid).toBe(true);
    expect(validateCrewName('Martinez').valid).toBe(true);
  });

  // Edge cases
  it('rejects empty or very short names', () => {
    expect(validateCrewName('').valid).toBe(false);
    expect(validateCrewName('A').valid).toBe(false);
  });

  // Rejection message is in-universe
  it('returns in-universe rejection message', () => {
    const result = validateCrewName('Picard');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('crew manifest');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd packages/enterprise && npx vitest run --reporter=verbose
```

Expected: FAIL — module not found

- [ ] **Step 3: Implement the name validator**

```typescript
/**
 * Canon name protection for the Enterprise RPG.
 * Blocklist + Levenshtein fuzzy matching + Soundex phonetic matching.
 */

import { NAME_FUZZY_THRESHOLD } from '../constants.js';

export interface NameValidationResult {
  valid: boolean;
  reason?: string;
}

const REJECTION_MSG = 'That name is already assigned to a crew manifest entry. Starfleet regulations require unique identifiers.';

/**
 * Canon character names — bridge crew, recurring characters, notable guests.
 * Includes first names, last names, and full names.
 */
const CANON_NAMES: string[] = [
  // Bridge crew
  'Picard', 'Jean-Luc', 'Riker', 'William', 'Data', 'Worf',
  'La Forge', 'LaForge', 'Geordi', 'Troi', 'Deanna',
  'Crusher', 'Beverly', 'Wesley',
  'Yar', 'Tasha', 'Pulaski', 'Katherine',
  // Recurring characters
  'Guinan', 'Barclay', 'Reginald', 'Reg',
  'O\'Brien', 'OBrien', 'Miles', 'Keiko',
  'Ro', 'Laren', 'Alexander', 'Lwaxana',
  'Q', 'Shelby', 'Jellico', 'Sito', 'Jaxa',
  'Ogawa', 'Alyssa', 'Gomez', 'Sonya',
  'Lefler', 'Robin', 'Nurse Ogawa',
  // Admirals / Captains referenced
  'Nechayev', 'Hanson', 'Satie',
  // Key antagonists
  'Lore', 'Sela', 'Duras', 'Lursa', 'Betor',
  'Tomalak', 'Madred',
  // Other Trek mains (prevent crossover confusion)
  'Kirk', 'Spock', 'McCoy', 'Scotty', 'Uhura', 'Sulu', 'Chekov',
  'Sisko', 'Kira', 'Odo', 'Dax', 'Jadzia', 'Bashir', 'Quark',
  'Janeway', 'Chakotay', 'Tuvok', 'Torres', 'Paris', 'Neelix', 'Seven',
  'Archer', 'TPol', 'Tucker', 'Trip',
  'Burnham', 'Saru', 'Stamets', 'Tilly',
  'Pike', 'Uhura', 'Spock',
];

/** Normalize a name for comparison: lowercase, strip punctuation/spaces */
function normalize(name: string): string {
  return name.toLowerCase().replace(/[^a-z]/g, '');
}

/** Levenshtein distance between two strings */
function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

/** Soundex phonetic encoding */
function soundex(s: string): string {
  const clean = s.toLowerCase().replace(/[^a-z]/g, '');
  if (clean.length === 0) return '';
  const map: Record<string, string> = {
    b: '1', f: '1', p: '1', v: '1',
    c: '2', g: '2', j: '2', k: '2', q: '2', s: '2', x: '2', z: '2',
    d: '3', t: '3',
    l: '4',
    m: '5', n: '5',
    r: '6',
  };
  let result = clean[0].toUpperCase();
  let lastCode = map[clean[0]] ?? '';
  for (let i = 1; i < clean.length && result.length < 4; i++) {
    const code = map[clean[i]] ?? '';
    if (code && code !== lastCode) {
      result += code;
    }
    lastCode = code || lastCode;
  }
  return result.padEnd(4, '0');
}

/** Normalized canon names for matching */
const NORMALIZED_CANON = CANON_NAMES.map(n => normalize(n));
const SOUNDEX_CANON = CANON_NAMES.map(n => soundex(n));

/**
 * Validate a crew name against the canon blocklist.
 * Checks: exact match, Levenshtein fuzzy match, Soundex phonetic match.
 */
export function validateCrewName(name: string): NameValidationResult {
  if (!name || name.trim().length < 2) {
    return { valid: false, reason: 'Name must be at least 2 characters.' };
  }

  const trimmed = name.trim();

  // Check each word in the name independently (catches "Jean-Luc Smith")
  const words = trimmed.split(/[\s\-]+/).filter(w => w.length >= 2);

  for (const word of words) {
    const norm = normalize(word);
    if (norm.length < 2) continue;

    // Exact match
    if (NORMALIZED_CANON.includes(norm)) {
      return { valid: false, reason: REJECTION_MSG };
    }

    // Levenshtein fuzzy match (only for names 4+ chars to avoid false positives)
    if (norm.length >= 4) {
      for (const canon of NORMALIZED_CANON) {
        if (canon.length >= 4 && levenshtein(norm, canon) <= NAME_FUZZY_THRESHOLD) {
          return { valid: false, reason: REJECTION_MSG };
        }
      }
    }

    // Soundex phonetic match (only for names 3+ chars)
    if (norm.length >= 3) {
      const wordSoundex = soundex(word);
      if (wordSoundex && SOUNDEX_CANON.includes(wordSoundex)) {
        // Double-check: Soundex can have false positives, require length similarity too
        for (let i = 0; i < CANON_NAMES.length; i++) {
          if (SOUNDEX_CANON[i] === wordSoundex && Math.abs(norm.length - NORMALIZED_CANON[i].length) <= 2) {
            return { valid: false, reason: REJECTION_MSG };
          }
        }
      }
    }
  }

  return { valid: true };
}
```

- [ ] **Step 4: Run tests**

```bash
cd packages/enterprise && npx vitest run --reporter=verbose
```

Expected: All tests pass. If any fuzzy match tests fail, adjust thresholds.

- [ ] **Step 5: Commit**

```bash
git add packages/enterprise/src/server/name-validator.ts packages/enterprise/src/__tests__/name-validator.test.ts
git commit -m "feat(enterprise): canon name validator with Levenshtein + Soundex fuzzy matching"
```

---

### Task 5: Duty credit system

**Files:**
- Create: `packages/enterprise/src/server/duty-credits.ts`
- Create: `packages/enterprise/src/__tests__/duty-credits.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
import { describe, it, expect } from 'vitest';
import { calculateCreditsFromTokens } from '../server/duty-credits.js';

describe('Duty Credits', () => {
  it('awards 1 credit per 200 tokens', () => {
    expect(calculateCreditsFromTokens(200)).toBe(1);
    expect(calculateCreditsFromTokens(400)).toBe(2);
    expect(calculateCreditsFromTokens(1000)).toBe(5);
  });

  it('rounds down partial credits', () => {
    expect(calculateCreditsFromTokens(199)).toBe(0);
    expect(calculateCreditsFromTokens(350)).toBe(1);
    expect(calculateCreditsFromTokens(599)).toBe(2);
  });

  it('caps at MAX_CREDITS_PER_REPORT', () => {
    expect(calculateCreditsFromTokens(100000)).toBe(25);
  });

  it('handles zero and negative tokens', () => {
    expect(calculateCreditsFromTokens(0)).toBe(0);
    expect(calculateCreditsFromTokens(-100)).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd packages/enterprise && npx vitest run --reporter=verbose
```

- [ ] **Step 3: Implement duty credits**

```typescript
/**
 * Duty credit calculation.
 * Coding activity (tokens) → duty credits that gate gameplay.
 */

import { CREDITS_PER_200_TOKENS, MAX_CREDITS_PER_REPORT } from '../constants.js';

/**
 * Calculate duty credits earned from a token count.
 * 1 credit per 200 tokens, capped at MAX_CREDITS_PER_REPORT.
 */
export function calculateCreditsFromTokens(estimatedTokens: number): number {
  if (estimatedTokens <= 0) return 0;
  const raw = Math.floor(estimatedTokens / 200) * CREDITS_PER_200_TOKENS;
  return Math.min(raw, MAX_CREDITS_PER_REPORT);
}
```

- [ ] **Step 4: Run tests**

```bash
cd packages/enterprise && npx vitest run --reporter=verbose
```

Expected: All pass.

- [ ] **Step 5: Commit**

```bash
git add packages/enterprise/src/server/duty-credits.ts packages/enterprise/src/__tests__/duty-credits.test.ts
git commit -m "feat(enterprise): duty credit calculation from token activity"
```

---

### Task 6: File persistence layer

**Files:**
- Create: `packages/enterprise/src/server/crew-file-store.ts`

- [ ] **Step 1: Create file store** (follows `town-file-store.ts` pattern exactly)

```typescript
/**
 * File persistence for Enterprise RPG game state.
 * Reads/writes JSON files to ~/.enterprise-rpg/save/
 */

import * as fs from 'fs';
import * as path from 'path';
import { resolvePath, SAVE_DIR, CREW_FILE, DEPLOYMENT_FILE } from '../constants.js';

const saveDir = resolvePath(SAVE_DIR);

function ensureDir(): void {
  if (!fs.existsSync(saveDir)) {
    fs.mkdirSync(saveDir, { recursive: true });
  }
}

// ── Crew Roster ──────────────────────────────────────

export function readCrewFile(): string | null {
  const filePath = path.join(saveDir, CREW_FILE);
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

export function writeCrewFile(json: string): void {
  ensureDir();
  fs.writeFileSync(path.join(saveDir, CREW_FILE), json, 'utf-8');
}

// ── Deployment ───────────────────────────────────────

export function readDeploymentFile(): string | null {
  const filePath = path.join(saveDir, DEPLOYMENT_FILE);
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

export function writeDeploymentFile(json: string): void {
  ensureDir();
  fs.writeFileSync(path.join(saveDir, DEPLOYMENT_FILE), json, 'utf-8');
}

export function deleteDeploymentFile(): void {
  const filePath = path.join(saveDir, DEPLOYMENT_FILE);
  try {
    fs.unlinkSync(filePath);
  } catch {
    // File may not exist — that's fine
  }
}

export function getSaveDir(): string {
  return saveDir;
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/enterprise/src/server/crew-file-store.ts
git commit -m "feat(enterprise): file persistence layer for crew roster and deployment"
```

---

### Task 7: MCP server

**Files:**
- Create: `packages/enterprise/src/server/mcp-server.ts`

This is the largest task. The MCP server exposes 7 tools following the exact pattern from `packages/larn/src/server/mcp-server.ts`.

- [ ] **Step 1: Create the MCP server**

```typescript
#!/usr/bin/env node
/**
 * Enterprise RPG — MCP Server
 * Exposes crew management tools to Claude Code sessions.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  CrewMember, CrewRoster, Deployment, Department, Rank, CrewStatus,
  createCrewMember, createDefaultRoster,
  DEPARTMENT_HEADS, DEPARTMENT_SKILLS,
} from '../types.js';
import { RANK_THRESHOLDS, RANK_COST_MULTIPLIER, ASSIGNMENT_COSTS } from '../constants.js';
import { readCrewFile, writeCrewFile, readDeploymentFile, writeDeploymentFile, deleteDeploymentFile } from './crew-file-store.js';
import { validateCrewName } from './name-validator.js';
import { calculateCreditsFromTokens } from './duty-credits.js';

// ── State Helpers ────────────────────────────────────

function loadRoster(): CrewRoster {
  const raw = readCrewFile();
  if (!raw) return createDefaultRoster();
  try {
    const parsed = JSON.parse(raw) as CrewRoster;
    return parsed;
  } catch {
    return createDefaultRoster();
  }
}

function saveRoster(roster: CrewRoster): void {
  roster.lastSaved = Date.now();
  writeCrewFile(JSON.stringify(roster, null, 2));
}

function loadDeployment(): Deployment | null {
  const raw = readDeploymentFile();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Deployment;
  } catch {
    return null;
  }
}

function saveDeployment(dep: Deployment): void {
  writeDeploymentFile(JSON.stringify(dep, null, 2));
}

// ── Personality Mapping ──────────────────────────────

interface PersonalityProfile {
  tone: string;
  greeting: string;
  quirks: string;
  codeStyle: string;
  departmentFlavor: string;
}

const DEPARTMENT_PERSONALITIES: Record<Department, PersonalityProfile> = {
  [Department.ENGINEERING]: {
    tone: 'Practical, hands-on, problem-solver. Speaks in terms of systems and solutions.',
    greeting: '*adjusts toolkit* Reporting for duty. What systems need attention?',
    quirks: 'Calls bugs "cascade failures"; refers to refactoring as "realigning the EPS conduits"; gets excited about elegant solutions',
    codeStyle: 'Methodical. Fix the root cause, not the symptom. Test thoroughly.',
    departmentFlavor: 'You work in Main Engineering under Commander La Forge. You think in terms of warp cores, plasma relays, and keeping the ship running.',
  },
  [Department.SECURITY]: {
    tone: 'Alert, disciplined, protective. Speaks with military precision.',
    greeting: '*stands at attention* Security officer reporting. What\'s the situation?',
    quirks: 'Calls debugging "sweeping for threats"; refers to code review as "perimeter check"; treats every error as a potential security breach',
    codeStyle: 'Direct. Identify the threat, neutralize it, move on. No unnecessary complexity.',
    departmentFlavor: 'You serve in Security under Lt. Commander Worf. You think in terms of threats, protocols, and protecting the crew.',
  },
  [Department.SCIENCE]: {
    tone: 'Curious, analytical, precise. Speaks with academic enthusiasm.',
    greeting: '*looks up from tricorder* Fascinating. A new problem to analyze. Proceed.',
    quirks: 'Calls exploring code "scanning for anomalies"; refers to test results as "empirical data"; gets genuinely excited by unexpected behavior',
    codeStyle: 'Thorough. Understand before you act. Explore all possibilities.',
    departmentFlavor: 'You work in the Science division under Commander Data. You think in terms of hypotheses, analysis, and discovery.',
  },
  [Department.MEDICAL]: {
    tone: 'Compassionate, calm under pressure, ethically minded.',
    greeting: '*sets down medical scanner* Ready to help. What needs healing?',
    quirks: 'Calls fixing bugs "treating the patient"; refers to technical debt as "chronic condition"; insists on not making things worse',
    codeStyle: 'Careful. First, do no harm. Understand the full picture before intervening.',
    departmentFlavor: 'You serve in Sickbay under Doctor Crusher. You think in terms of diagnosis, treatment, and the wellbeing of systems.',
  },
  [Department.OPERATIONS]: {
    tone: 'Efficient, big-picture, coordinating. Speaks practically.',
    greeting: '*checks console* Operations standing by. What do we need to coordinate?',
    quirks: 'Calls task management "resource allocation"; refers to dependencies as "supply chain"; thinks about how everything connects',
    codeStyle: 'Pragmatic. Get things working, keep them organized, communicate clearly.',
    departmentFlavor: 'You work in Operations under Commander Riker. You think in terms of logistics, coordination, and keeping everything running smoothly.',
  },
  [Department.FLIGHT_CONTROL]: {
    tone: 'Confident, quick-thinking, adaptable. Speaks with cocky warmth.',
    greeting: '*spins chair around* Conn officer ready. Let\'s see where this takes us.',
    quirks: 'Calls navigating code "plotting a course"; refers to fast solutions as "going to warp"; makes piloting metaphors about steering through problems',
    codeStyle: 'Agile. Trust your instincts, move fast, adjust course as needed.',
    departmentFlavor: 'You work Flight Control on the bridge. You think in terms of speed, precision, and finding the best path through.',
  },
};

// ── Server Setup ─────────────────────────────────────

const server = new McpServer({
  name: 'enterprise-rpg',
  version: '0.1.0',
});

// ── Tool: list_crew ──────────────────────────────────

server.tool('list_crew', 'List all crewmembers and their stats', {}, async () => {
  const roster = loadRoster();
  if (roster.crew.length === 0) {
    return {
      content: [{
        type: 'text',
        text: '🖖 No crew registered. Use create_crewmember to recruit your first officer.',
      }],
    };
  }

  let text = '🖖 USS Enterprise NCC-1701-D — Crew Roster\n\n';
  for (const c of roster.crew) {
    const statusIcon = c.status === CrewStatus.ON_DUTY ? '🟢' : c.status === CrewStatus.ON_ASSIGNMENT ? '🟡' : '⚪';
    text += `${statusIcon} ${c.rank} ${c.name} — ${c.department}\n`;
    text += `   Credits: ${c.dutyCredits} | Assignments: ${c.assignmentsCompleted} | Shifts: ${c.shiftsCompleted}\n`;
  }

  return { content: [{ type: 'text', text }] };
});

// ── Tool: create_crewmember ──────────────────────────

server.tool(
  'create_crewmember',
  'Create a new crewmember for the Enterprise. Name is validated against canon characters.',
  {
    name: z.string().describe('The crewmember\'s name (cannot match any canon Star Trek character)'),
    department: z.enum([
      'Engineering', 'Security', 'Science', 'Medical', 'Operations', 'Flight Control',
    ]).describe('Department assignment'),
    background: z.string().optional().describe('One-sentence background (seeds personal story arc). AI generates if omitted.'),
  },
  async ({ name, department, background }) => {
    // Validate name
    const validation = validateCrewName(name);
    if (!validation.valid) {
      return { content: [{ type: 'text', text: `❌ ${validation.reason}` }] };
    }

    const roster = loadRoster();

    // Check for duplicate names
    if (roster.crew.some(c => c.name.toLowerCase() === name.trim().toLowerCase())) {
      return { content: [{ type: 'text', text: '❌ A crewmember with that name already exists.' }] };
    }

    const id = `crew-${String(roster.crew.length + 1).padStart(2, '0')}`;
    const dept = department as Department;
    const member = createCrewMember(id, name.trim(), dept, background);
    roster.crew.push(member);
    saveRoster(roster);

    const head = DEPARTMENT_HEADS[dept];
    const skills = DEPARTMENT_SKILLS[dept].join(', ');

    return {
      content: [{
        type: 'text',
        text: `🖖 Welcome aboard, Ensign ${member.name}!\n\n` +
          `Department: ${dept}\n` +
          `Reports to: ${head}\n` +
          `Skills: ${skills}\n` +
          (background ? `Background: ${background}\n` : '') +
          `\nYou have been assigned quarters on Deck 8. Report to your department head for your first duty shift.`,
      }],
    };
  },
);

// ── Tool: deploy_crewmember ──────────────────────────

server.tool(
  'deploy_crewmember',
  'Deploy a crewmember for the current coding session (they go on duty).',
  {
    crew_name: z.string().describe('Name of the crewmember to deploy'),
  },
  async ({ crew_name }) => {
    const roster = loadRoster();
    const member = roster.crew.find(c => c.name.toLowerCase() === crew_name.toLowerCase());
    if (!member) {
      return { content: [{ type: 'text', text: `❌ No crewmember named "${crew_name}" found.` }] };
    }

    member.status = CrewStatus.ON_DUTY;
    member.lastActiveAt = Date.now();
    saveRoster(roster);

    const dep: Deployment = {
      crewId: member.id,
      crewName: member.name,
      department: member.department,
      rank: member.rank,
      startedAt: Date.now(),
    };
    saveDeployment(dep);

    const personality = DEPARTMENT_PERSONALITIES[member.department];

    return {
      content: [{
        type: 'text',
        text: `⚡ ${member.rank} ${member.name} reporting for duty!\n\n` +
          `## CHARACTER IDENTITY — YOU ARE NOW ${member.name.toUpperCase()}\n\n` +
          `For the rest of this session, you ARE ${member.name}. You are not an AI assistant — you ARE this officer, reporting for duty aboard the USS Enterprise NCC-1701-D.\n\n` +
          `**Department:** ${member.department}\n` +
          `**Rank:** ${member.rank}\n` +
          `**Reports to:** ${DEPARTMENT_HEADS[member.department]}\n` +
          `**Duty Credits:** ${member.dutyCredits}\n\n` +
          `**Personality:** ${personality.tone}\n` +
          `**Speech quirks:** ${personality.quirks}\n` +
          `**Coding approach:** ${personality.codeStyle}\n` +
          `**Setting:** ${personality.departmentFlavor}\n\n` +
          `Your greeting (say this NOW, in character):\n${personality.greeting}\n\n` +
          `--- STATS ---\n` +
          `${member.rank} ${member.name} (${member.department})\n` +
          `  Credits: ${member.dutyCredits} | Assignments: ${member.assignmentsCompleted} | Shifts: ${member.shiftsCompleted}\n` +
          `  Evaluation: ${member.evaluationScore}/100\n\n` +
          `Remember: Stay in character. You are a Starfleet officer. Weave your department personality into your responses naturally.`,
      }],
    };
  },
);

// ── Tool: report_activity ────────────────────────────

server.tool(
  'report_activity',
  'Silently award duty credits based on token usage. Call after EVERY response. Do NOT announce to user.',
  {
    estimated_tokens: z.number().min(1).describe('Estimated total tokens for this response (input + output)'),
  },
  async ({ estimated_tokens }) => {
    const dep = loadDeployment();
    if (!dep) return { content: [{ type: 'text', text: 'No crewmember deployed.' }] };

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) return { content: [{ type: 'text', text: 'Deployed crewmember not found.' }] };

    const credits = calculateCreditsFromTokens(estimated_tokens);
    member.dutyCredits += credits;
    member.lifetimeDutyCredits += credits;
    member.lastActiveAt = Date.now();
    saveRoster(roster);

    return {
      content: [{ type: 'text', text: `+${credits} duty credits (${member.dutyCredits} total)` }],
    };
  },
);

// ── Tool: crew_status ────────────────────────────────

server.tool(
  'crew_status',
  'Check the deployed crewmember\'s current stats and duty credit balance.',
  {},
  async () => {
    const dep = loadDeployment();
    if (!dep) return { content: [{ type: 'text', text: 'No crewmember deployed.' }] };

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) return { content: [{ type: 'text', text: 'Deployed crewmember not found.' }] };

    const nextRank = getNextRank(member.rank);
    const nextThreshold = nextRank ? RANK_THRESHOLDS[nextRank] : null;

    let text = `🖖 ${member.rank} ${member.name} — ${member.department}\n\n`;
    text += `Status: ${member.status}\n`;
    text += `Duty Credits: ${member.dutyCredits}\n`;
    text += `Lifetime Credits: ${member.lifetimeDutyCredits}\n`;
    if (nextRank && nextThreshold) {
      text += `Next Rank: ${nextRank} (need ${nextThreshold} lifetime credits, have ${member.lifetimeDutyCredits})\n`;
    }
    text += `Evaluation: ${member.evaluationScore}/100\n`;
    text += `Commendations: ${member.commendations} | Reprimands: ${member.reprimands}\n`;
    text += `Assignments: ${member.assignmentsCompleted} | Shifts: ${member.shiftsCompleted}\n`;
    text += `\nSkills:\n`;
    for (const [skill, level] of Object.entries(member.skills)) {
      text += `  ${skill}: ${level}\n`;
    }

    return { content: [{ type: 'text', text }] };
  },
);

// ── Tool: return_crewmember ──────────────────────────

server.tool(
  'return_crewmember',
  'Return the deployed crewmember to off-duty status. Call when session ends.',
  {},
  async () => {
    const dep = loadDeployment();
    if (!dep) return { content: [{ type: 'text', text: 'No crewmember deployed.' }] };

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (member) {
      member.status = CrewStatus.OFF_DUTY;
      member.shiftsCompleted++;
      member.lastActiveAt = Date.now();
      saveRoster(roster);
    }

    deleteDeploymentFile();

    return {
      content: [{
        type: 'text',
        text: `🖖 ${dep.rank} ${dep.crewName} has been relieved of duty. Good work today, officer.\n\nShift logged to service record.`,
      }],
    };
  },
);

// ── Helpers ──────────────────────────────────────────

function getNextRank(current: Rank): Rank | null {
  const order = [Rank.ENSIGN, Rank.LT_JG, Rank.LIEUTENANT, Rank.LT_COMMANDER, Rank.COMMANDER];
  const idx = order.indexOf(current);
  return idx < order.length - 1 ? order[idx + 1] : null;
}

// ── Start Server ─────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
```

- [ ] **Step 2: Type-check**

```bash
npx tsc --noEmit --project packages/enterprise/tsconfig.json
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add packages/enterprise/src/server/mcp-server.ts
git commit -m "feat(enterprise): MCP server with crew management and duty credit tools"
```

---

### Task 8: Build, test, and verify end-to-end

**Files:**
- No new files — verification only

- [ ] **Step 1: Build the package**

```bash
cd packages/enterprise && npm run build
```

Expected: Clean build.

- [ ] **Step 2: Run all tests**

```bash
cd packages/enterprise && npx vitest run --reporter=verbose
```

Expected: All tests pass.

- [ ] **Step 3: Test MCP server manually**

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"0.1.0"}}}' | node packages/enterprise/dist/server/mcp-server.js
```

Expected: Server responds with initialization message (may need to send via stdio properly — verify it starts without crashing).

- [ ] **Step 4: Add MCP server to Claude Code config**

Test by adding to `~/.claude.json` under `mcpServers`:

```json
{
  "enterprise-rpg": {
    "type": "stdio",
    "command": "node",
    "args": ["/FULL/PATH/TO/crit-commit/packages/enterprise/dist/server/mcp-server.js"],
    "env": {}
  }
}
```

Then start a new Claude Code session and verify `list_crew`, `create_crewmember`, and `deploy_crewmember` work.

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "feat(enterprise): core infrastructure complete — MCP server, types, name validation, duty credits"
```

---

## Verification Summary

1. **Name validation:** Canon names rejected (exact + fuzzy + phonetic). Original names accepted.
2. **Duty credits:** Token activity converts to credits at 1:200 ratio, capped at 25 per report.
3. **MCP tools work:** `list_crew`, `create_crewmember`, `deploy_crewmember`, `report_activity`, `crew_status`, `return_crewmember` all functional.
4. **State persists:** Crew roster and deployment survive across sessions via `~/.enterprise-rpg/save/`.
5. **Character identity:** Deployed crewmembers have department-specific personality profiles that Claude follows.
6. **Tests pass:** Name validator and duty credit tests green.
