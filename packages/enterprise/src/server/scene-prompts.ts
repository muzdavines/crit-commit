import { CrewMember, NarrativeState, Relationship, AssignmentType, DEPARTMENT_HEADS, ScenarioDice } from '../types.js';
import { getNPCsForDepartment } from './npc-database.js';
import { buildSeasonContext } from './season-engine.js';

/** Pronouns for a crew member. Falls back to male if gender unset (legacy data). */
export function pronounsFor(crew: CrewMember): { subject: string; object: string; possessive: string; possessiveAdj: string; reflexive: string; genderLabel: string } {
  const g = (crew as any).gender ?? 'male';
  if (g === 'female') {
    return { subject: 'she', object: 'her', possessive: 'hers', possessiveAdj: 'her', reflexive: 'herself', genderLabel: 'female (she/her)' };
  }
  return { subject: 'he', object: 'him', possessive: 'his', possessiveAdj: 'his', reflexive: 'himself', genderLabel: 'male (he/him)' };
}

export function buildDutyAssignmentPrompt(crew: CrewMember, narrative: NarrativeState): string {
  const recentTags = (narrative.recentChoiceTags ?? []).slice(-10);
  const personality = recentTags.length > 0
    ? `Recent behavioral tendencies: ${recentTags.join(', ')}`
    : 'No established behavioral pattern yet (new officer).';

  const recentLog = (narrative.stardateLog ?? []).slice(-3);
  const logContext = recentLog.length > 0
    ? `Recent duty log:\n${recentLog.map(e => `  - ${e}`).join('\n')}`
    : 'No prior duty log entries.';

  return `## DUTY ASSIGNMENT — SCENE GENERATION

You are the game master for a Star Trek TNG RPG. Generate a short duty assignment scene for this crewmember.

### Character
- Name: ${crew.name}
- Gender: ${pronounsFor(crew).genderLabel} — USE THESE PRONOUNS CONSISTENTLY
- Rank: ${crew.rank}
- Department: ${crew.department}
- Reports to: ${DEPARTMENT_HEADS[crew.department]}
- Background: ${crew.background || 'Standard Starfleet Academy graduate.'}
- ${personality}

### Context
${logContext}
Assignments completed: ${crew.assignmentsCompleted}
Evaluation score: ${crew.evaluationScore}/100

### Relationships
${buildRelationshipSection(crew.relationships)}

### Available NPCs for this scene
${buildNPCSection(crew.department)}
Guinan is always available in Ten Forward for personal moments.

### Story Arc Context
${buildSeasonContext(narrative)}

If a season arc is active, weave relevant elements into the scene naturally. Don't force it — not every assignment needs to advance the arc.

### Instructions
Generate a SHORT duty assignment scene (2-4 paragraphs) appropriate to their department and rank. This is a routine duty event — not an epic mission. Think: a problem in their department, an interaction with a coworker, a minor decision to make.

**You MUST end with exactly 3 choices in this exact format:**

CHOICE A: [text of choice A]
CHOICE B: [text of choice B]
CHOICE C: [text of choice C]

The choices should reflect different personality approaches:
- One cautious/by-the-book option
- One bold/creative option
- One diplomatic/social option

### Tone Rules
- Stay within TNG's tone (no graphic violence, PG-rated)
- Canon characters (${DEPARTMENT_HEADS[crew.department]}, Guinan, etc.) must behave in-character
- Never reference the player's real code, files, or project
- Keep it under 200 words total (this is a quick scene, not an episode)`;
}

// ── Department-specific role descriptions ────────────────────────────

const CRISIS_ROLES: Record<string, string> = {
  Engineering: 'system failures, repairs under pressure — reroute power, patch hull breaches, stabilize the warp core',
  Security: 'intruder alerts, damage control — secure critical areas, coordinate defense teams',
  Science: 'analyze the anomaly threatening the ship — interpret sensor data, find a scientific solution',
  Medical: 'mass casualty triage — prioritize patients, improvise with limited supplies',
  Operations: 'coordinate response across departments — manage resource allocation under pressure',
  'Flight Control': 'evasive maneuvers, navigate hazards — keep the ship in one piece',
};

