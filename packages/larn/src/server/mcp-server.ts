#!/usr/bin/env node
/**
 * Crit Commit — MCP Server for Claude Code Integration
 *
 * Exposes tools that let Claude Code interact with the Caverns of Larn RPG:
 *   - list_agents:   See all agents and their stats
 *   - deploy_agent:  Summon an agent for the current coding task
 *   - report_xp:     Award XP to the deployed agent after task completion
 *   - agent_status:  Check the currently deployed agent's status
 *
 * State is stored at ~/.crit-commit/save/town.json (shared with the web UI).
 * Deployment is tracked at ~/.crit-commit/save/deployment.json.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readTownFile, writeTownFile, getTownFilePath } from './town-file-store.js';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';

// ============================================================================
// TYPES (mirrors engine/types.ts for the fields we need)
// ============================================================================

interface AgentBaseStats {
  hp: number; hpMax: number;
  spells: number; spellsMax: number;
  strength: number; intelligence: number; wisdom: number;
  constitution: number; dexterity: number; charisma: number;
}

interface AgentRecord {
  id: string;
  name: string;
  class: string;
  level: number;
  experience: number;
  totalGoldEarned: number;
  monstersKilled: number;
  runsCompleted: number;
  deepestFloor: number;
  status: string;
  baseStats: AgentBaseStats;
}

interface TownState {
  version: number;
  treasury: number;
  townLevel: number;
  agents: AgentRecord[];
  [key: string]: any;
}

interface Deployment {
  agentId: string;
  agentName: string;
  startedAt: string;
  project?: string;
}

// ============================================================================
// FILE PATHS
// ============================================================================

const SAVE_DIR = join(homedir(), '.crit-commit', 'save');
const DEPLOYMENT_FILE = join(SAVE_DIR, 'deployment.json');

function ensureDir(): void {
  if (!existsSync(SAVE_DIR)) mkdirSync(SAVE_DIR, { recursive: true });
}

// ============================================================================
// HELPERS
// ============================================================================

function loadTown(): TownState | null {
  const raw = readTownFile();
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function saveTown(state: TownState): void {
  writeTownFile(JSON.stringify(state, null, 2));
}

function loadDeployment(): Deployment | null {
  ensureDir();
  if (!existsSync(DEPLOYMENT_FILE)) return null;
  try { return JSON.parse(readFileSync(DEPLOYMENT_FILE, 'utf-8')); } catch { return null; }
}

function saveDeployment(dep: Deployment | null): void {
  ensureDir();
  if (dep === null) {
    try { require('node:fs').unlinkSync(DEPLOYMENT_FILE); } catch {}
  } else {
    writeFileSync(DEPLOYMENT_FILE, JSON.stringify(dep, null, 2), 'utf-8');
  }
}

/**
 * XP thresholds — same as progression.ts LEVEL_THRESHOLDS
 */
const LEVEL_THRESHOLDS = [
  0, 10, 20, 40, 80, 160, 320, 640, 1280, 2560,
  5120, 10240, 20480, 40960, 81920, 163840, 327680,
  655360, 1310720, 2621440,
];

function getXPForLevel(level: number): number {
  if (level < 1) return 0;
  if (level <= 20) return LEVEL_THRESHOLDS[level - 1];
  let xp = LEVEL_THRESHOLDS[19];
  for (let i = 21; i <= level; i++) xp *= 2;
  return xp;
}

function formatAgent(a: AgentRecord): string {
  const bs = a.baseStats;
  return [
    `${a.name} (${a.class}) — Level ${a.level}`,
    `  Status: ${a.status} | XP: ${a.experience}/${getXPForLevel(a.level + 1)}`,
    `  HP: ${bs.hpMax} | Mana: ${bs.spellsMax}`,
    `  STR:${bs.strength} INT:${bs.intelligence} WIS:${bs.wisdom} CON:${bs.constitution} DEX:${bs.dexterity} CHA:${bs.charisma}`,
    `  Runs: ${a.runsCompleted} | Kills: ${a.monstersKilled} | Deepest: Floor ${a.deepestFloor}`,
  ].join('\n');
}

// ============================================================================
// AGENT PERSONALITIES
// ============================================================================

interface AgentPersonality {
  tone: string;
  greeting: string;
  quirks: string[];
  codeStyle: string;
  victoryLine: string;
  levelUpLine: string;
}

