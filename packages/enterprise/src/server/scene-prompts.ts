import { CrewMember, NarrativeState, Relationship, AssignmentType, DEPARTMENT_HEADS, ScenarioDice, DEPARTMENT_SKILLS, PreviousBeatOutcome } from '../types.js';
import { getNPCsForDepartment } from './npc-database.js';
import { buildSeasonContext } from './season-engine.js';
import { pickNames } from './name-pool.js';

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
  /** Outcome band from the skill-check. Optional for backward compat. */
  outcomeBand?: PreviousBeatOutcome['band'];
}

/**
 * System prompt for a running 3-beat assignment conversation.
 * Stable across beat 1 → outcome 1 → beat 2 → outcome 2 → beat 3 → outcome 3 → resolution,
 * so prompt caching hits on every call after beat 1. No per-band narrative in the output
 * format — outcomes are generated reactively AFTER the player's roll, not pre-written.
 */
export function buildAssignmentSystem(
  crew: CrewMember,
  narrative: NarrativeState,
  assignmentType: AssignmentType,
  scenarioDice?: ScenarioDice | null,
): string {
  const deptHead = DEPARTMENT_HEADS[crew.department];
  const recentTags = (narrative.recentChoiceTags ?? []).slice(-5);
  const personalityNote = recentTags.length > 0
    ? `Recent behavioral tendencies: ${recentTags.join(', ')}`
    : 'No established behavioral pattern yet.';
  const deptSkills = DEPARTMENT_SKILLS[crew.department].join(', ');
  const typeFrame = buildAssignmentTypeFrame(assignmentType, crew.department);
  const stagingFrame = buildStagingFrame(crew);
  const ingredientsSection = scenarioDice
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

  return `You are the game master for a Star Trek TNG RPG. You and the player will play out a 3-beat ${assignmentType.replace(/_/g, ' ')} assignment scenario in a running conversation. Each beat: you generate the scene and 3 choices; the player picks one; they roll a skill check; you write the outcome of that roll; then you continue to the next beat. The FULL conversation is replayed to you each turn, so maintain continuity — reference earlier scenes, the outcomes that just occurred, and the characters introduced.

### Character
- Name: ${crew.name}
- Gender: ${pronounsFor(crew).genderLabel} — USE THESE PRONOUNS CONSISTENTLY
- Rank: ${crew.rank}
- Department: ${crew.department} (available skills: ${deptSkills})
- Reports to: ${deptHead}
- Background: ${crew.background || 'Standard Starfleet Academy graduate.'}
- ${personalityNote}
${typeFrame}${stagingFrame}${ingredientsSection}
### NPC tracking rules
Any named character the officer meaningfully interacts with should get a stable lowercase snake_case id used consistently in INVOLVES_NPC and rel_<id>_* consequence codes. Canon ids (use these when applicable): laforge, worf, data, riker, crusher, picard, troi, guinan, obrien, barclay, ro, ogawa, wesley, pulaski, yar. Non-canon characters introduced in the scenario (alien ambassadors, ensigns, guests, rivals, villains) get an id derived from their name: "Ambassador Vekar" → vekar, "Ensign T'Pira" → tpira, "Dr. Marcus Yang" → marcus_yang. Emit rel_<id>_respect/trust/friendship consequence codes when a relationship shifts.

### Beat output format — follow EXACTLY when asked for a beat

Keep the narrative SHORT — 1-2 paragraphs max. The player needs to make a choice quickly.

Each choice is resolved by a dice roll on the player's side. You DO NOT write per-band outcome text in the beat itself — after the player rolls, you'll be asked separately to write the outcome. Your job on a beat call is just: scene + 3 choices with their difficulty metadata.

Calibrate DC to a junior officer: most meaningful choices are \`medium\` or \`hard\`. \`easy\` for things the character is trained for; \`very_hard\` for reaches beyond their station.

Return your response in this EXACT format:

NARRATIVE:
[1-2 paragraph scene text]

CHOICE A: [choice text]
TAGS: [comma-separated personality tags like cautious, by-the-book, bold]
DC: [easy | medium | hard | very_hard]
SKILL: [one of the department skills listed above, or "none" for a pure judgement call]
LEANS: [one of: cautious, bold, diplomatic, direct, byTheBook, creative — or "none"]
INVOLVES_NPC: [snake_case npc id — canon or scenario-introduced — or "none"]

CHOICE B: [choice text]
TAGS: [...]
DC: [...]
SKILL: [...]
LEANS: [...]
INVOLVES_NPC: [...]

CHOICE C: [choice text]
TAGS: [...]
DC: [...]
SKILL: [...]
LEANS: [...]
INVOLVES_NPC: [...]

### Outcome output format — follow EXACTLY when asked for an outcome

When the player has picked a choice and rolled, the user turn will tell you which choice, the band (CRIT_SUCCESS / SUCCESS / PARTIAL / SILVER_LINING / FAILURE / CRIT_FAILURE), and the roll margin.

Write 1-2 sentences of what happens, calibrated to the band:
- **CRIT_SUCCESS**: exceeds expectations. Something extra good happens beyond the intended result.
- **SUCCESS**: the intended outcome, cleanly.
- **PARTIAL**: goal is reached with a cost — a minor complication, side-effect, or price paid.
- **SILVER_LINING**: the primary goal is missed, but something useful emerges — a clue, insight, ally, a lesson learned.
- **FAILURE**: the attempt fails cleanly. Don't sugar-coat it; don't pile on either.
- **CRIT_FAILURE**: disaster. Real lasting consequence — relationship damage, reprimand, injury, mission imperilment.

Then on a new line, emit:
CONSEQUENCES: [comma-separated codes — reputation (bold+1, cautious-1, etc.), commendation, reprimand, skill_<Name>+1, rel_<npc>_<respect|trust|friendship>+/-N]

Example:
\`\`\`
The Cardassian's shoulders stiffen — you've struck a nerve. He concedes the manifest discrepancy but will remember this conversation.
CONSEQUENCES: direct+1, rel_gul_evek_respect+1, rel_gul_evek_trust-1
\`\`\`

### Tone
TNG-appropriate (PG). Canon characters stay in character. Never reference the player's real code, files, or project.`;
}