const BATTLE_ROLES: Record<string, string> = {
  Engineering: 'The ship shudders as a conduit blows. You must choose which system to prioritize — weapons, shields, or propulsion.',
  Security: 'Boarders have been detected on Deck 12. Your team is closest. Arm up and intercept.',
  Science: 'Sensor data shows a weakness in the enemy\'s shields, but you need more time to confirm the readings.',
  Medical: 'Wounded are flooding into sickbay. You must triage — who gets treated first?',
  Operations: 'Power allocation is critical. Route reserves to weapons, shields, or engines?',
  'Flight Control': 'The helm is yours. Attack pattern or evasive maneuvers? The captain is waiting for your call.',
};

// ── Ship Crisis ──────────────────────────────────────────────────────

export function buildShipCrisisPrompt(crew: CrewMember, narrative: NarrativeState): string {
  const { charSection, contextSection } = buildCommonSections(crew, narrative);
  const role = CRISIS_ROLES[crew.department] ?? 'respond to the crisis as your department requires';

  return `## SHIP CRISIS — SCENE GENERATION

You are the game master for a Star Trek TNG RPG. Generate a ship crisis scene for this crewmember.

${charSection}

${contextSection}

### Available NPCs for this scene
${buildNPCSection(crew.department)}
Guinan is always available in Ten Forward for personal moments.

### Instructions
Something has gone wrong aboard the Enterprise. Generate a SHORT, urgent crisis scene (2-4 paragraphs) with real time pressure.

This crewmember's role in the crisis: ${role}

The stakes are higher than a routine duty assignment. Consequences should reflect that — strong performance could earn a commendation, mistakes could earn a reprimand.

${rankContext(crew)}

**You MUST end with exactly 3 choices in this exact format:**

CHOICE A: [cautious/by-the-book approach]
CHOICE B: [bold/risky approach]
CHOICE C: [involves another department or creative cross-team solution]

### Tone Rules
- Stay within TNG's tone (no graphic violence, PG-rated)
- Canon characters (${DEPARTMENT_HEADS[crew.department]}, Guinan, etc.) must behave in-character
- Never reference the player's real code, files, or project
- Keep it under 250 words total — urgent and punchy`;
}

// ── Away Mission ─────────────────────────────────────────────────────

export function buildAwayMissionPrompt(crew: CrewMember, narrative: NarrativeState): string {
  const { charSection, contextSection } = buildCommonSections(crew, narrative);

  return `## AWAY MISSION — SCENE GENERATION

You are the game master for a Star Trek TNG RPG. Generate an away mission scene for this crewmember.

${charSection}

${contextSection}

### Available NPCs for this scene
${buildNPCSection(crew.department)}

### Instructions
The away team has beamed down to a planet, station, or derelict vessel. This is the highest-stakes assignment type. Generate a scene (2-4 paragraphs) describing:
1. The away team arriving and immediate surroundings
2. The situation they face
3. An immediate decision point

${rankContext(crew)}

**Combat note:** If combat occurs, note whether the character uses stun or kill — this has moral consequences.

**You MUST end with exactly 3 choices in this exact format:**

CHOICE A: [Cautious approach — scan first, take cover, gather intel]
CHOICE B: [Direct approach — engage, push forward, take action]
CHOICE C: [Creative approach — use environment, diplomacy, or an alternative solution]

### Tone Rules
- Stay within TNG's tone (no graphic violence, PG-rated)
- Canon characters must behave in-character
- Never reference the player's real code, files, or project
- Keep it under 250 words total`;
}

// ── Diplomatic ───────────────────────────────────────────────────────

export function buildDiplomaticPrompt(crew: CrewMember, narrative: NarrativeState): string {
  const { charSection, contextSection } = buildCommonSections(crew, narrative);

  return `## DIPLOMATIC EVENT — SCENE GENERATION

You are the game master for a Star Trek TNG RPG. Generate a diplomatic/social event scene for this crewmember.

${charSection}

${contextSection}

### Available NPCs for this scene
${buildNPCSection(crew.department)}
Guinan is always available in Ten Forward for personal moments.

### Instructions
Generate a SHORT social or diplomatic scene (2-4 paragraphs). This could be a reception, negotiation, first-contact support, or a formal event aboard the Enterprise. Pure dialogue — no combat.

${rankContext(crew)}

**You MUST end with exactly 3 choices in this exact format:**

CHOICE A: [diplomatic/formal option — protocol, tact, careful words]
CHOICE B: [bold/direct option — speak plainly, take a stand]
CHOICE C: [observant/listen option — watch, gather information, read the room]

### Tone Rules
- Stay within TNG's tone (no graphic violence, PG-rated)
- Canon characters (${DEPARTMENT_HEADS[crew.department]}, Guinan, etc.) must behave in-character
- Never reference the player's real code, files, or project
- Keep it under 200 words total`;
}

