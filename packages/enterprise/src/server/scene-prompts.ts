import { CrewMember, NarrativeState, Relationship, DEPARTMENT_HEADS } from '../types.js';
import { getNPCsForDepartment } from './npc-database.js';

export function buildDutyAssignmentPrompt(crew: CrewMember, narrative: NarrativeState): string {
  const recentTags = narrative.recentChoiceTags.slice(-10);
  const personality = recentTags.length > 0
    ? `Recent behavioral tendencies: ${recentTags.join(', ')}`
    : 'No established behavioral pattern yet (new officer).';

  const recentLog = narrative.stardateLog.slice(-3);
  const logContext = recentLog.length > 0
    ? `Recent duty log:\n${recentLog.map(e => `  - ${e}`).join('\n')}`
    : 'No prior duty log entries.';

  return `## DUTY ASSIGNMENT — SCENE GENERATION

You are the game master for a Star Trek TNG RPG. Generate a short duty assignment scene for this crewmember.

### Character
- Name: ${crew.name}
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

function buildRelationshipSection(relationships: Relationship[]): string {
  if (relationships.length === 0) {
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
