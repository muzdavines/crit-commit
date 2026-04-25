import { OutcomeBand } from '../types.js';

// ── Build the user turn that asks for an outcome ──────

export interface OutcomeFactors {
  skill: { name: string | null; level: number; bonus: number };
  reputation: { lean: string | null; score: number; bonus: number };
  relationship: { npcId: string | null; npcName: string | null; score: number; bonus: number };
  rank: { rank: string; bonus: number };
  difficulty: { label: string; dc: number };
  expectedMargin: number;
}

export interface BuildOutcomeInput {
  choiceId: string;       // 'A', 'B', 'C'
  choiceText: string;
  band: OutcomeBand;
  margin: number;
  roll: number;
  factors: OutcomeFactors;
}

/** The user-turn string for /api/generate-outcome. No system needed — it's cached from beat call. */
export function buildOutcomeUserTurn(input: BuildOutcomeInput): string {
  const { choiceId, choiceText, band, margin, roll, factors } = input;
  const bandLabel = outcomeBandLabel(band);

  // Build a compact factor breakdown. Only list non-zero contributors so the AI
  // focuses on what actually shaped the roll.
  const breakdown: string[] = [];
  if (factors.skill.name) {
    breakdown.push(`${factors.skill.name} Lv ${factors.skill.level} (+${factors.skill.bonus})`);
  }
  if (factors.reputation.bonus !== 0) {
    const sign = factors.reputation.bonus > 0 ? '+' : '';
    breakdown.push(`${factors.reputation.lean} rep ${sign}${factors.reputation.bonus}`);
  }
  if (factors.relationship.npcName && factors.relationship.bonus !== 0) {
    const sign = factors.relationship.bonus > 0 ? '+' : '';
    breakdown.push(`${factors.relationship.npcName} ${sign}${factors.relationship.bonus}`);
  }
  if (factors.rank.bonus !== 0) {
    breakdown.push(`${factors.rank.rank} +${factors.rank.bonus}`);
  }
  breakdown.push(`${factors.difficulty.label} DC ${factors.difficulty.dc}`);

  const marginStr = margin >= 0 ? `+${margin}` : `${margin}`;

  // Flavor hints for nat-20 and nat-1 rolls — the prose should feel appropriately dramatic.
  const dramaHint =
    roll === 20
      ? ' **Natural 20** — this is an exceptional moment. Write it with genuine punch; the officer exceeds what they thought possible.'
      : roll === 1
        ? ' **Natural 1** — this is a catastrophic blunder. Real consequence, no sugar-coating.'
        : '';

  return `The player picked **CHOICE ${choiceId}**: "${choiceText}"

They rolled: **1d20 = ${roll}**, modifiers: ${breakdown.join(' · ')} → **margin ${marginStr}** → **${bandLabel}**.${dramaHint}

Write the outcome of this attempt, following the Outcome output format from your system instructions: 1-2 sentences of what happens, then a new line with \`CONSEQUENCES: <codes>\`. Stay grounded in the scene you just set up — reference the characters, objects, and stakes specifically.`;
}

function outcomeBandLabel(band: OutcomeBand): string {
  switch (band) {
    case 'CRIT_SUCCESS': return 'CRITICAL SUCCESS';
    case 'SUCCESS': return 'SUCCESS';
    case 'PARTIAL': return 'PARTIAL SUCCESS';
    case 'SILVER_LINING': return 'FAILURE WITH A SILVER LINING';
    case 'FAILURE': return 'FAILURE';
    case 'CRIT_FAILURE': return 'CRITICAL FAILURE';
  }
}

// ── Parse the outcome response ────────────────────────

export interface ParsedOutcome {
  text: string;
  consequences: string[];
}

/**
 * Parse the AI's outcome response. Expected shape:
 *   [1-2 sentences of prose]
 *   CONSEQUENCES: code1, code2, code3
 *
 * Tolerant of whitespace, leading markdown (bold/italic), and missing CONSEQUENCES.
 */
export function parseOutcomeResponse(response: string): ParsedOutcome {
  // Find the CONSEQUENCES line. Allow indentation and optional markdown wrappers.
  const consMatch = response.match(/^\s*\**\s*CONSEQUENCES:\s*(.+?)\s*\**\s*$/im);
  let consequences: string[] = [];
  let text = response.trim();

  if (consMatch) {
    consequences = consMatch[1].split(',').map((c) => c.trim()).filter(Boolean);
    // Strip the full matched line + any leading/trailing whitespace
    text = response.replace(consMatch[0], '').trim();
  }

  // Strip common markdown wrappers
  text = text.replace(/^\s*\*\*/gm, '').replace(/\*\*\s*$/gm, '');
  // Collapse excessive blank lines
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  return { text, consequences };
}