// ── Space Battle ─────────────────────────────────────────────────────

export function buildSpaceBattlePrompt(crew: CrewMember, narrative: NarrativeState): string {
  const { charSection, contextSection } = buildCommonSections(crew, narrative);
  const role = BATTLE_ROLES[crew.department] ?? 'The ship is under attack. Your department needs you at your station.';

  return `## SPACE BATTLE — SCENE GENERATION

You are the game master for a Star Trek TNG RPG. Generate a space battle scene for this crewmember.

${charSection}

${contextSection}

### Available NPCs for this scene
${buildNPCSection(crew.department)}

### Instructions
The Enterprise is in combat. This is rare and high-drama. Generate a SHORT, intense scene (2-4 paragraphs).

The crewmember's station-specific situation: ${role}

${rankContext(crew)}

**You MUST end with exactly 3 choices in this exact format:**

CHOICE A: [defensive/cautious tactical option]
CHOICE B: [aggressive/bold tactical option]
CHOICE C: [unconventional/creative tactical option]

### Tone Rules
- Stay within TNG's tone (no graphic violence, PG-rated)
- Canon characters must behave in-character
- Never reference the player's real code, files, or project
- Keep it under 250 words total — tense and dramatic`;
}

// ── Holodeck ─────────────────────────────────────────────────────────

export function buildHolodeckPrompt(crew: CrewMember, narrative: NarrativeState): string {
  const { charSection, contextSection } = buildCommonSections(crew, narrative);

  return `## HOLODECK — SCENE GENERATION

You are the game master for a Star Trek TNG RPG. Generate a holodeck scene for this crewmember.

${charSection}

${contextSection}

### Available NPCs for this scene
${buildNPCSection(crew.department)}
Guinan is always available in Ten Forward for personal moments.

### Instructions
Generate a SHORT holodeck scene (2-4 paragraphs). This is either a training exercise or recreation. Lower stakes, lighter tone — but you MAY include a holodeck malfunction twist if it fits.

Possible settings: combat training simulation, historical scenario, mystery program, team-building exercise, personal relaxation program gone awry.

${rankContext(crew)}

**You MUST end with exactly 3 choices in this exact format:**

CHOICE A: [play it safe / follow the program]
CHOICE B: [push the limits / improvise]
CHOICE C: [something unexpected / break from the scenario]

### Tone Rules
- Stay within TNG's tone (no graphic violence, PG-rated)
- Canon characters must behave in-character
- Never reference the player's real code, files, or project
- Keep it under 200 words total — fun and engaging`;
}

// ── Dispatcher ───────────────────────────────────────────────────────

export function buildAssignmentPrompt(crew: CrewMember, narrative: NarrativeState, type: AssignmentType): string {
  switch (type) {
    case AssignmentType.DUTY: return buildDutyAssignmentPrompt(crew, narrative);
    case AssignmentType.SHIP_CRISIS: return buildShipCrisisPrompt(crew, narrative);
    case AssignmentType.AWAY_MISSION: return buildAwayMissionPrompt(crew, narrative);
    case AssignmentType.DIPLOMATIC: return buildDiplomaticPrompt(crew, narrative);
    case AssignmentType.SPACE_BATTLE: return buildSpaceBattlePrompt(crew, narrative);
    case AssignmentType.HOLODECK: return buildHolodeckPrompt(crew, narrative);
  }
}

// ── Shared helpers ───────────────────────────────────────────────────

