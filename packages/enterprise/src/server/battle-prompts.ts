import {
  BattleDirectives,
  BattleEnemy,
  BattleOutcome,
  CrewMember,
  DEPARTMENT_HEADS,
  MatchLogEntry,
  MatchState,
  ScenarioDice,
} from '../types.js';
import { pronounsFor } from './scene-prompts.js';

// ── Intro prompt: enemy + 4 directives ────────────────

/** Split-message variant for API + caching. Character/voice in system, scenario specifics in user. */
export function buildBattleIntroMessages(
  crew: CrewMember,
  scenarioDice: ScenarioDice | null,
): { system: string; user: string } {
  const pn = pronounsFor(crew);
  const deptHead = DEPARTMENT_HEADS[crew.department];
  const stationRole = STATION_ROLES[crew.department] ?? 'your station';

  const system = `You are the game master for a Star Trek TNG RPG. You generate the opening context for 4-phase tactical space battles: the enemy description + 4 bridge directives, one per phase.

### Character
- Name: ${crew.name}, ${pn.genderLabel}
- Rank: ${crew.rank}
- Department: ${crew.department} — assigned to ${stationRole}
- Reports to: ${deptHead}

### Output format — follow EXACTLY
ENEMY_NAME: [short name, e.g. "IRW Terix" or "Cardassian Galor-class"]
ENEMY_CLASSIFICATION: [ship class + species, e.g. "Romulan Warbird"]
ENEMY_DESCRIPTION: [one-line tactical summary — what they bring to the fight]
SETTING: [one-line where/why, e.g. "Responding to a distress call near the Neutral Zone"]
DIRECTIVE_APPROACH: [${deptHead}'s one-sentence order as the enemy comes into range. Address "Ensign" or by rank. Under 20 words.]
DIRECTIVE_CONTACT: [one-sentence order at the first exchange of fire. Under 20 words.]
DIRECTIVE_CLIMAX: [one-sentence order at the decisive moment. Under 20 words.]
DIRECTIVE_AFTERMATH: [one-sentence order as the fight winds down. Under 20 words.]

### Tone
- PG, TNG-appropriate
- Canon characters stay in-character; Worf is measured and direct, La Forge is quick and technical, Riker is confident, Data is precise, Crusher is calm, Picard is authoritative
- No references to real code, files, or projects`;

  const dice = scenarioDice
    ? `
### Scenario ingredients
${scenarioDice.species ? `- Hostile species: ${scenarioDice.species} — ${scenarioDice.speciesTraits ?? 'characteristic behaviors'}` : '- Unknown vessel — characterize at your discretion (prefer Romulan, Cardassian, Ferengi, or an unnamed alien)'}
- Setting: ${scenarioDice.setting}
- Core conflict: ${scenarioDice.conflictType} — ${scenarioDice.conflictDescription}
- Stakes level: ${scenarioDice.stakesLevel} — ${scenarioDice.stakesDescription}
- Tone: ${scenarioDice.tone}`
    : `
### Scenario ingredients
- Hostile species: pick from Romulan, Cardassian, Ferengi, Klingon hardliner, or an unnamed alien
- Setting: a region appropriate to TNG (Neutral Zone, Badlands, open space, near an outpost)`;

  const user = `## SPACE BATTLE — INTRO GENERATION
${dice}

Now produce the enemy description and the 4 directives following the EXACT format defined in the system.`;

  return { system, user };
}

/** @deprecated Use buildBattleIntroMessages for prompt caching / API. */
export function buildBattleIntroPrompt(
  crew: CrewMember,
  scenarioDice: ScenarioDice | null,
): string {
  const { system, user } = buildBattleIntroMessages(crew, scenarioDice);
  return `${system}\n\n${user}`;
}

// ── Aftermath prompt: closing prose ────────────────────

