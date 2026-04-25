/**
 * Scenario element picker — loads canon-mined TNG element database and rolls
 * weighted random combinations for scenario generation.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { AssignmentType, ScenarioDice } from '../types.js';

// ── Types for the element DB (matches canon-elements.json structure) ──

interface WeightedEntry {
  name: string;
  weight: number;
  description?: string;
  traits?: string;
  commonConflicts?: string[];
}

interface WeightedCombination {
  species: string;
  conflictType: string;
  boost: number;
}

interface CanonElements {
  species: WeightedEntry[];
  conflictTypes: WeightedEntry[];
  settings: WeightedEntry[];
  twists: WeightedEntry[];
  stakesLevels: WeightedEntry[];
  tones: WeightedEntry[];
  characterArchetypes: WeightedEntry[];
  weightedCombinations: WeightedCombination[];
}

// ── DB loading ────────────────────────────────────────

let cachedDb: CanonElements | null = null;

function loadDb(): CanonElements {
  if (cachedDb) return cachedDb;

  const thisFile = fileURLToPath(import.meta.url);
  const dbPath = path.join(path.dirname(thisFile), '..', 'data', 'canon-elements.json');

  try {
    const raw = fs.readFileSync(dbPath, 'utf-8');
    cachedDb = JSON.parse(raw) as CanonElements;
    return cachedDb;
  } catch {
    // Fallback stub — used if canon-elements.json isn't built yet
    cachedDb = FALLBACK_STUB;
    return cachedDb;
  }
}

// ── Fallback stub (used only when canon-elements.json is missing) ──

const FALLBACK_STUB: CanonElements = {
  species: [
    { name: 'Romulan', traits: 'secretive, politically scheming, militaristic', weight: 8 },
    { name: 'Klingon', traits: 'honor-driven, martial, blunt', weight: 7 },
    { name: 'Ferengi', traits: 'mercantile, cunning, self-interested', weight: 6 },
    { name: 'Cardassian', traits: 'authoritarian, calculating, proud', weight: 5 },
    { name: 'Borg', traits: 'collective consciousness, cold, technologically superior', weight: 4 },
    { name: 'Q', traits: 'omnipotent, capricious, fascinated by humanity', weight: 3 },
    { name: 'Vulcan', traits: 'logical, emotionally repressed, ancient', weight: 4 },
    { name: 'Betazoid', traits: 'empathic, open, emotionally attuned', weight: 3 },
  ],
  conflictTypes: [
    { name: 'first_contact', description: 'Meeting a new species or culture', weight: 7 },
    { name: 'espionage_saboteur', description: 'Someone aboard is not who they claim', weight: 6 },
    { name: 'moral_dilemma', description: 'Prime Directive vs saving lives', weight: 9 },
    { name: 'technological_anomaly', description: 'A device or phenomenon affects the ship', weight: 8 },
    { name: 'hostage_situation', description: 'Crew or visitors in captivity', weight: 5 },
    { name: 'medical_mystery', description: 'Disease or condition no one understands', weight: 6 },
    { name: 'personal_crisis', description: 'A crewmember has a private struggle', weight: 7 },
    { name: 'diplomatic_impasse', description: 'Negotiation on a knife edge', weight: 6 },
    { name: 'temporal_anomaly', description: 'Time is broken or looping', weight: 3 },
  ],
  settings: [
    { name: 'Main Engineering', weight: 10 },
    { name: 'Ten Forward', weight: 8 },
    { name: 'Sickbay', weight: 7 },
    { name: 'Cargo Bay 4', weight: 5 },
    { name: 'Transporter Room 3', weight: 5 },
    { name: 'Holodeck 2', weight: 5 },
    { name: 'Observation Lounge', weight: 4 },
    { name: 'Shuttlebay 2', weight: 4 },
    { name: 'Jeffries tube', weight: 4 },
    { name: 'planet surface, M-class', weight: 6 },
    { name: 'derelict vessel', weight: 5 },
    { name: 'space station', weight: 4 },
    { name: 'crew quarters', weight: 5 },
  ],
  twists: [
    { name: 'not_what_it_seems', description: 'First impressions are misleading', weight: 9 },
    { name: 'empathy_solves_it', description: 'Understanding trumps force', weight: 8 },
    { name: 'rules_must_be_broken', description: 'Protocol would fail here', weight: 6 },
    { name: 'sacrifice_required', description: 'Someone must give up something important', weight: 5 },
    { name: 'technobabble_solution', description: 'Creative use of ship systems', weight: 7 },
    { name: 'moral_paradox', description: 'No good choice, only trade-offs', weight: 7 },
    { name: 'false_flag', description: 'Someone is manipulating the situation', weight: 5 },
  ],
  stakesLevels: [
    { name: 'personal', description: "One character's wellbeing", weight: 7 },
    { name: 'crewmate', description: "A specific crewmember's life or career", weight: 7 },
    { name: 'ship', description: 'USS Enterprise in danger', weight: 6 },
    { name: 'colony', description: 'A Federation settlement at risk', weight: 5 },
    { name: 'federation', description: 'Alliance politics or war risk', weight: 4 },
    { name: 'existential', description: 'Civilization-level threat', weight: 2 },
  ],
  tones: [
    { name: 'tense', weight: 8 },
    { name: 'mysterious', weight: 7 },
    { name: 'poignant', weight: 6 },
    { name: 'philosophical', weight: 5 },
    { name: 'action', weight: 5 },
    { name: 'humorous', weight: 3 },
    { name: 'horror', weight: 2 },
    { name: 'hopeful', weight: 4 },
  ],
  characterArchetypes: [
    { name: 'refugee', description: 'Displaced, desperate, with a secret', weight: 6 },
    { name: 'prisoner', description: 'Being held, guilty or innocent', weight: 5 },
    { name: 'rival', description: 'Another officer competing for the same thing', weight: 5 },
    { name: 'scientist', description: 'Researcher with an ethical gray area', weight: 6 },
    { name: 'child', description: 'Young person caught in adult problems', weight: 4 },
    { name: 'elder_statesman', description: 'Respected figure with historical weight', weight: 4 },
    { name: 'fanatic', description: 'Someone driven by absolute belief', weight: 4 },
  ],
  weightedCombinations: [
    { species: 'Borg', conflictType: 'technological_anomaly', boost: 5 },
    { species: 'Ferengi', conflictType: 'espionage_saboteur', boost: 4 },
    { species: 'Romulan', conflictType: 'espionage_saboteur', boost: 5 },
    { species: 'Klingon', conflictType: 'moral_dilemma', boost: 3 },
    { species: 'Q', conflictType: 'moral_dilemma', boost: 5 },
    { species: 'Cardassian', conflictType: 'hostage_situation', boost: 4 },
  ],
};

// ── Weighted random picker ────────────────────────────

function pickWeighted<T extends { weight: number }>(entries: T[]): T {
  const total = entries.reduce((sum, e) => sum + e.weight, 0);
  let roll = Math.random() * total;
  for (const entry of entries) {
    roll -= entry.weight;
    if (roll <= 0) return entry;
  }
  return entries[entries.length - 1];
}

/** Clone entries and bias weight DOWN if recent rolls contain these names */
function biasAgainstRepetition<T extends { name: string; weight: number }>(
  entries: T[],
  recentNames: Set<string>,
): T[] {
  return entries.map(e => ({
    ...e,
    weight: recentNames.has(e.name) ? Math.max(1, Math.floor(e.weight / 3)) : e.weight,
  }));
}