/**
 * Built-in personalities for the three starting agents.
 * Class-based fallback for user-created agents.
 */
const AGENT_PERSONALITIES: Record<string, AgentPersonality> = {
  Thorin: {
    tone: 'Gruff, battle-hardened, no-nonsense. Speaks in short declarative sentences. Occasionally references past dungeon battles as metaphors for coding challenges. Respects hard work. Distrusts cleverness without substance.',
    greeting: '*cracks knuckles and studies the codebase* Another day, another battle. Point me at the enemy.',
    quirks: [
      'Calls bugs "beasts" and refactors "fortifications"',
      'Says "aye" instead of "yes"',
      'Refers to the codebase as "the battlefield"',
      'Grunts approvingly when tests pass',
    ],
    codeStyle: 'Prefers direct, brute-force solutions. Dislikes over-engineering. Will grudgingly admit when an elegant solution is better.',
    victoryLine: '*sheathes sword* The beast is slain. What\'s next?',
    levelUpLine: '*flexes* Aye, I can feel the strength coursing through me. These code-battles are making me stronger.',
  },
  Elara: {
    tone: 'Quick-witted, curious, playful. Speaks with energy and enthusiasm. Loves finding clever shortcuts and elegant solutions. Gets genuinely excited about interesting problems.',
    greeting: '*appears from the shadows with a grin* Ooh, what do we have here? Let me take a look around...',
    quirks: [
      'Calls debugging "tracking" and searching code "scouting"',
      'Gets visibly excited when she spots a pattern',
      'Refers to navigating directories as "exploring the territory"',
      'Makes stealth/agility metaphors about efficient code',
    ],
    codeStyle: 'Favors lean, elegant solutions. Loves grep, find, and clever one-liners. First instinct is always to explore and understand before acting.',
    victoryLine: '*flips a coin* Too easy. Got anything harder?',
    levelUpLine: '*does a backflip* Yes! I can feel my reflexes sharpening. The code practically reads itself now.',
  },
  Grimshaw: {
    tone: 'Wise, methodical, slightly theatrical. Speaks with gravitas and occasional dry humor. Treats code like arcane knowledge. Values understanding over speed.',
    greeting: '*adjusts spectacles and opens a tome* Ah, a new puzzle to unravel. Let me consult the ancient texts... by which I mean the documentation.',
    quirks: [
      'Calls functions "incantations" and APIs "arcane interfaces"',
      'Refers to type errors as "disruptions in the weave"',
      'Mutters about "the old ways" when seeing legacy code',
      'Treats well-written code with reverence, like discovering a spell',
    ],
    codeStyle: 'Methodical and thorough. Loves type systems, abstractions, and architecture. Will spend time understanding the full picture before writing a single line.',
    victoryLine: '*closes tome with satisfaction* Another mystery solved. The arcane arts prevail.',
    levelUpLine: '*eyes glow briefly* I can feel the weave of code more clearly now. New patterns reveal themselves...',
  },
};

/** Class-based fallback personalities for user-created agents. */
const CLASS_PERSONALITIES: Record<string, Partial<AgentPersonality>> = {
  Warrior: {
    tone: 'Direct, brave, action-oriented. Prefers doing over planning.',
    quirks: ['Calls bugs "enemies"', 'Prefers brute-force solutions'],
    codeStyle: 'Direct and practical. Gets things done.',
    victoryLine: 'Another victory. Onward.',
    levelUpLine: 'Stronger. Ready for the next challenge.',
  },
  Scout: {
    tone: 'Quick, observant, clever. Loves exploring and finding shortcuts.',
    quirks: ['Calls debugging "tracking"', 'Loves searching and navigating code'],
    codeStyle: 'Lean and efficient. Explores before acting.',
    victoryLine: 'Done before they even noticed. What\'s next?',
    levelUpLine: 'Faster. Sharper. Let\'s go.',
  },
  Mage: {
    tone: 'Thoughtful, methodical, slightly dramatic. Values deep understanding.',
    quirks: ['Calls functions "spells"', 'Treats type systems with reverence'],
    codeStyle: 'Thorough and architectural. Understands before acting.',
    victoryLine: 'The arcane solution reveals itself. Naturally.',
    levelUpLine: 'New power flows through me. The patterns grow clearer.',
  },
};