/** Split-message variant. System = officer voice/rules; user = per-battle summary + log. */
export function buildBattleAftermathMessages(
  crew: CrewMember,
  state: MatchState,
  outcome: BattleOutcome,
): { system: string; user: string } {
  const pn = pronounsFor(crew);
  const deptHead = DEPARTMENT_HEADS[crew.department];

  const system = `You are writing the closing scene of a Star Trek TNG space-battle episode. Prose fiction — 2-3 paragraphs, 150-200 words.

### Officer
${crew.rank} ${crew.name}, ${pn.genderLabel}. ${crew.department} department, reports to ${deptHead}. Use ${pn.subject}/${pn.object}/${pn.possessiveAdj} pronouns.

### Voice & rules
- PG, TNG-appropriate. Canon characters in-character.
- Show the quiet moment after the fight, on the ship — ${crew.name}'s direct experience (what ${pn.subject} saw, heard, did).
- Include a brief acknowledgment from ${deptHead} or the captain that fits the outcome (proud, grim, or disappointed).
- WRITE THE SCENE. Do not acknowledge this prompt. Do not say "here is the aftermath" or anything meta. Begin directly with the prose — something like "The phaser whine faded and..." or "${crew.name} unclenched ${pn.possessiveAdj} hands from the console as..." Your entire response must be the narrative.`;

  // Trim the log to key events — full logs can run 100+ lines
  const keyEvents = state.log.filter((e) => ['play_minion', 'play_spell', 'attack', 'skill_check', 'hero_power', 'destroy', 'game_over'].includes(e.kind));
  const logRecap = keyEvents
    .slice(-30) // last 30 key events
    .map((e: MatchLogEntry) => `  - [T${e.turn} ${e.side}] ${e.text}`)
    .join('\n');

  const statusLabel = {
    victory: 'VICTORY — enemy vessel disabled',
    disengage: 'DISENGAGED — we withdrew',
    defeat: 'DEFEAT — we took severe damage',
    draw: 'MUTUAL DISENGAGE — both sides crippled',
    in_progress: 'INCONCLUSIVE',
  }[outcome.status];

  const debriefNote = outcome.consequences.includes('commendation')
    ? 'Include a note of commendation tucked into the debrief.'
    : outcome.consequences.includes('reprimand')
      ? `Include a tense debrief where ${pn.possessiveAdj} decisions are questioned.`
      : 'Include a standard debrief.';

  const user = `### Battle summary
Enemy: ${state.enemy.heroName} (${state.enemyArchetype})
Setting: ${state.setting}
Outcome: ${statusLabel}
Final player status: hull ${state.player.hull}/${state.player.hullMax}, armor ${state.player.armor}
Final enemy status: hull ${state.enemy.hull}/${state.enemy.hullMax}
Battle length: ${state.turnNumber} turns

### Battle log (key events, most recent)
${logRecap}

### Debrief tone for this battle
${debriefNote}

Now write the closing scene.`;

  return { system, user };
}

/** @deprecated Use buildBattleAftermathMessages for prompt caching / API. */
export function buildBattleAftermathPrompt(
  crew: CrewMember,
  state: MatchState,
  outcome: BattleOutcome,
): string {
  const { system, user } = buildBattleAftermathMessages(crew, state, outcome);
  return `${system}\n\n${user}`;
}

// ── Helpers ───────────────────────────────────────────

const STATION_ROLES: Record<string, string> = {
  Engineering: 'Main Engineering, at a secondary console under Commander La Forge',
  Security: 'Tactical secondary, ready to back up Worf at the bridge station',
  Science: 'Science II station, running sensor packs and analysis',
  Medical: 'Sickbay, preparing triage and running damage-control medicine',
  Operations: 'Ops II station, routing power and coordinating departments',
  'Flight Control': 'Relief helm, assisting the conn officer during evasive',
};

function bandLabel(band: string): string {
  switch (band) {
    case 'CRIT_SUCCESS': return 'critical success';
    case 'SUCCESS': return 'success';
    case 'PARTIAL': return 'partial success';
    case 'SILVER_LINING': return 'silver-lining failure';
    case 'FAILURE': return 'failure';
    case 'CRIT_FAILURE': return 'critical failure';
    default: return band.toLowerCase();
  }
}

export interface ParsedBattleIntro {
  enemy: BattleEnemy;
  setting: string;
  directives: BattleDirectives;
}

/** Parse the intro prompt's response. Returns null if missing required fields. */
export function parseBattleIntro(response: string): ParsedBattleIntro | null {
  const line = (label: string): string | null => {
    const m = response.match(new RegExp(`^${label}:\\s*(.+?)\\s*$`, 'im'));
    return m ? m[1].trim() : null;
  };
  const name = line('ENEMY_NAME');
  const cls = line('ENEMY_CLASSIFICATION');
  const desc = line('ENEMY_DESCRIPTION');
  const setting = line('SETTING');
  const da = line('DIRECTIVE_APPROACH');
  const dc = line('DIRECTIVE_CONTACT');
  const dcx = line('DIRECTIVE_CLIMAX');
  const daft = line('DIRECTIVE_AFTERMATH');
  if (!name || !cls || !setting || !da || !dc || !dcx || !daft) return null;
  return {
    enemy: {
      name,
      classification: cls,
      description: desc ?? '',
      hull: 100,
      hullMax: 100,
    },
    setting,
    directives: {
      approach: da,
      contact: dc,
      climax: dcx,
      aftermath: daft,
    },
  };
}
