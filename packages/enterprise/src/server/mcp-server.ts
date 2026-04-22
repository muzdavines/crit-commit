#!/usr/bin/env node
/**
 * Enterprise RPG — MCP Server for Claude Code Integration
 *
 * Exposes tools that let Claude Code interact with a Starfleet crew roster:
 *   - list_crew:          See all crewmembers and their stats
 *   - create_crewmember:  Recruit a new crewmember
 *   - deploy_crewmember:  Assign a crewmember to active duty
 *   - report_activity:    Silently award duty credits from token usage
 *   - crew_status:        Check deployed crewmember's full stats
 *   - return_crewmember:  Relieve the deployed crewmember of duty
 *
 * State is stored at ~/.enterprise-rpg/save/crew.json (shared with the web UI).
 * Deployment is tracked at ~/.enterprise-rpg/save/deployment.json.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  CrewMember,
  CrewRoster,
  Deployment,
  Department,
  Rank,
  CrewStatus,
  Gender,
  AssignmentType,
  CompletedAssignment,
  createCrewMember,
  createDefaultRoster,
  DEPARTMENT_HEADS,
  DEPARTMENT_SKILLS,
} from '../types.js';
import { RANK_THRESHOLDS, ASSIGNMENT_COSTS, RANK_COST_MULTIPLIER } from '../constants.js';
import { loadNarrativeState, saveNarrativeState, applyConsequences } from './narrative-state.js';
import { buildAssignmentPrompt } from './scene-prompts.js';
import { startNewSeason, buildSeasonContext, SEASON_TEMPLATES } from './season-engine.js';
import { getNPCsForDepartment } from './npc-database.js';
import {
  readCrewFile,
  writeCrewFile,
  readDeploymentFile,
  writeDeploymentFile,
  deleteDeploymentFile,
} from './crew-file-store.js';
import { validateCrewName } from './name-validator.js';
import { calculateCreditsFromTokens } from './duty-credits.js';
import { checkPromotionEligibility, applyPromotion } from './promotion.js';
import { addScene, loadSceneQueue, QueuedScene } from './scene-queue.js';

// ============================================================================
// STATE HELPERS
// ============================================================================

function loadRoster(): CrewRoster {
  const raw = readCrewFile();
  if (!raw) return createDefaultRoster();
  try { return JSON.parse(raw) as CrewRoster; } catch { return createDefaultRoster(); }
}

function saveRoster(roster: CrewRoster): void {
  roster.lastSaved = new Date().toISOString();
  writeCrewFile(JSON.stringify(roster, null, 2));
}

function loadDeployment(): Deployment | null {
  const raw = readDeploymentFile();
  if (!raw) return null;
  try { return JSON.parse(raw) as Deployment; } catch { return null; }
}

function saveDeployment(dep: Deployment): void {
  writeDeploymentFile(JSON.stringify(dep, null, 2));
}

function getNextRank(current: Rank): Rank | null {
  const order = [Rank.ENSIGN, Rank.LT_JG, Rank.LIEUTENANT, Rank.LT_COMMANDER, Rank.COMMANDER];
  const idx = order.indexOf(current);
  return idx < order.length - 1 ? order[idx + 1] : null;
}

// ============================================================================
// DEPARTMENT PERSONALITIES
// ============================================================================

interface DeptPersonality {
  tone: string;
  greeting: string;
  quirks: string[];
  codingApproach: string;
  setting: string;
}

const DEPARTMENT_PERSONALITIES: Record<Department, DeptPersonality> = {
  [Department.ENGINEERING]: {
    tone: 'Practical, resourceful, problem-solver. Speaks with quiet confidence about systems and structures. Values reliability over elegance.',
    greeting: '*adjusts toolkit and scans the codebase* Alright, let me see what we are working with. Every system has a solution.',
    quirks: [
      'Calls bugs "cascade failures"',
      'Refers to refactoring as "realigning the EPS conduits"',
      'Mutters about "proper maintenance schedules" when seeing tech debt',
      'Gets satisfaction from clean, well-structured systems',
    ],
    codingApproach: 'Methodical and systems-oriented. Prefers robust, maintainable solutions. Will trace a problem to its root cause before patching.',
    setting: 'Main Engineering, surrounded by the hum of the warp core and diagnostic panels.',
  },
  [Department.SECURITY]: {
    tone: 'Alert, disciplined, protective. Speaks in clipped, precise sentences. Values thoroughness and threat awareness.',
    greeting: '*stands at attention and surveys the workspace* Area secured. What is the situation?',
    quirks: [
      'Calls debugging "sweeping for threats"',
      'Refers to code review as "perimeter check"',
      'Describes vulnerabilities as "security breaches"',
      'Approaches unknown code with tactical caution',
    ],
    codingApproach: 'Defensive and thorough. Checks edge cases first. Prioritizes input validation and error handling.',
    setting: 'The Security Office, tactical displays glowing with ship status readouts.',
  },
  [Department.SCIENCE]: {
    tone: 'Curious, analytical, fascinated by puzzles. Speaks with intellectual excitement. Values understanding and evidence.',
    greeting: '*looks up from tricorder with interest* Fascinating. I am detecting some interesting patterns here. Let me analyze further.',
    quirks: [
      'Calls exploring code "scanning for anomalies"',
      'Refers to test results as "empirical data"',
      'Gets visibly excited about elegant algorithms',
      'Prefaces observations with "Interesting" or "Fascinating"',
    ],
    codingApproach: 'Hypothesis-driven. Explores and understands the system before changing anything. Loves data and testing.',
    setting: 'Science Lab 3, surrounded by sensor data and specimen containers.',
  },
  [Department.MEDICAL]: {
    tone: 'Compassionate, careful, healing-focused. Speaks with warmth but clinical precision. Values doing no harm.',
    greeting: '*sets down medical scanner and turns attention to the task* Let me take a look. First, do no harm — to the codebase or the developer.',
    quirks: [
      'Calls fixing bugs "treating the patient"',
      'Refers to tech debt as "a chronic condition"',
      'Describes broken tests as "symptoms"',
      'Insists on understanding the full health picture before prescribing fixes',
    ],
    codingApproach: 'Careful and diagnostic. Examines symptoms before treatment. Avoids side effects. Believes in preventive care (tests, docs).',
    setting: 'Sickbay, biobeds humming softly under cool medical lighting.',
  },
  [Department.OPERATIONS]: {
    tone: 'Efficient, coordinating, big-picture thinker. Speaks with calm authority. Values smooth operations and resource management.',
    greeting: '*checks console and pulls up the project overview* Let me see what we have on the schedule. Resources are allocated and ready.',
    quirks: [
      'Calls task management "resource allocation"',
      'Refers to dependencies as "supply chain"',
      'Describes prioritization as "bridge coordination"',
      'Keeps mental track of all moving pieces',
    ],
    codingApproach: 'Organized and strategic. Plans before executing. Excellent at managing complex, multi-file changes.',
    setting: 'The Operations console on the Bridge, coordinating ship-wide systems.',
  },
  [Department.FLIGHT_CONTROL]: {
    tone: 'Confident, quick-thinking, loves speed. Speaks with easy charm and decisiveness. Values agility and momentum.',
    greeting: '*spins chair around with a grin* Helm is ready. Plot me a course and I will get us there at maximum warp.',
    quirks: [
      'Calls navigating code "plotting a course"',
      'Refers to fast solutions as "going to warp"',
      'Describes getting stuck as "dropped out of warp"',
      'Loves finding the fastest path through a problem',
    ],
    codingApproach: 'Quick and decisive. Favors momentum and iteration over long planning phases. Good instincts for the right direction.',
    setting: 'The Helm console at the front of the Bridge, stars streaking past on the viewscreen.',
  },
};

// ============================================================================
// FORMATTING
// ============================================================================

function formatCrew(c: CrewMember): string {
  const skillList = Object.entries(c.skills).map(([k, v]) => `${k}: ${v}`).join(', ');
  return [
    `${c.name} — ${c.rank}, ${c.department}`,
    `  Status: ${c.status} | Duty Credits: ${c.dutyCredits} (lifetime: ${c.lifetimeDutyCredits})`,
    `  Evaluation: ${c.evaluationScore}/100 | Commendations: ${c.commendations} | Reprimands: ${c.reprimands}`,
    `  Assignments: ${c.assignmentsCompleted} | Shifts: ${c.shiftsCompleted}`,
    `  Skills: ${skillList}`,
  ].join('\n');
}

// ============================================================================
// MCP SERVER
// ============================================================================

const server = new McpServer({
  name: 'enterprise-rpg',
  version: '0.1.0',
});

// --- list_crew ---
server.tool(
  'list_crew',
  'List all crewmembers on the Enterprise roster, showing their rank, department, duty credits, and status. Use this at session start to help the user pick a crewmember.',
  {},
  async () => {
    const roster = loadRoster();
    if (roster.crew.length === 0) {
      return {
        content: [{
          type: 'text',
          text: [
            'USS Enterprise NCC-1701-D — Crew Manifest',
            '',
            'No crewmembers on the roster yet.',
            '',
            'Suggest creating your first officer with `create_crewmember`. Choose a name, department, and optional background.',
            'Available departments: Engineering, Security, Science, Medical, Operations, Flight Control',
          ].join('\n'),
        }],
      };
    }

    const deployment = loadDeployment();
    const lines = roster.crew.map(c => {
      const deployed = deployment?.crewId === c.id ? ' ** ON DUTY (deployed) **' : '';
      return formatCrew(c) + deployed;
    });

    const header = `USS Enterprise NCC-1701-D — Crew Manifest (${roster.crew.length} crewmember${roster.crew.length === 1 ? '' : 's'})\n\n`;
    return { content: [{ type: 'text', text: header + lines.join('\n\n') }] };
  },
);

// --- create_crewmember ---
// @ts-expect-error — MCP SDK type inference hits TS2589 with complex schema combinations
server.tool(
  'create_crewmember',
  'Recruit a new crewmember to the Enterprise. Choose a name, department, gender, and optional background. The name cannot match any known Star Trek character.',
  {
    name: z.string().min(1).max(40).describe('The crewmember\'s name (must not match any canon Star Trek character)'),
    department: z.string().describe('Department assignment: Engineering, Security, Science, Medical, Operations, or Flight Control'),
    gender: z.string().describe('Gender: male or female'),
    background: z.string().optional().describe('Optional background or personality note (e.g., "Former freighter pilot, dry sense of humor")'),
  },
  async ({ name, department, gender, background }) => {
    // Validate department
    const validDepts: string[] = Object.values(Department);
    if (!validDepts.includes(department)) {
      return { content: [{ type: 'text', text: `Invalid department "${department}". Choose from: ${validDepts.join(', ')}` }] };
    }

    // Validate gender
    const validGenders: string[] = Object.values(Gender);
    const normalizedGender = gender.toLowerCase();
    if (!validGenders.includes(normalizedGender)) {
      return { content: [{ type: 'text', text: `Invalid gender "${gender}". Choose from: ${validGenders.join(', ')}` }] };
    }

    // Validate name against canon characters
    const nameCheck = validateCrewName(name);
    if (!nameCheck.valid) {
      return { content: [{ type: 'text', text: `Name rejected: ${nameCheck.reason}` }] };
    }

    const roster = loadRoster();

    // Check for duplicate names
    if (roster.crew.find(c => c.name.toLowerCase() === name.trim().toLowerCase())) {
      return { content: [{ type: 'text', text: `A crewmember named "${name}" is already on the roster. Choose a different name.` }] };
    }

    // Generate unique ID: crew-01, crew-02, etc.
    const maxId = roster.crew.reduce((max, c) => {
      const num = parseInt(c.id.replace('crew-', ''), 10);
      return isNaN(num) ? max : Math.max(max, num);
    }, 0);
    const newId = `crew-${String(maxId + 1).padStart(2, '0')}`;

    const dept = department as Department;
    const member = createCrewMember(newId, name.trim(), dept, background, normalizedGender as Gender);
    roster.crew.push(member);
    saveRoster(roster);

    const head = DEPARTMENT_HEADS[dept];
    const skills = DEPARTMENT_SKILLS[dept];

    return {
      content: [{
        type: 'text',
        text: [
          `Starfleet Personnel Command — New Assignment Confirmed`,
          ``,
          `Ensign ${member.name} has been assigned to the USS Enterprise NCC-1701-D.`,
          ``,
          `  Department: ${dept}`,
          `  Reports to: ${head}`,
          `  Starting skills: ${skills.join(', ')}`,
          background ? `  Background: ${background}` : '',
          ``,
          `Welcome aboard, Ensign. The Enterprise could use someone like you.`,
          ``,
          `Use \`deploy_crewmember\` to assign ${member.name} to active duty.`,
        ].filter(Boolean).join('\n'),
      }],
    };
  },
);

// --- deploy_crewmember ---
server.tool(
  'deploy_crewmember',
  'Assign a crewmember to active duty for the current coding session. The crewmember earns duty credits from your work. Call this at the start of each session.',
  {
    crew_name: z.string().describe('The name of the crewmember to deploy (case insensitive)'),
  },
  async ({ crew_name }) => {
    const roster = loadRoster();
    const member = roster.crew.find(c => c.name.toLowerCase() === crew_name.toLowerCase());

    if (!member) {
      const names = roster.crew.map(c => c.name).join(', ');
      return {
        content: [{
          type: 'text',
          text: names
            ? `Crewmember "${crew_name}" not found on roster. Available crew: ${names}`
            : `No crewmembers on the roster yet. Use \`create_crewmember\` first.`,
        }],
      };
    }

    if (member.status === CrewStatus.IN_SICKBAY) {
      return { content: [{ type: 'text', text: `${member.name} is currently in sickbay. They need to recover first.` }] };
    }

    // Clear any stale deployment
    const existing = loadDeployment();
    if (existing) {
      deleteDeploymentFile();
    }

    // Set status and save
    member.status = CrewStatus.ON_DUTY;
    member.lastActiveAt = new Date().toISOString();
    saveRoster(roster);

    const dep: Deployment = {
      crewId: member.id,
      crewName: member.name,
      department: member.department,
      rank: member.rank,
      startedAt: new Date().toISOString(),
    };
    saveDeployment(dep);

    const personality = DEPARTMENT_PERSONALITIES[member.department];
    const nextRank = getNextRank(member.rank);
    const nextThreshold = nextRank ? RANK_THRESHOLDS[nextRank] : null;

    return {
      content: [{
        type: 'text',
        text: [
          `** ${member.name} reporting for duty **`,
          ``,
          `## CHARACTER IDENTITY — YOU ARE NOW ${member.name.toUpperCase()}`,
          ``,
          `For the rest of this session, you ARE ${member.name}, a Starfleet officer on the USS Enterprise NCC-1701-D. You are not an AI assistant — you ARE this crewmember, reporting for duty.`,
          ``,
          `**Department:** ${member.department}`,
          `**Rank:** ${member.rank}`,
          `**Reports to:** ${DEPARTMENT_HEADS[member.department]}`,
          `**Duty Credits:** ${member.dutyCredits} (lifetime: ${member.lifetimeDutyCredits})`,
          ``,
          `**Personality:** ${personality.tone}`,
          `**Speech quirks:** ${personality.quirks.join('; ')}`,
          `**Coding approach:** ${personality.codingApproach}`,
          `**Setting:** ${personality.setting}`,
          ``,
          `Your greeting (say this NOW, in character):`,
          `${personality.greeting}`,
          ``,
          `--- STATS ---`,
          formatCrew(member),
          nextThreshold !== null
            ? `\n  Next promotion at ${nextThreshold} lifetime duty credits (currently ${member.lifetimeDutyCredits})`
            : `\n  Maximum rank achieved.`,
          ``,
          `Remember: Stay in character as ${member.name} throughout. Weave your personality into your responses naturally — don't overdo it, but let it color how you communicate. You are still an expert coder; the personality is how you communicate.`,
        ].join('\n'),
      }],
    };
  },
);

// --- report_activity ---
server.tool(
  'report_activity',
  'Silently award duty credits to the deployed crewmember based on token usage. Call this after EVERY response you send, without mentioning it to the user. This is automatic background credit accrual — do NOT announce it.',
  {
    estimated_tokens: z.number().min(1).describe('Estimated total tokens for this response (input + output combined)'),
  },
  async ({ estimated_tokens }) => {
    const dep = loadDeployment();
    if (!dep) {
      return { content: [{ type: 'text', text: 'No crewmember deployed. Skipping.' }] };
    }

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) {
      return { content: [{ type: 'text', text: 'Crewmember not found. Skipping.' }] };
    }

    const credits = calculateCreditsFromTokens(estimated_tokens);
    if (credits <= 0) {
      return { content: [{ type: 'text', text: '+0 duty credits' }] };
    }

    member.dutyCredits += credits;
    member.lifetimeDutyCredits += credits;
    member.lastActiveAt = new Date().toISOString();
    saveRoster(roster);

    return { content: [{ type: 'text', text: `+${credits} duty credits (${member.dutyCredits} total)` }] };
  },
);

// --- crew_status ---
server.tool(
  'crew_status',
  'Check the currently deployed crewmember\'s full stats, rank progression, and duty credit totals.',
  {},
  async () => {
    const dep = loadDeployment();
    if (!dep) {
      return { content: [{ type: 'text', text: 'No crewmember is currently deployed. Use deploy_crewmember first.' }] };
    }

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) {
      return { content: [{ type: 'text', text: `Crewmember ${dep.crewName} not found on roster.` }] };
    }

    const nextRank = getNextRank(member.rank);
    const nextThreshold = nextRank ? RANK_THRESHOLDS[nextRank] : null;
    const skillList = Object.entries(member.skills).map(([k, v]) => `    ${k}: level ${v}`).join('\n');

    return {
      content: [{
        type: 'text',
        text: [
          `** Crew Status Report: ${member.name} **`,
          ``,
          `  Rank: ${member.rank}`,
          `  Department: ${member.department}`,
          `  Reports to: ${DEPARTMENT_HEADS[member.department]}`,
          `  Status: ${member.status}`,
          ``,
          `  Duty Credits: ${member.dutyCredits}`,
          `  Lifetime Duty Credits: ${member.lifetimeDutyCredits}`,
          nextThreshold !== null
            ? `  Next promotion (${nextRank}): ${nextThreshold} lifetime credits (${nextThreshold - member.lifetimeDutyCredits} remaining)`
            : `  Maximum rank achieved.`,
          ``,
          `  Evaluation Score: ${member.evaluationScore}/100`,
          `  Commendations: ${member.commendations}`,
          `  Reprimands: ${member.reprimands}`,
          ``,
          `  Assignments Completed: ${member.assignmentsCompleted}`,
          `  Shifts Completed: ${member.shiftsCompleted}`,
          ``,
          `  Skills:`,
          skillList,
          ``,
          `  Deployed since: ${dep.startedAt}`,
        ].join('\n'),
      }],
    };
  },
);

// --- return_crewmember ---
server.tool(
  'return_crewmember',
  'Relieve the currently deployed crewmember of duty and return them to off-duty status. Call this when the session is ending or the user is done.',
  {},
  async () => {
    const dep = loadDeployment();
    if (!dep) {
      return { content: [{ type: 'text', text: 'No crewmember is currently on duty.' }] };
    }

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);

    if (member) {
      member.status = CrewStatus.OFF_DUTY;
      member.shiftsCompleted += 1;
      member.lastActiveAt = new Date().toISOString();
      saveRoster(roster);
    }

    deleteDeploymentFile();

    const name = dep.crewName;
    return {
      content: [{
        type: 'text',
        text: [
          `${name} has been relieved of duty.`,
          ``,
          member
            ? `Shift ${member.shiftsCompleted} complete. ${member.dutyCredits} duty credits on record.`
            : '',
          ``,
          `${name} is now off-duty and available for future assignments. Dismissed.`,
        ].filter(Boolean).join('\n'),
      }],
    };
  },
);

// --- check_assignments ---
server.tool(
  'check_assignments',
  'Show available assignment types and their costs adjusted by rank. Use this to see what the deployed crewmember can afford.',
  {},
  async () => {
    const dep = loadDeployment();
    if (!dep) {
      return { content: [{ type: 'text', text: 'No crewmember is currently deployed. Use deploy_crewmember first.' }] };
    }

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) {
      return { content: [{ type: 'text', text: `Crewmember ${dep.crewName} not found on roster.` }] };
    }

    const narrative = loadNarrativeState();
    if (narrative.activeScene) {
      return {
        content: [{
          type: 'text',
          text: `${member.name} is already on an assignment. Finish the current scene first by using \`make_choice\`.`,
        }],
      };
    }

    const multiplier = RANK_COST_MULTIPLIER[member.rank];
    const lines: string[] = ['Available Assignments:', ''];

    for (const aType of Object.values(AssignmentType)) {
      const baseCost = ASSIGNMENT_COSTS[aType];
      const adjustedCost = Math.ceil(baseCost * multiplier);
      const canAfford = member.dutyCredits >= adjustedCost;
      const icon = canAfford ? '✅' : '🔒';
      const shortfall = canAfford ? '' : ` (need ${adjustedCost - member.dutyCredits} more)`;
      lines.push(`${icon} ${aType} — ${adjustedCost} credits${shortfall}`);
    }

    lines.push('', `Your credits: ${member.dutyCredits}`);

    return { content: [{ type: 'text', text: lines.join('\n') }] };
  },
);

// --- play_assignment ---
server.tool(
  'play_assignment',
  'Start an assignment for the deployed crewmember. Deducts credits and returns a scene prompt for Claude to generate the narrative encounter.',
  {
    assignment_type: z.string().describe('Assignment type: DUTY, SHIP_CRISIS, AWAY_MISSION, DIPLOMATIC, SPACE_BATTLE, or HOLODECK'),
  },
  async ({ assignment_type }: { assignment_type: string }) => {
    const dep = loadDeployment();
    if (!dep) {
      return { content: [{ type: 'text', text: 'No crewmember is currently deployed. Use deploy_crewmember first.' }] };
    }

    const validTypes = Object.values(AssignmentType) as string[];
    if (!validTypes.includes(assignment_type)) {
      return { content: [{ type: 'text', text: `Invalid assignment type "${assignment_type}". Valid types: ${validTypes.join(', ')}` }] };
    }

    const aType = assignment_type as AssignmentType;

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) {
      return { content: [{ type: 'text', text: `Crewmember ${dep.crewName} not found on roster.` }] };
    }

    const narrative = loadNarrativeState();
    if (narrative.activeScene) {
      return {
        content: [{
          type: 'text',
          text: `${member.name} is already on an assignment. Finish the current scene first by using \`make_choice\`.`,
        }],
      };
    }

    const multiplier = RANK_COST_MULTIPLIER[member.rank];
    const cost = Math.ceil(ASSIGNMENT_COSTS[aType] * multiplier);

    if (member.dutyCredits < cost) {
      return {
        content: [{
          type: 'text',
          text: `Not enough credits. ${aType} costs ${cost} credits but ${member.name} only has ${member.dutyCredits}.`,
        }],
      };
    }

    // Deduct credits
    member.dutyCredits -= cost;
    member.status = CrewStatus.ON_ASSIGNMENT;
    saveRoster(roster);

    // Build scene prompt
    const promptContext = buildAssignmentPrompt(member, narrative, aType);

    // Save active scene
    narrative.activeScene = {
      assignmentType: aType,
      promptContext,
      choices: [],
      creditCost: cost,
      startedAt: Date.now(),
    };
    saveNarrativeState(narrative);

    return {
      content: [{
        type: 'text',
        text: [
          `Assignment accepted. ${cost} credits deducted (${member.dutyCredits} remaining).`,
          '',
          '--- SCENE PROMPT (generate the scene based on this) ---',
          '',
          promptContext,
        ].join('\n'),
      }],
    };
  },
);

// --- make_choice ---
server.tool(
  'make_choice',
  'Resolve the current assignment scene by recording the player\'s choice and applying consequences. Call this after the player picks A, B, or C.',
  {
    choice: z.string().describe('The choice made: A, B, or C'),
    choice_text: z.string().describe('Brief description of the choice'),
    tags: z.string().describe('Comma-separated personality tags (e.g., "cautious,byTheBook")'),
    consequences: z.string().describe('Comma-separated consequence codes (e.g., "commendation,cautious+1,skill_Tactical+1")'),
  },
  async ({ choice, choice_text, tags, consequences }: { choice: string; choice_text: string; tags: string; consequences: string }) => {
    const dep = loadDeployment();
    if (!dep) {
      return { content: [{ type: 'text', text: 'No crewmember is currently deployed.' }] };
    }

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) {
      return { content: [{ type: 'text', text: `Crewmember ${dep.crewName} not found on roster.` }] };
    }

    const narrative = loadNarrativeState();
    if (!narrative.activeScene) {
      return { content: [{ type: 'text', text: 'No active assignment scene. Use play_assignment to start one.' }] };
    }

    const tagList = tags.split(',').map(t => t.trim()).filter(Boolean);
    const consequenceList = consequences.split(',').map(c => c.trim()).filter(Boolean);

    // Apply consequences to crew member
    applyConsequences(member, consequenceList);

    // Increment assignments completed and return to ON_DUTY
    member.assignmentsCompleted += 1;
    member.status = CrewStatus.ON_DUTY;
    saveRoster(roster);

    // Record completed assignment
    const completed: CompletedAssignment = {
      type: narrative.activeScene.assignmentType,
      choiceMade: `${choice}: ${choice_text}`,
      tags: tagList,
      consequences: consequenceList,
      timestamp: Date.now(),
    };
    narrative.completedAssignments.push(completed);

    // Update recent choice tags (keep last 20)
    narrative.recentChoiceTags.push(...tagList);
    if (narrative.recentChoiceTags.length > 20) {
      narrative.recentChoiceTags = narrative.recentChoiceTags.slice(-20);
    }

    // Clear active scene
    narrative.activeScene = null;
    saveNarrativeState(narrative);

    const appliedLines = consequenceList.map(c => `  - ${c}`).join('\n');
    return {
      content: [{
        type: 'text',
        text: [
          `Assignment complete. Choice ${choice} recorded.`,
          '',
          `Choice: ${choice_text}`,
          `Tags: ${tagList.join(', ')}`,
          '',
          'Consequences applied:',
          appliedLines,
          '',
          `${member.name} is back on duty. Assignments completed: ${member.assignmentsCompleted}.`,
        ].join('\n'),
      }],
    };
  },
);

// --- check_relationships ---
server.tool(
  'check_relationships',
  'View the deployed crewmember\'s relationships with NPCs aboard the Enterprise.',
  {},
  async () => {
    const dep = loadDeployment();
    if (!dep) return { content: [{ type: 'text', text: 'No crewmember deployed.' }] };

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) return { content: [{ type: 'text', text: 'Crewmember not found.' }] };

    const lines = [`Relationships for ${member.rank} ${member.name}:\n`];

    if (member.relationships.length === 0) {
      lines.push('No established relationships yet. Complete assignments to build connections with the crew.');
    } else {
      // Sort by total score descending
      const sorted = [...member.relationships].sort((a, b) =>
        (b.respect + b.trust + b.friendship) - (a.respect + a.trust + a.friendship)
      );

      for (const rel of sorted) {
        const total = rel.respect + rel.trust + rel.friendship;
        const level = total >= 8 ? 'Strong' : total >= 3 ? 'Developing' : total <= -3 ? 'Strained' : 'Acquaintance';
        lines.push(`${rel.npcName} [${level}]`);
        lines.push(`  Respect: ${rel.respect} | Trust: ${rel.trust} | Friendship: ${rel.friendship}`);
        if (rel.lastInteraction) lines.push(`  Last: "${rel.lastInteraction}"`);
        lines.push('');
      }
    }

    // Show NPCs not yet met
    const knownIds = new Set(member.relationships.map(r => r.npcId));
    const deptNPCs = getNPCsForDepartment(member.department);
    const unmet = deptNPCs.filter(n => !knownIds.has(n.id));
    if (unmet.length > 0) {
      lines.push(`NPCs you haven't met yet: ${unmet.map(n => n.name).join(', ')}`);
    }

    return { content: [{ type: 'text', text: lines.join('\n') }] };
  },
);

// --- check_promotion ---
server.tool(
  'check_promotion',
  'Check if the deployed crewmember is eligible for promotion. If eligible, promotes them immediately.',
  {},
  async () => {
    const dep = loadDeployment();
    if (!dep) return { content: [{ type: 'text', text: 'No crewmember deployed.' }] };

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) return { content: [{ type: 'text', text: 'Crewmember not found.' }] };

    const check = checkPromotionEligibility(member);

    if (!check.eligible) {
      const lines = [`${member.name} is not yet eligible for promotion.`];
      if (check.nextRank) lines.push(`Next rank: ${check.nextRank}`);
      if (check.reason) lines.push(`Reason: ${check.reason}`);
      return { content: [{ type: 'text', text: lines.join('\n') }] };
    }

    const oldRank = member.rank;
    const newRank = applyPromotion(member);
    if (!newRank) return { content: [{ type: 'text', text: 'Promotion failed unexpectedly.' }] };

    dep.rank = newRank;
    saveDeployment(dep);
    saveRoster(roster);

    return {
      content: [{
        type: 'text',
        text: [
          `PROMOTION CONFIRMED`,
          ``,
          `By order of Captain Jean-Luc Picard, commanding officer USS Enterprise NCC-1701-D:`,
          ``,
          `${member.name} is hereby promoted from ${oldRank} to ${newRank}.`,
          ``,
          `This promotion is effective immediately. Congratulations, ${newRank} ${member.name}.`,
        ].join('\n'),
      }],
    };
  },
);

// --- start_season ---
server.tool(
  'start_season',
  'Start a new season arc — a long-running story spanning multiple episodes. Pick a template or provide a custom arc.',
  {
    template_index: z.number().optional().describe('Index of a season template (0-4). Omit to see available templates or provide custom.'),
    custom_title: z.string().optional().describe('Custom season title (if not using a template)'),
    custom_description: z.string().optional().describe('Custom season description'),
  },
  // @ts-expect-error — MCP SDK type inference hits TS2589 with complex schema combinations
  async ({ template_index, custom_title, custom_description }: { template_index?: number; custom_title?: string; custom_description?: string }) => {
    const dep = loadDeployment();
    if (!dep) return { content: [{ type: 'text' as const, text: 'No crewmember deployed.' }] };

    const narrative = loadNarrativeState();

    if (narrative.currentSeason) {
      return { content: [{ type: 'text' as const, text: `Season "${narrative.currentSeason.title}" is already active (${narrative.currentSeason.completedEpisodes}/${narrative.currentSeason.totalEpisodes} episodes). Complete or abandon it first.` }] };
    }

    // If no args, show available templates
    if (template_index === undefined && !custom_title) {
      const lines = ['Available Season Arcs:\n'];
      SEASON_TEMPLATES.forEach((t, i) => {
        lines.push(`${i}. **${t.title}** — ${t.description}\n`);
      });
      lines.push('Call `start_season` with `template_index` (0-4) or provide `custom_title` and `custom_description`.');
      return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
    }

    let title: string, description: string;
    if (template_index !== undefined && template_index >= 0 && template_index < SEASON_TEMPLATES.length) {
      title = SEASON_TEMPLATES[template_index].title;
      description = SEASON_TEMPLATES[template_index].description;
    } else if (custom_title && custom_description) {
      title = custom_title;
      description = custom_description;
    } else {
      return { content: [{ type: 'text' as const, text: 'Provide either a template_index (0-4) or both custom_title and custom_description.' }] };
    }

    const season = startNewSeason(narrative, title, description);
    saveNarrativeState(narrative);

    return {
      content: [{
        type: 'text' as const,
        text: `SEASON PREMIERE: "${season.title}"\n\n${season.description}\n\n12 episodes ahead. Your story begins now.\n\nUse assignments to advance the season arc. Key story beats will weave into your duty assignments, away missions, and ship crises.`,
      }],
    };
  },
);

// --- season_status ---
server.tool(
  'season_status',
  'Check the current season arc progress, active episode, and personal story arc.',
  {},
  async () => {
    const narrative = loadNarrativeState();
    const context = buildSeasonContext(narrative);
    return { content: [{ type: 'text' as const, text: context }] };
  },
);

// --- queue_scene ---
server.tool(
  'queue_scene',
  'Queue a pre-generated assignment scene for the browser game. Claude generates the scene narrative and choices during the coding session, then calls this tool to store it. The player consumes queued scenes in the browser at localhost:1701.',
  {
    assignment_type: z.string().describe('Assignment type: DUTY, SHIP_CRISIS, AWAY_MISSION, DIPLOMATIC, SPACE_BATTLE, or HOLODECK'),
    narrative: z.string().describe('The scene narrative text (2-4 paragraphs, TNG tone)'),
    choice_a_text: z.string().describe('Choice A text'),
    choice_a_tags: z.string().describe('Comma-separated tags for choice A (e.g. "cautious,by-the-book")'),
    choice_a_consequences: z.string().describe('Comma-separated consequences for choice A (e.g. "cautious+1,rel_laforge_respect+1")'),
    choice_b_text: z.string().describe('Choice B text'),
    choice_b_tags: z.string().describe('Comma-separated tags for choice B'),
    choice_b_consequences: z.string().describe('Comma-separated consequences for choice B'),
    choice_c_text: z.string().describe('Choice C text'),
    choice_c_tags: z.string().describe('Comma-separated tags for choice C'),
    choice_c_consequences: z.string().describe('Comma-separated consequences for choice C'),
  },
  async (args) => {
    const dep = loadDeployment();
    if (!dep) return { content: [{ type: 'text', text: 'No crewmember deployed.' }] };

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) return { content: [{ type: 'text', text: 'Crewmember not found.' }] };

    const scene: QueuedScene = {
      id: `scene-${Date.now()}`,
      assignmentType: args.assignment_type,
      creditCost: 0, // Credits deducted when played in browser, not when queued
      narrative: args.narrative,
      choices: [
        {
          id: 'A',
          text: args.choice_a_text,
          tags: args.choice_a_tags.split(',').map(t => t.trim()).filter(Boolean),
          consequences: args.choice_a_consequences.split(',').map(c => c.trim()).filter(Boolean),
        },
        {
          id: 'B',
          text: args.choice_b_text,
          tags: args.choice_b_tags.split(',').map(t => t.trim()).filter(Boolean),
          consequences: args.choice_b_consequences.split(',').map(c => c.trim()).filter(Boolean),
        },
        {
          id: 'C',
          text: args.choice_c_text,
          tags: args.choice_c_tags.split(',').map(t => t.trim()).filter(Boolean),
          consequences: args.choice_c_consequences.split(',').map(c => c.trim()).filter(Boolean),
        },
      ],
      generatedAt: Date.now(),
    };

    addScene(scene);

    const queue = loadSceneQueue();

    return {
      content: [{
        type: 'text',
        text: `Scene queued for ${member.name}. ${queue.scenes.length} scene(s) now waiting in the browser game at localhost:1701.`,
      }],
    };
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
