import * as fs from 'fs';
import * as path from 'path';
import { resolvePath, SAVE_DIR } from '../constants.js';
import { NarrativeState, CrewMember, createDefaultNarrativeState } from '../types.js';
import { getNPCById } from './npc-database.js';

const NARRATIVE_FILE = 'narrative.json';
const saveDir = resolvePath(SAVE_DIR);

export function loadNarrativeState(): NarrativeState {
  const filePath = path.join(saveDir, NARRATIVE_FILE);
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as NarrativeState;
  } catch {
    return createDefaultNarrativeState();
  }
}

export function saveNarrativeState(state: NarrativeState): void {
  state.lastSaved = Date.now();
  if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });
  fs.writeFileSync(path.join(saveDir, NARRATIVE_FILE), JSON.stringify(state, null, 2), 'utf-8');
}

export function applyConsequences(crew: CrewMember, consequences: string[]): void {
  const reputationKeys = ['cautious', 'bold', 'diplomatic', 'direct', 'byTheBook', 'creative'];

  for (const c of consequences) {
    if (c === 'commendation') {
      crew.commendations++;
      crew.evaluationScore = Math.min(100, crew.evaluationScore + 3);
      continue;
    }
    if (c === 'reprimand') {
      crew.reprimands++;
      crew.evaluationScore = Math.max(0, crew.evaluationScore - 5);
      continue;
    }

    // rel_npcId_field+N (e.g., "rel_laforge_respect+1")
    const relMatch = c.match(/^rel_(\w+)_(respect|trust|friendship)([+-]\d+)$/);
    if (relMatch) {
      const [, npcId, field, delta] = relMatch;
      let rel = crew.relationships.find(r => r.npcId === npcId);
      if (!rel) {
        const npc = getNPCById(npcId);
        rel = { npcId, npcName: npc?.name ?? npcId, respect: 0, trust: 0, friendship: 0, lastInteraction: '' };
        crew.relationships.push(rel);
      }
      (rel as any)[field] = Math.max(-10, Math.min(10, (rel as any)[field] + parseInt(delta, 10)));
      continue;
    }

    const skillMatch = c.match(/^skill_(\w+)([+-]\d+)$/);
    if (skillMatch) {
      const [, skillName, delta] = skillMatch;
      if (skillName in crew.skills) {
        crew.skills[skillName] = Math.max(1, crew.skills[skillName] + parseInt(delta, 10));
      }
      continue;
    }

    const repMatch = c.match(/^(\w+)([+-]\d+)$/);
    if (repMatch) {
      const [, key, delta] = repMatch;
      if (reputationKeys.includes(key)) {
        (crew.reputation as Record<string, number>)[key] += parseInt(delta, 10);
      }
      continue;
    }
  }
}