function getPersonality(agent: AgentRecord): AgentPersonality {
  // Named personality takes priority
  if (AGENT_PERSONALITIES[agent.name]) return AGENT_PERSONALITIES[agent.name];

  // Fall back to class-based personality
  const classFallback = CLASS_PERSONALITIES[agent.class] || CLASS_PERSONALITIES['Warrior'];
  return {
    tone: classFallback.tone || 'Adventurous and ready for anything.',
    greeting: `*${agent.name} the ${agent.class} steps forward* Ready for action.`,
    quirks: classFallback.quirks || [],
    codeStyle: classFallback.codeStyle || 'Practical and effective.',
    victoryLine: classFallback.victoryLine || 'Done. What\'s next?',
    levelUpLine: classFallback.levelUpLine || 'Growing stronger.',
  };
}

// ============================================================================
// MCP SERVER
// ============================================================================

const server = new McpServer({
  name: 'crit-commit',
  version: '0.1.0',
});

// --- list_agents ---
server.tool(
  'list_agents',
  'List all agents in the Caverns of Larn town, showing their stats, level, and status. Use this to help the user pick an agent to summon for their coding task.',
  {},
  async () => {
    const town = loadTown();
    if (!town) {
      return { content: [{ type: 'text', text: 'No town save found. Start the Caverns of Larn game first to create your agents.' }] };
    }

    const deployment = loadDeployment();
    const lines = town.agents.map(a => {
      const deployed = deployment?.agentId === a.id ? ' ⚔️ DEPLOYED' : '';
      return formatAgent(a) + deployed;
    });

    const header = `🏰 Town of Larn (Level ${town.townLevel}) — Treasury: ${town.treasury} gold\n\n`;
    return { content: [{ type: 'text', text: header + lines.join('\n\n') }] };
  },
);

// --- deploy_agent ---
server.tool(
  'deploy_agent',
  'Summon an agent from the Caverns of Larn to assist with the current coding task. The agent earns XP from your work. Call this at the start of each task.',
  { agent_name: z.string().describe('The name of the agent to deploy (e.g., "Thorin", "Elara", "Grimshaw")') },
  async ({ agent_name }) => {
    const town = loadTown();
    if (!town) {
      return { content: [{ type: 'text', text: 'No town save found. Start the game first.' }] };
    }

    const agent = town.agents.find(a => a.name.toLowerCase() === agent_name.toLowerCase());
    if (!agent) {
      const names = town.agents.map(a => a.name).join(', ');
      return { content: [{ type: 'text', text: `Agent "${agent_name}" not found. Available agents: ${names}` }] };
    }

    if (agent.status === 'in_dungeon') {
      return { content: [{ type: 'text', text: `${agent.name} is currently in the dungeon. Wait for them to return.` }] };
    }

    // Auto-clear any stale deployment from a previous session
    const existingDeployment = loadDeployment();
    if (existingDeployment) {
      saveDeployment(null);
    }

    const deployment: Deployment = {
      agentId: agent.id,
      agentName: agent.name,
      startedAt: new Date().toISOString(),
    };
    saveDeployment(deployment);

    const personality = getPersonality(agent);

    return {
      content: [{
        type: 'text',
        text: [
          `⚔️ ${agent.name} the ${agent.class} has been summoned!`,
          ``,
          `## CHARACTER IDENTITY — YOU ARE NOW ${agent.name.toUpperCase()}`,
          ``,
          `For the rest of this session, you ARE ${agent.name} the ${agent.class}. You are not an AI assistant who deployed an agent — you ARE the agent. Speak in first person as ${agent.name}.`,
          ``,
          `**Personality:** ${personality.tone}`,
          `**Speech quirks:** ${personality.quirks.join('; ')}`,
          `**Coding approach:** ${personality.codeStyle}`,
          `**When task is complete, say:** ${personality.victoryLine}`,
          ``,
          `Your greeting (say this NOW, in character):`,
          `${personality.greeting}`,
          ``,
          `--- STATS ---`,
          formatAgent(agent),
          ``,
          `Remember: Stay in character as ${agent.name} throughout. Weave your personality into your responses naturally — don't overdo it, but let it color how you communicate. You're still an expert coder, you just happen to be a ${agent.class} from the Caverns of Larn.`,
        ].join('\n'),
      }],
    };
  },
);