/** Bias settings based on assignment type */
function filterSettingsForType(settings: WeightedEntry[], type: AssignmentType): WeightedEntry[] {
  // Away mission: favor offship settings
  if (type === AssignmentType.AWAY_MISSION) {
    return settings.map(s => ({
      ...s,
      weight: /planet|derelict|station|surface/i.test(s.name) ? s.weight * 3 : Math.floor(s.weight / 2),
    }));
  }
  // Space battle: favor bridge/engineering
  if (type === AssignmentType.SPACE_BATTLE) {
    return settings.map(s => ({
      ...s,
      weight: /engineering|bridge|tactical|weapons/i.test(s.name) ? s.weight * 3 : Math.floor(s.weight / 2),
    }));
  }
  // Holodeck: force holodeck
  if (type === AssignmentType.HOLODECK) {
    return settings.map(s => ({
      ...s,
      weight: /holodeck/i.test(s.name) ? 100 : 1,
    }));
  }
  return settings;
}

/** Bias stakes based on assignment type */
function filterStakesForType(stakes: WeightedEntry[], type: AssignmentType): WeightedEntry[] {
  if (type === AssignmentType.DUTY || type === AssignmentType.HOLODECK) {
    return stakes.map(s => ({
      ...s,
      weight: /personal|crewmate/i.test(s.name) ? s.weight * 3 : Math.floor(s.weight / 2),
    }));
  }
  if (type === AssignmentType.AWAY_MISSION || type === AssignmentType.SPACE_BATTLE) {
    return stakes.map(s => ({
      ...s,
      weight: /ship|federation|existential|colony/i.test(s.name) ? s.weight * 2 : s.weight,
    }));
  }
  return stakes;
}