/** User turn that asks for beat N. Keep it short — the history carries the rest. */
export function buildBeatUserTurn(
  beatNumber: number,
  scenarioDice?: ScenarioDice | null,
): string {
  if (beatNumber === 1) {
    const namePoolFrame = buildNamePoolFrame(scenarioDice?.species ?? null);
    return `Please generate **Beat 1 of 3** — the opening scene. Set up the situation and stakes, introduce the core tension, and present the first meaningful decision for the player.
${namePoolFrame}`;
  }
  if (beatNumber === 2) {
    return `Please generate **Beat 2 of 3**. Complicate things based on what just happened in the outcome above. Raise the stakes. The situation should feel more complex or urgent now than at the start.`;
  }
  return `Please generate **Beat 3 of 3** — the climactic beat. This is the critical moment of the scenario. The next choice determines how it ends.`;
}

/**
 * @deprecated Back-compat shim for the pre-Feature-4 per-band flow. Returns a single-shot
 * system+user that matches the legacy format. Feature 4 uses buildAssignmentSystem +
 * buildBeatUserTurn with multi-turn history instead.
 */
export function buildBeatMessages(
  crew: CrewMember,
  narrative: NarrativeState,
  assignmentType: AssignmentType,
  beatNumber: number,
  _previousBeats: PreviousBeat[],
  scenarioDice?: ScenarioDice | null,
  _previousOutcome?: PreviousBeatOutcome | null,
): { system: string; user: string } {
  const system = buildAssignmentSystem(crew, narrative, assignmentType, scenarioDice);
  const user = buildBeatUserTurn(beatNumber, scenarioDice);
  return { system, user };
}

/** @deprecated Use buildBeatMessages for prompt caching. This concatenates for CLI fallback. */
export function buildBeatPrompt(
  crew: CrewMember,
  narrative: NarrativeState,
  assignmentType: AssignmentType,
  beatNumber: number,
  previousBeats: PreviousBeat[],
  scenarioDice?: ScenarioDice | null,
  previousOutcome?: PreviousBeatOutcome | null,
): string {
  const { system, user } = buildBeatMessages(
    crew, narrative, assignmentType, beatNumber, previousBeats, scenarioDice, previousOutcome,
  );
  return `${system}\n\n${user}`;
}


/**
 * Returns a staging directive that prevents the awkward "department head
 * standing silently while the player decides" pattern. Gives the AI permission
 * (and structure) to put the head off-screen, actively involved, or absent.
 */