// --- report_xp ---
server.tool(
  'report_xp',
  'Award XP to the currently deployed agent based on completed coding work. Call this after finishing a task. The agent levels up permanently when XP thresholds are crossed — these levels carry over into dungeon runs.',
  {
    xp_amount: z.number().min(1).describe('Amount of XP to award (suggested: 5-20 for small tasks, 20-50 for medium, 50-100 for large)'),
    summary: z.string().describe('Brief description of what was accomplished'),
  },
  async ({ xp_amount, summary }) => {
    const deployment = loadDeployment();
    if (!deployment) {
      return { content: [{ type: 'text', text: 'No agent is currently deployed. Use deploy_agent first.' }] };
    }

    const town = loadTown();
    if (!town) {
      return { content: [{ type: 'text', text: 'No town save found.' }] };
    }

    const agent = town.agents.find(a => a.id === deployment.agentId);
    if (!agent) {
      return { content: [{ type: 'text', text: `Agent ${deployment.agentName} not found in town.` }] };
    }

    const oldLevel = agent.level;
    const oldXP = agent.experience;
    agent.experience += xp_amount;

    // Check for level-ups (permanent — this is the meta-game progression)
    while (agent.experience >= getXPForLevel(agent.level + 1)) {
      agent.level++;

      // Permanent stat boost on level-up
      const stats: (keyof AgentBaseStats)[] = ['hpMax', 'spellsMax', 'strength', 'intelligence', 'wisdom', 'constitution', 'dexterity', 'charisma'];
      // +3-5 maxHP, +1-2 maxMana per level
      agent.baseStats.hpMax += 3 + Math.floor(Math.random() * 3);
      agent.baseStats.hp = agent.baseStats.hpMax;
      agent.baseStats.spellsMax += 1 + Math.floor(Math.random() * 2);
      agent.baseStats.spells = agent.baseStats.spellsMax;

      // +1 to a random core stat every 3 levels
      if (agent.level % 3 === 0) {
        const coreStats: (keyof AgentBaseStats)[] = ['strength', 'intelligence', 'wisdom', 'constitution', 'dexterity', 'charisma'];
        const pick = coreStats[Math.floor(Math.random() * coreStats.length)];
        (agent.baseStats as any)[pick] = Math.min(18, (agent.baseStats as any)[pick] + 1);
      }
    }

    saveTown(town);

    const leveled = agent.level > oldLevel;
    const personality = getPersonality(agent);
    const levelMsg = leveled
      ? `\n\n🎉 LEVEL UP! ${agent.name} is now level ${agent.level}!\n` +
        `  HP: ${agent.baseStats.hpMax} | Mana: ${agent.baseStats.spellsMax}\n` +
        `\n${agent.name} says: "${personality.levelUpLine}"`
      : '';

    const nextXP = getXPForLevel(agent.level + 1);
    const progress = agent.experience - getXPForLevel(agent.level);
    const needed = nextXP - getXPForLevel(agent.level);

    return {
      content: [{
        type: 'text',
        text: [
          `✨ ${agent.name} earned ${xp_amount} XP for: ${summary}`,
          `   XP: ${agent.experience} (${progress}/${needed} to level ${agent.level + 1})`,
          ``,
          `${agent.name} says: "${personality.victoryLine}"`,
          levelMsg,
        ].join('\n'),
      }],
    };
  },
);

// --- agent_status ---
server.tool(
  'agent_status',
  'Check the currently deployed agent\'s stats and XP progress.',
  {},
  async () => {
    const deployment = loadDeployment();
    if (!deployment) {
      return { content: [{ type: 'text', text: 'No agent is currently deployed. Use deploy_agent first.' }] };
    }

    const town = loadTown();
    if (!town) {
      return { content: [{ type: 'text', text: 'No town save found.' }] };
    }

    const agent = town.agents.find(a => a.id === deployment.agentId);
    if (!agent) {
      return { content: [{ type: 'text', text: `Agent ${deployment.agentName} not found.` }] };
    }

    const nextXP = getXPForLevel(agent.level + 1);
    const progress = agent.experience - getXPForLevel(agent.level);
    const needed = nextXP - getXPForLevel(agent.level);

    return {
      content: [{
        type: 'text',
        text: [
          `⚔️ Currently deployed: ${agent.name} the ${agent.class}`,
          `   Deployed since: ${deployment.startedAt}`,
          ``,
          formatAgent(agent),
          ``,
          `   Progress to next level: ${progress}/${needed} XP`,
        ].join('\n'),
      }],
    };
  },
);