function buildCommonSections(crew: CrewMember, narrative: NarrativeState): { charSection: string; contextSection: string } {
  const recentTags = (narrative.recentChoiceTags ?? []).slice(-10);
  const personality = recentTags.length > 0
    ? `Recent behavioral tendencies: ${recentTags.join(', ')}`
    : 'No established behavioral pattern yet (new officer).';

  const recentLog = (narrative.stardateLog ?? []).slice(-3);
  const logContext = recentLog.length > 0
    ? `Recent duty log:\n${recentLog.map(e => `  - ${e}`).join('\n')}`
    : 'No prior duty log entries.';

  const charSection = `### Character
- Name: ${crew.name}
- Gender: ${pronounsFor(crew).genderLabel} — USE THESE PRONOUNS CONSISTENTLY
- Rank: ${crew.rank}
- Department: ${crew.department}
- Reports to: ${DEPARTMENT_HEADS[crew.department]}
- Background: ${crew.background || 'Standard Starfleet Academy graduate.'}
- ${personality}`;

  const seasonContext = buildSeasonContext(narrative);

  const contextSection = `### Context
${logContext}
Assignments completed: ${crew.assignmentsCompleted}
Evaluation score: ${crew.evaluationScore}/100

### Relationships
${buildRelationshipSection(crew.relationships)}

### Story Arc Context
${seasonContext}

If a season arc is active, weave relevant elements into the scene naturally. Don't force it — not every assignment needs to advance the arc.`;

  return { charSection, contextSection };
}

function rankContext(crew: CrewMember): string {
  switch (crew.rank) {
    case 'Ensign': return 'Rank context: As an Ensign, this officer assists and follows orders. They are proving themselves.';
    case 'Lt. Junior Grade': return 'Rank context: As a Lt. JG, this officer participates actively and may take limited initiative.';
    default: return 'Rank context: As a senior officer, this crewmember leads and makes key decisions.';
  }
}

function buildRelationshipSection(relationships: Relationship[] | undefined): string {
  if (!relationships || relationships.length === 0) {
    return 'No established relationships yet.';
  }
  return relationships.map(r => {
    const total = r.respect + r.trust + r.friendship;
    const level = total >= 8 ? 'Strong' : total >= 3 ? 'Developing' : total <= -3 ? 'Strained' : 'Acquaintance';
    return `- ${r.npcName} [${level}]: Respect ${r.respect}, Trust ${r.trust}, Friendship ${r.friendship}`;
  }).join('\n');
}

function buildNPCSection(department: string): string {
  const npcs = getNPCsForDepartment(department);
  return npcs.map(n => `- ${n.name} (${n.role}): ${n.personality}`).join('\n');
}

export function parseChoicesFromResponse(response: string): { id: string; text: string }[] {
  const choices: { id: string; text: string }[] = [];
  const lines = response.split('\n');
  for (const line of lines) {
    const match = line.match(/^CHOICE\s+([A-C]):\s*(.+)$/i);
    if (match) {
      choices.push({ id: match[1].toUpperCase(), text: match[2].trim() });
    }
  }
  return choices;
}

// ── Multi-Beat Scenario Prompts ──────────────────────

export interface PreviousBeat {
  narrative: string;
  choiceText: string;
  tags: string[];
}