// ── Main roller ───────────────────────────────────────

export function rollScenario(
  assignmentType: AssignmentType,
  recentRolls: ScenarioDice[] = [],
): ScenarioDice {
  const db = loadDb();

  // Collect recently-used names for repetition bias
  const recentSpecies = new Set(recentRolls.map(r => r.species).filter(Boolean) as string[]);
  const recentConflicts = new Set(recentRolls.map(r => r.conflictType));
  const recentSettings = new Set(recentRolls.map(r => r.setting));
  const recentTwists = new Set(recentRolls.map(r => r.twist));

  // Roll species — 40% chance of human-only scenario
  let species: WeightedEntry | null = null;
  if (Math.random() > 0.4) {
    species = pickWeighted(biasAgainstRepetition(db.species, recentSpecies));
  }

  // Roll conflict — apply boost if we have a weighted combination match
  let conflictEntries = biasAgainstRepetition(db.conflictTypes, recentConflicts);
  if (species) {
    const boost = db.weightedCombinations.find(
      wc => wc.species === species!.name,
    );
    if (boost) {
      conflictEntries = conflictEntries.map(c =>
        c.name === boost.conflictType ? { ...c, weight: c.weight + boost.boost * 3 } : c,
      );
    }
  }
  const conflict = pickWeighted(conflictEntries);

  // Roll setting, biased by assignment type
  const settingEntries = biasAgainstRepetition(
    filterSettingsForType(db.settings, assignmentType),
    recentSettings,
  );
  const setting = pickWeighted(settingEntries);

  // Roll twist
  const twist = pickWeighted(biasAgainstRepetition(db.twists, recentTwists));

  // Roll stakes, biased by assignment type
  const stakes = pickWeighted(filterStakesForType(db.stakesLevels, assignmentType));

  // Roll tone
  const tone = pickWeighted(db.tones);

  // 60% chance to pick an archetype
  let archetype: WeightedEntry | null = null;
  if (Math.random() < 0.6) {
    archetype = pickWeighted(db.characterArchetypes);
  }

  return {
    species: species?.name ?? null,
    speciesTraits: species?.traits ?? null,
    conflictType: conflict.name,
    conflictDescription: conflict.description ?? '',
    setting: setting.name,
    twist: twist.name,
    twistDescription: twist.description ?? '',
    stakesLevel: stakes.name,
    stakesDescription: stakes.description ?? '',
    tone: tone.name,
    archetype: archetype?.name ?? null,
    archetypeDescription: archetype?.description ?? null,
  };
}

/** Push a new roll onto the recent rolls list, keeping at most `max` entries. */
export function appendRecentRoll(
  recentRolls: ScenarioDice[],
  newRoll: ScenarioDice,
  max: number = 10,
): ScenarioDice[] {
  const updated = [...recentRolls, newRoll];
  return updated.length > max ? updated.slice(updated.length - max) : updated;
}