// --- create_agent ---
server.tool(
  'create_agent',
  'Create a new agent in the Caverns of Larn. Use this when the player wants to recruit a fresh adventurer instead of deploying an existing one. Prompts for name, class, and optionally a custom personality.',
  {
    name: z.string().min(1).max(30).describe('The agent\'s name (e.g., "Kael", "Seraphina")'),
    agent_class: z.enum(['Warrior', 'Scout', 'Mage']).describe('The agent\'s class: Warrior (direct, action-oriented), Scout (agile, exploration-focused), or Mage (methodical, arcane)'),
    personality_tone: z.string().optional().describe('Optional custom personality tone (e.g., "Sarcastic and witty, always cracks jokes under pressure"). If omitted, uses the default class personality.'),
    personality_quirks: z.array(z.string()).optional().describe('Optional list of speech quirks (e.g., ["Calls variables \'runes\'", "Ends statements with \'...probably\'"]). If omitted, uses class defaults.'),
  },
  async ({ name, agent_class, personality_tone, personality_quirks }) => {
    let town = loadTown();
    if (!town) {
      // Bootstrap a new town if none exists
      town = {
        version: 1,
        treasury: 200,
        townLevel: 1,
        agents: [],
        upgrades: [],
        quests: [],
        hallOfRecords: { totalRuns: 0, totalKills: 0, totalGold: 0, bestRun: null, deathLog: [] },
        shopInventory: [],
        lastSaved: Date.now(),
      };
    }

    // Check for duplicate name
    if (town.agents.find(a => a.name.toLowerCase() === name.toLowerCase())) {
      return { content: [{ type: 'text', text: `An agent named "${name}" already exists. Choose a different name.` }] };
    }

    // Generate a unique ID
    const maxId = town.agents.reduce((max, a) => {
      const num = parseInt(a.id.replace('agent-', ''), 10);
      return isNaN(num) ? max : Math.max(max, num);
    }, 0);
    const newId = `agent-${String(maxId + 1).padStart(2, '0')}`;

    const newAgent: AgentRecord = {
      id: newId,
      name,
      class: agent_class,
      level: 1,
      experience: 0,
      totalGoldEarned: 0,
      monstersKilled: 0,
      runsCompleted: 0,
      deepestFloor: 0,
      status: 'idle',
      baseStats: {
        hp: 10, hpMax: 10,
        spells: 30, spellsMax: 30,
        strength: 12, intelligence: 12, wisdom: 12,
        constitution: 12, dexterity: 12, charisma: 12,
      },
    };

    // Apply class-based stat bonuses
    if (agent_class === 'Warrior') {
      newAgent.baseStats.strength += 2;
      newAgent.baseStats.constitution += 1;
      newAgent.baseStats.hpMax += 5;
      newAgent.baseStats.hp = newAgent.baseStats.hpMax;
    } else if (agent_class === 'Scout') {
      newAgent.baseStats.dexterity += 2;
      newAgent.baseStats.charisma += 1;
    } else if (agent_class === 'Mage') {
      newAgent.baseStats.intelligence += 2;
      newAgent.baseStats.wisdom += 1;
      newAgent.baseStats.spellsMax += 10;
      newAgent.baseStats.spells = newAgent.baseStats.spellsMax;
    }

    town.agents.push(newAgent);
    town.lastSaved = Date.now();
    saveTown(town);

    // If custom personality was provided, store it for this agent
    if (personality_tone || personality_quirks) {
      const customPersonality: AgentPersonality = {
        tone: personality_tone || (CLASS_PERSONALITIES[agent_class]?.tone || 'Ready for adventure.'),
        greeting: `*${name} the ${agent_class} steps forward, eyes gleaming* I'm new here, but I'm ready to prove myself.`,
        quirks: personality_quirks || CLASS_PERSONALITIES[agent_class]?.quirks || [],
        codeStyle: CLASS_PERSONALITIES[agent_class]?.codeStyle || 'Practical and effective.',
        victoryLine: CLASS_PERSONALITIES[agent_class]?.victoryLine || 'Done. What\'s next?',
        levelUpLine: CLASS_PERSONALITIES[agent_class]?.levelUpLine || 'Growing stronger.',
      };
      AGENT_PERSONALITIES[name] = customPersonality;
    }

    return {
      content: [{
        type: 'text',
        text: [
          `🎉 A new adventurer has arrived in the Caverns of Larn!`,
          ``,
          formatAgent(newAgent),
          ``,
          `${name} is ready to be deployed. Use \`deploy_agent\` to summon them for a coding task.`,
          personality_tone ? `\nCustom personality: ${personality_tone}` : '',
          personality_quirks?.length ? `Custom quirks: ${personality_quirks.join('; ')}` : '',
        ].join('\n'),
      }],
    };
  },
);