function buildStagingFrame(crew: CrewMember): string {
  const head = DEPARTMENT_HEADS[crew.department];
  return `
### STAGING — DEPARTMENT HEAD PRESENCE
${head} is the player's supervisor, but MUST NOT be a silent physical witness watching the player decide. Pick ONE staging mode for this beat and commit to it:

- **Off-ship/off-screen directive**: ${head} gives orders via comms ("${head} to ${crew.name} — ...") then cuts off, trusting the player to execute alone or with peers. Useful when the player is in a different area of the ship or away.
- **Active collaboration**: ${head} is working the same problem alongside the player — not supervising, but contributing in parallel (handling one task while the player handles another). Give ${head} real lines and real actions in the scene.
- **Brief appearance then exit**: ${head} arrives, sets context or assigns the problem, then leaves for something more urgent. The player is on their own for the decision.
- **Absent entirely**: ${head} is in a staff meeting / off-ship / unavailable. The player handles this with peers or solo. Peers can be canon NPCs or named guest crewmen.

Avoid: "${head} watches silently as ${crew.name} deliberates." That is cinematically awkward and makes the player feel babysat. If ${head} is physically present in the scene, they must be doing something concrete — issuing an order, cursing at a console, arguing with a guest, giving the player a command that the player must then decide how to execute.
`;
}

/**
 * Returns a batch of 20ish name suggestions, lightly biased toward the featured
 * species for this scenario. The AI is told to pick from these for any guest
 * character — prevents the "Elara and Voss every time" problem without making
 * us track names across sessions.
 */
function buildNamePoolFrame(featuredSpecies: string | null): string {
  const names = pickNames(22, featuredSpecies);
  return `
### GUEST CHARACTER NAME POOL
When introducing a NEW named guest character (not a canon NPC), pick their name from this shuffled pool. Do not reuse "Elara", "Voss", or other generic defaults unless they actually appear in this list — use what's here:

${names.map(n => `  - ${n}`).join('\n')}

Pick names that fit the character's role (an ambassador needs a title, a junior ensign does not). You may adapt a family name slightly if needed (e.g., combine a first name from one entry with a surname from another). Canon NPCs keep their canon names — this pool is ONLY for brand-new characters.
`;
}

/**
 * Returns an assignment-type specific framing block for buildBeatPrompt.
 * Without this the AI treats every assignment as a generic scenario and the
 * scenario dice can drift a SPACE_BATTLE into a diplomatic scene etc.
 */
function buildAssignmentTypeFrame(type: AssignmentType, department: string): string {
  switch (type) {
    case AssignmentType.SPACE_BATTLE: {
      const role = BATTLE_ROLES[department] ?? 'The ship is under attack. Your department needs you at your station.';
      return `
### ASSIGNMENT TYPE FRAME — SPACE BATTLE (MANDATORY)
This scenario MUST take place during ship-to-ship combat. The Enterprise is exchanging fire with one or more hostile vessels (or a hostile station/installation). Every beat unfolds on the bridge, in engineering, at a tactical station, in sickbay receiving casualties, etc. — NOT planetside, NOT in a conference room, NOT a peaceful negotiation.

Station-specific situation for ${department}: ${role}

If the scenario dice suggest a non-combat conflict (first contact, diplomatic impasse, moral dilemma), WEAVE that element INTO the battle (the species is the attacker; the moral dilemma is "fire on them or not"). Do not abandon the combat frame.
`;
    }
    case AssignmentType.AWAY_MISSION:
      return `
### ASSIGNMENT TYPE FRAME — AWAY MISSION (MANDATORY)
This scenario MUST take place off-ship — on a planet surface, derelict vessel, space station, or other away-team destination. The crewmember has beamed down / docked / EVA'd with an away team. Beats unfold in that alien environment. Communication with the Enterprise should feel constrained (comm badges, ship in orbit, etc.), not routine bridge chatter.
`;
    case AssignmentType.DIPLOMATIC:
      return `
### ASSIGNMENT TYPE FRAME — DIPLOMATIC EVENT (MANDATORY)
This scenario MUST be social / diplomatic / political. No combat, no ship crisis. Settings: receptions, negotiations, first-contact protocol, state dinners, mediated disputes, formal inquiries. The challenge is navigating personalities, protocol, and words.
`;
    case AssignmentType.SHIP_CRISIS:
      return `
### ASSIGNMENT TYPE FRAME — SHIP CRISIS (MANDATORY)
This scenario MUST be an internal Enterprise emergency — NOT combat with an external vessel, NOT an away mission. Examples: warp core instability, life-support failure on a deck, intruder/contamination alert, computer malfunction, medical outbreak. Time pressure is real. The ship itself (or people aboard) is in jeopardy.
`;
    case AssignmentType.HOLODECK:
      return `
### ASSIGNMENT TYPE FRAME — HOLODECK (MANDATORY)
This scenario MUST take place inside the holodeck — a training exercise, recreation program, or personal simulation. Lower stakes than real combat. A holodeck malfunction twist is allowed and encouraged (safeties off, characters gaining awareness, program won't end, etc.) but the scene starts INSIDE the simulation.
`;
    case AssignmentType.DUTY:
    default:
      return `
### ASSIGNMENT TYPE FRAME — DUTY ASSIGNMENT
This is a routine duty shift event — a problem in the officer's department, a small interpersonal moment, a minor decision. Not an epic mission. Keep scope appropriately small.
`;
  }
}