export function buildBeatPrompt(
  crew: CrewMember,
  narrative: NarrativeState,
  assignmentType: AssignmentType,
  beatNumber: number,
  previousBeats: PreviousBeat[],
  scenarioDice?: ScenarioDice | null,
): string {
  const deptHead = DEPARTMENT_HEADS[crew.department];
  const recentTags = (narrative.recentChoiceTags ?? []).slice(-5);
  const personalityNote = recentTags.length > 0
    ? `Recent behavioral tendencies: ${recentTags.join(', ')}`
    : 'No established behavioral pattern yet.';

  const previousSection = previousBeats.length === 0
    ? 'This is the opening beat of the scenario.'
    : previousBeats.map((b, i) =>
        `BEAT ${i + 1} NARRATIVE:\n${b.narrative}\n\nBEAT ${i + 1} CHOICE: ${b.choiceText} (tags: ${b.tags.join(', ')})`
      ).join('\n\n');

  const stageGuidance = beatNumber === 1
    ? 'Set up the scenario. Introduce the situation and stakes. Present the first meaningful decision.'
    : beatNumber === 2
      ? 'Complicate things based on the previous choice. Raise the stakes. The situation should now be more complex or urgent.'
      : 'This is the climactic decision. The scenario reaches its critical moment. The next choice determines the outcome.';

  const ingredientsSection = (beatNumber === 1 && scenarioDice)
    ? `
### SCENARIO INGREDIENTS — combine these into a fresh, original scene
${scenarioDice.species ? `- Alien element: ${scenarioDice.species} (${scenarioDice.speciesTraits ?? 'characteristic behaviors'})` : '- No aliens — a human-crew situation'}
- Core conflict: ${scenarioDice.conflictType} — ${scenarioDice.conflictDescription}
- Setting: ${scenarioDice.setting}
- Twist to work toward: ${scenarioDice.twist} — ${scenarioDice.twistDescription}
- Stakes level: ${scenarioDice.stakesLevel} — ${scenarioDice.stakesDescription}
- Tone: ${scenarioDice.tone}
${scenarioDice.archetype ? `- Featured person involved: a ${scenarioDice.archetype} — ${scenarioDice.archetypeDescription}` : ''}

Build an ORIGINAL scene weaving these ingredients together. This is NOT a retelling of any specific TNG episode —
it's a fresh situation using these elements. Frame everything from ${crew.name}'s perspective as a junior ${crew.rank}
in ${crew.department} (they may encounter the situation peripherally, assist with it, or be caught up in consequences).
`
    : '';

  return `## ASSIGNMENT BEAT ${beatNumber} OF 3 — ${assignmentType.replace(/_/g, ' ')}

You are the game master for a Star Trek TNG RPG. Generate beat ${beatNumber} of a 3-beat scenario.

### Character
- Name: ${crew.name}
- Gender: ${pronounsFor(crew).genderLabel} — USE THESE PRONOUNS CONSISTENTLY
- Rank: ${crew.rank}
- Department: ${crew.department}
- Reports to: ${deptHead}
- Background: ${crew.background || 'Standard Starfleet Academy graduate.'}
- ${personalityNote}

### Previous beats in this scenario
${previousSection}
${ingredientsSection}
### Instructions
${stageGuidance}

Keep the narrative SHORT — 1-2 paragraphs max. The player needs to make a choice quickly.

Return your response in this EXACT format:

NARRATIVE:
[1-2 paragraph scene text]

CHOICE A: [choice text]
TAGS: [comma-separated personality tags like cautious, by-the-book]
CONSEQUENCES: [comma-separated codes like cautious+1, commendation, rel_laforge_respect+1]

CHOICE B: [choice text]
TAGS: [tags]
CONSEQUENCES: [codes]

CHOICE C: [choice text]
TAGS: [tags]
CONSEQUENCES: [codes]

Tone: TNG-appropriate (PG), canon characters in-character, no real-world code references.`;
}

export function buildResolutionPrompt(
  crew: CrewMember,
  assignmentType: AssignmentType,
  allBeats: PreviousBeat[],
  cumulativeConsequences: string[],
): string {
  const deptHead = DEPARTMENT_HEADS[crew.department];
  const beatsRecap = allBeats.map((b, i) =>
    `BEAT ${i + 1}: ${b.narrative.replace(/\n+/g, ' ').slice(0, 300)}...\n  CHOSE: ${b.choiceText}`
  ).join('\n\n');

  const pn = pronounsFor(crew);
  return `You are writing the closing scene of a Star Trek TNG episode. This is prose fiction — write it as the last 2-3 paragraphs of a short story.

The officer is ${crew.rank} ${crew.name} of ${crew.department}, reporting to ${deptHead}. ${crew.name} is ${pn.genderLabel} — use ${pn.subject}/${pn.object}/${pn.possessiveAdj} pronouns consistently. They just completed a 3-beat scenario:

${beatsRecap}

Consequences that resulted from their choices: ${cumulativeConsequences.length > 0 ? cumulativeConsequences.join(', ') : 'minimal'}

Write a short resolution scene (150-200 words) that shows:
- How the situation ended
- How ${crew.name} is affected — tie it to the consequences above (commendation → senior officer acknowledges them; reprimand → awkward debrief; reputation shift → a moment reinforcing that trait; relationship change → brief interaction showing it)
- The quiet beat after the action settles

WRITE THE SCENE. Do not acknowledge this prompt. Do not summarize. Do not say "here is the resolution" or anything meta. Your entire response must be the narrative text itself, starting with the scene. Example start: "The corridor lights returned to normal as..." or "${crew.name} stood in the observation lounge as..." — begin directly with the prose.`;
}