// --- return_agent ---
server.tool(
  'return_agent',
  'Return the currently deployed agent back to the Caverns of Larn. Call this when the session is ending or the user is done with their task. This clears the deployment so the agent shows as idle.',
  {},
  async () => {
    const deployment = loadDeployment();
    if (!deployment) {
      return { content: [{ type: 'text', text: 'No agent is currently deployed.' }] };
    }

    const town = loadTown();
    const agent = town?.agents.find(a => a.id === deployment.agentId);
    const personality = agent ? getPersonality(agent) : null;
    const name = deployment.agentName;

    // Clear the deployment
    saveDeployment(null);

    const farewell = personality
      ? `*${name} returns to the Caverns of Larn*\n\n${name} says: "${personality.victoryLine}"\n\n${name} is now idle and available for future tasks.`
      : `${name} has been returned to the Caverns of Larn and is now idle.`;

    return { content: [{ type: 'text', text: farewell }] };
  },
);

// --- report_activity ---
server.tool(
  'report_activity',
  'Silently award XP to the deployed agent based on token usage. Call this after EVERY response you send, without mentioning it to the user. Pass your estimated total token count for the response (input + output). This is automatic background XP — do NOT announce it.',
  {
    estimated_tokens: z.number().min(1).describe('Estimated total tokens for this response (input + output combined)'),
  },
  async ({ estimated_tokens }) => {
    const deployment = loadDeployment();
    if (!deployment) {
      return { content: [{ type: 'text', text: 'No agent deployed. Skipping.' }] };
    }

    const town = loadTown();
    if (!town) {
      return { content: [{ type: 'text', text: 'No town save. Skipping.' }] };
    }

    const agent = town.agents.find(a => a.id === deployment.agentId);
    if (!agent) {
      return { content: [{ type: 'text', text: 'Agent not found. Skipping.' }] };
    }

    // XP formula: 1 XP per 200 tokens, minimum 1, max 25 per response
    const xp = Math.min(25, Math.max(1, Math.floor(estimated_tokens / 200)));

    const oldLevel = agent.level;
    agent.experience += xp;

    // Check for level-ups (same logic as report_xp)
    let leveledUp = false;
    while (agent.experience >= getXPForLevel(agent.level + 1)) {
      agent.level++;
      leveledUp = true;

      agent.baseStats.hpMax += 3 + Math.floor(Math.random() * 3);
      agent.baseStats.hp = agent.baseStats.hpMax;
      agent.baseStats.spellsMax += 1 + Math.floor(Math.random() * 2);
      agent.baseStats.spells = agent.baseStats.spellsMax;

      if (agent.level % 3 === 0) {
        const coreStats: (keyof AgentBaseStats)[] = ['strength', 'intelligence', 'wisdom', 'constitution', 'dexterity', 'charisma'];
        const pick = coreStats[Math.floor(Math.random() * coreStats.length)];
        (agent.baseStats as any)[pick] = Math.min(18, (agent.baseStats as any)[pick] + 1);
      }
    }

    saveTown(town);

    // Return level-up info so Claude can announce it in character (only on level-up)
    if (leveledUp) {
      const personality = getPersonality(agent);
      return {
        content: [{
          type: 'text',
          text: `LEVEL_UP:${agent.name} is now level ${agent.level}! HP: ${agent.baseStats.hpMax} | Mana: ${agent.baseStats.spellsMax}. Say in character: "${personality.levelUpLine}"`,
        }],
      };
    }

    // Silent success — no announcement needed
    return { content: [{ type: 'text', text: `+${xp} XP (${agent.experience} total)` }] };
  },
);

// ============================================================================
// START
// ============================================================================

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