function outcomeBandLabel(band: PreviousBeatOutcome['band']): string {
  switch (band) {
    case 'CRIT_SUCCESS': return 'CRITICAL SUCCESS — exceeded expectations';
    case 'SUCCESS': return 'SUCCESS — the plan worked';
    case 'PARTIAL': return 'PARTIAL SUCCESS — the plan worked at a cost';
    case 'SILVER_LINING': return 'FAILURE WITH A SILVER LINING — the plan missed, but something useful emerged';
    case 'FAILURE': return 'FAILURE — the plan did not work';
    case 'CRIT_FAILURE': return 'CRITICAL FAILURE — the plan failed badly';
  }
}

function outcomeBandGuidance(band: PreviousBeatOutcome['band']): string {
  switch (band) {
    case 'CRIT_SUCCESS': return 'The situation is better than expected — but the scenario is not over. Something new escalates or opens up.';
    case 'SUCCESS': return 'The player\'s choice worked as intended. Continue the scenario forward from that clean resolution.';
    case 'PARTIAL': return 'The cost of the partial win should shape the next beat — a complication, a loose thread, or a stakeholder now unhappy.';
    case 'SILVER_LINING': return 'The primary objective was missed, but foreground the silver lining — what was learned, spotted, or gained. Continue forward from there.';
    case 'FAILURE': return 'The previous approach failed. Show the fallout and force the player to adapt. Don\'t punish repeatedly — the failure already cost them.';
    case 'CRIT_FAILURE': return 'Things went seriously wrong. Show the consequence (damage, casualty, lost trust, mission imperilment) and open a path to salvage or adapt.';
  }
}

/** Split-message variant for the API. System = stable officer/voice rules (cached); user = beat recap + consequences. */
export function buildResolutionMessages(
  crew: CrewMember,
  _assignmentType: AssignmentType,
  allBeats: PreviousBeat[],
  cumulativeConsequences: string[],
): { system: string; user: string } {
  const deptHead = DEPARTMENT_HEADS[crew.department];
  const pn = pronounsFor(crew);

  const system = `You are writing the closing scene of a Star Trek TNG episode. This is prose fiction — 2-3 paragraphs, 150-200 words, written as the last beat of a short story.

### Officer
${crew.rank} ${crew.name} of ${crew.department}, reporting to ${deptHead}. ${crew.name} is ${pn.genderLabel} — use ${pn.subject}/${pn.object}/${pn.possessiveAdj} pronouns consistently.

### Voice & rules
- PG, TNG-appropriate tone. Canon characters in character.
- The scene should show how ${crew.name} is affected — tie narrative beats to any consequences: commendation → senior officer acknowledges them; reprimand → awkward debrief; reputation shift → a moment reinforcing that trait; relationship change → brief interaction showing it.
- End on the quiet beat after the action settles.
- WRITE THE SCENE. Do not acknowledge this prompt. Do not summarize. Do not say "here is the resolution" or anything meta. Your entire response must be the narrative text itself, starting with the scene. Example openings: "The corridor lights returned to normal as..." or "${crew.name} stood in the observation lounge as..."`;

  const beatsRecap = allBeats.map((b, i) => {
    const outcomeLine = b.outcomeBand ? `\n  OUTCOME: ${outcomeBandLabel(b.outcomeBand)}` : '';
    return `BEAT ${i + 1}: ${b.narrative.replace(/\n+/g, ' ').slice(0, 300)}...\n  CHOSE: ${b.choiceText}${outcomeLine}`;
  }).join('\n\n');

  const user = `### The 3-beat scenario just completed

${beatsRecap}

### Consequences applied
${cumulativeConsequences.length > 0 ? cumulativeConsequences.join(', ') : 'minimal'}

### Now write the closing scene (150-200 words of prose).`;

  return { system, user };
}

/** @deprecated Use buildResolutionMessages for prompt caching. Kept for back-compat / CLI concatenation. */
export function buildResolutionPrompt(
  crew: CrewMember,
  assignmentType: AssignmentType,
  allBeats: PreviousBeat[],
  cumulativeConsequences: string[],
): string {
  const { system, user } = buildResolutionMessages(crew, assignmentType, allBeats, cumulativeConsequences);
  return `${system}\n\n${user}`;
}
