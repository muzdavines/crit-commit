import type { Plugin } from 'vite';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { resolvePath, SAVE_DIR, CREW_FILE } from '../constants.js';
import {
  buildAssignmentPrompt,
  buildAssignmentSystem,
  buildBeatUserTurn,
  buildResolutionMessages,
} from './scene-prompts.js';
import { AssignmentType } from '../types.js';
import { rollScenario } from './scenario-elements.js';
import {
  buildBattleIntroMessages,
  buildBattleAftermathMessages,
  parseBattleIntro,
} from './battle-prompts.js';
import { initMatch, playCard, attack, activateHeroPower, endTurn, computeOutcome } from './battle-engine.js';
import { runEnemyTurn } from './battle-ai.js';
import { generate, ConversationTurn } from './anthropic-client.js';
import { buildOutcomeUserTurn, parseOutcomeResponse } from './outcome-prompts.js';
import {
  logRequestStart,
  logRequestEnd,
  logRequestError,
  logStats,
  logInfo,
} from './log.js';

const saveDir = resolvePath(SAVE_DIR);
const NARRATIVE_FILE = 'narrative.json';
const SCENE_QUEUE_FILE = 'scene-queue.json';

function ensureDir() {
  if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });
}

function readFile(name: string): string | null {
  try { return fs.readFileSync(path.join(saveDir, name), 'utf-8'); } catch { return null; }
}

function writeFile(name: string, data: string): void {
  ensureDir();
  fs.writeFileSync(path.join(saveDir, name), data, 'utf-8');
}

function handleEndpoint(filename: string, defaultJson: string) {
  return (req: any, res: any) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (req.method === 'GET') {
      const data = readFile(filename);
      res.end(data ?? defaultJson);
    } else if (req.method === 'POST') {
      let body = '';
      req.on('data', (chunk: string) => body += chunk);
      req.on('end', () => {
        try {
          JSON.parse(body); // validate
          writeFile(filename, body);
          res.end('{"ok":true}');
        } catch {
          res.statusCode = 400;
          res.end('{"error":"Invalid JSON"}');
        }
      });
    } else if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.end();
    } else {
      res.statusCode = 405;
      res.end('{"error":"Method not allowed"}');
    }
  };
}

// ── Scene Generation helper ───────────────────────────
// All generation goes through generate() in anthropic-client.ts, which tries the API
// (with prompt caching) first and falls back to the Claude CLI if the key is missing
// or the API fails.

async function generateText(system: string, user: string): Promise<string> {
  const { text } = await generate({ system, user });
  return text;
}

interface ParsedChoice {
  id: string;
  text: string;
  tags: string[];
  consequences: string[];
  dc?: string;
  skill?: string | null;
  leans?: string | null;
  involvesNpc?: string | null;
  successText?: string;
  successConsequences?: string[];
  partialText?: string;
  partialConsequences?: string[];
  silverLiningText?: string;
  silverLiningConsequences?: string[];
  failureText?: string;
  failureConsequences?: string[];
}

const CSV = (s: string | undefined) =>
  (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

const nullable = (s: string | undefined) => {
  const trimmed = (s ?? '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'none' || trimmed.toLowerCase() === 'null') return null;
  return trimmed;
};

function parseChoiceBlock(block: string, letter: string): ParsedChoice | null {
  const line = (label: string): string | undefined => {
    const m = block.match(new RegExp(`^${label}:\\s*(.+?)\\s*$`, 'im'));
    return m?.[1];
  };
  const multiline = (label: string): string | undefined => {
    // Capture everything until the next UPPER_UNDERSCORE_LABEL: at start of a line, or end.
    const re = new RegExp(`^${label}:\\s*([\\s\\S]*?)(?=\\n[A-Z][A-Z_]*:|\\s*$)`, 'im');
    const m = block.match(re);
    return m?.[1]?.trim();
  };

  const firstLine = block.match(/^(.+)/)?.[1]?.trim();
  if (!firstLine) return null;

  const tags = CSV(line('TAGS'));
  // Legacy fallback: CONSEQUENCES without per-band fields
  const flatConsequences = CSV(line('CONSEQUENCES'));

  const parsed: ParsedChoice = {
    id: letter,
    text: firstLine,
    tags,
    consequences: flatConsequences,
    dc: nullable(line('DC')) ?? undefined,
    skill: nullable(line('SKILL')),
    leans: nullable(line('LEANS')),
    involvesNpc: nullable(line('INVOLVES_NPC')),
    successText: multiline('SUCCESS'),
    successConsequences: CSV(line('SUCCESS_CONSEQUENCES')),
    partialText: multiline('PARTIAL'),
    partialConsequences: CSV(line('PARTIAL_CONSEQUENCES')),
    silverLiningText: multiline('SILVER_LINING'),
    silverLiningConsequences: CSV(line('SILVER_LINING_CONSEQUENCES')),
    failureText: multiline('FAILURE'),
    failureConsequences: CSV(line('FAILURE_CONSEQUENCES')),
  };

  // Backfill flat consequences from band consequences if legacy field empty
  if (parsed.consequences.length === 0) {
    parsed.consequences = [
      ...(parsed.successConsequences ?? []),
      ...(parsed.partialConsequences ?? []),
    ];
  }
  return parsed;
}

/**
 * Strip markdown decoration from the section-label lines so the parser is
 * robust against the AI prepending '#', '##', '**', '### ', etc. Operates on
 * the labels we care about only; body text is untouched. Crucially, uses
 * [ \t]* for intra-line whitespace so we don't eat the newline after the
 * colon (which would collapse NARRATIVE: and its body onto one line).
 */
function normalizeLabels(response: string): string {
  // Labels that may be wrapped in markdown. Order matters — longer patterns first.
  const labels = [
    'NARRATIVE',
    'CHOICE A', 'CHOICE B', 'CHOICE C',
    'TAGS', 'DC', 'SKILL', 'LEANS', 'INVOLVES_NPC',
    'SUCCESS_CONSEQUENCES', 'PARTIAL_CONSEQUENCES', 'SILVER_LINING_CONSEQUENCES', 'FAILURE_CONSEQUENCES',
    'SUCCESS', 'PARTIAL', 'SILVER_LINING', 'FAILURE',
    'CONSEQUENCES',
  ];
  let s = response;
  for (const label of labels) {
    // Match: start-of-line, optional markdown prefix, LABEL, optional markdown suffix, colon,
    // optional inline whitespace/markdown AFTER the colon — but never consume the line-terminating newline.
    const re = new RegExp(`^[ \\t]*(?:#{1,6}[ \\t]+|[*_]{1,3})*[ \\t]*${label}[ \\t]*(?:[*_]{1,3}[ \\t]*)?:[ \\t]*(?:[*_]{1,3}[ \\t]*)?`, 'gim');
    s = s.replace(re, `${label}: `);
  }
  return s;
}

export function parseSceneResponse(response: string): { narrative: string; choices: ParsedChoice[] } | null {
  const normalized = normalizeLabels(response);

  // NARRATIVE: anything until the first CHOICE A: label (which starts a line)
  const narrativeMatch = normalized.match(/NARRATIVE:\s*\n([\s\S]*?)(?=(?:^|\n)CHOICE A:)/i);
  if (!narrativeMatch) return null;
  const narrative = narrativeMatch[1].trim();

  // Split into per-choice blocks from CHOICE A/B/C headers. No /m flag so that
  // `$` means end-of-input, not end-of-line — the lazy capture must span
  // multiple lines between CHOICE headers.
  const choices: ParsedChoice[] = [];
  for (const letter of ['A', 'B', 'C']) {
    const blockPattern = new RegExp(
      `(?:^|\\n)CHOICE ${letter}:\\s*([\\s\\S]*?)(?=(?:^|\\n)CHOICE [A-C]:|$)`,
      'i',
    );
    const match = normalized.match(blockPattern);
    if (!match) continue;
    const parsed = parseChoiceBlock(match[1], letter);
    if (parsed) choices.push(parsed);
  }
  return choices.length >= 3 ? { narrative, choices } : null;
}

export function enterpriseApiPlugin(): Plugin {
  return {
    name: 'enterprise-api',
    configureServer(server) {
      const keySet = !!process.env.ANTHROPIC_API_KEY;
      logInfo('enterprise-api', keySet
        ? 'plugin loaded — ANTHROPIC_API_KEY set, API path enabled (CLI fallback available)'
        : 'plugin loaded — ANTHROPIC_API_KEY not set, using Claude CLI only');

      server.middlewares.use('/api/crew', handleEndpoint(CREW_FILE, '{"version":1,"crew":[],"lastSaved":""}'));
      server.middlewares.use('/api/narrative', handleEndpoint(NARRATIVE_FILE, '{"version":1,"activeScene":null,"completedAssignments":[],"recentChoiceTags":[],"stardateLog":[],"currentSeason":null,"completedSeasons":[],"personalArc":"","personalArcProgress":[],"lastSaved":0}'));
      server.middlewares.use('/api/scenes', handleEndpoint(SCENE_QUEUE_FILE, '{"scenes":[]}'));

      server.middlewares.use('/api/cards-meta', (req: any, res: any) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end('{"error":"GET only"}');
          return;
        }
        try {
          const dataPath = fileURLToPath(new URL('../data/battle-decks.json', import.meta.url));
          const raw = fs.readFileSync(dataPath, 'utf-8');
          const data = JSON.parse(raw) as { cards: Record<string, unknown> };
          const cards = Object.values(data.cards);
          res.end(JSON.stringify({ cards }));
        } catch (e: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e.message ?? 'Failed to load cards' }));
        }
      });

      // On-demand scene generation via Claude CLI
      server.middlewares.use('/api/generate-scene', (req: any, res: any) => {
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end('{"error":"POST only"}');
          return;
        }

        let body = '';
        req.on('data', (chunk: string) => body += chunk);
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          try {
            const { assignmentType, crewId } = JSON.parse(body);
            const crewRaw = readFile(CREW_FILE);
            const roster = crewRaw ? JSON.parse(crewRaw) : { crew: [] };
            const crew = roster.crew.find((c: any) => c.id === crewId);
            if (!crew) { res.statusCode = 404; res.end('{"error":"Crew not found"}'); return; }

            const narrativeRaw = readFile(NARRATIVE_FILE);
            const narrative = narrativeRaw ? JSON.parse(narrativeRaw) : {
              version: 1, activeScene: null, completedAssignments: [], recentChoiceTags: [],
              stardateLog: [], currentSeason: null, completedSeasons: [], personalArc: '', personalArcProgress: [], lastSaved: 0,
            };

            const basePrompt = buildAssignmentPrompt(crew as any, narrative as any, assignmentType as AssignmentType);
            const system = basePrompt + '\n\nIMPORTANT: Return your response in this EXACT format:\n\nNARRATIVE:\n[Your 2-4 paragraph scene text here]\n\nCHOICE A: [choice text]\nTAGS: [comma-separated personality tags]\nCONSEQUENCES: [comma-separated consequence codes like cautious+1, commendation, rel_laforge_respect+1]\n\nCHOICE B: [choice text]\nTAGS: [comma-separated tags]\nCONSEQUENCES: [comma-separated codes]\n\nCHOICE C: [choice text]\nTAGS: [comma-separated tags]\nCONSEQUENCES: [comma-separated codes]';
            const user = 'Produce the scene now, following the EXACT format.';

            const response = await generateText(system, user);
            const scene = parseSceneResponse(response);
            if (!scene) {
              console.error('[generate-scene] Parse failed. Raw response:', response.slice(0, 500));
              res.statusCode = 500;
              res.end(JSON.stringify({ error: 'Failed to parse scene response', raw: response.slice(0, 200) }));
              return;
            }

            res.end(JSON.stringify({
              id: `scene-${Date.now()}`,
              assignmentType,
              narrative: scene.narrative,
              choices: scene.choices,
              generatedAt: Date.now(),
            }));
          } catch (e: any) {
            console.error('[generate-scene] Error:', e);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
          }
        });
      });

      // Generate a single beat of a multi-beat scenario
      server.middlewares.use('/api/generate-beat', (req: any, res: any) => {
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end('{"error":"POST only"}');
          return;
        }

        let body = '';
        req.on('data', (chunk: string) => body += chunk);
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          try {
            const {
              assignmentType, crewId, beatNumber,
              scenarioDice: providedDice,
              history: providedHistory,
            } = JSON.parse(body);
            const logCtx = logRequestStart('POST', '/api/generate-beat', {
              crew: crewId, type: assignmentType, beat: beatNumber,
              turns: (providedHistory ?? []).length,
            });
            try {
              const crewRaw = readFile(CREW_FILE);
              const roster = crewRaw ? JSON.parse(crewRaw) : { crew: [] };
              const crew = roster.crew.find((c: any) => c.id === crewId);
              if (!crew) { logRequestEnd(logCtx, 404, { error: 'crew not found' }); res.statusCode = 404; res.end('{"error":"Crew not found"}'); return; }

              const narrativeRaw = readFile(NARRATIVE_FILE);
              const narrative = narrativeRaw ? JSON.parse(narrativeRaw) : {
                version: 1, activeScene: null, completedAssignments: [], recentChoiceTags: [],
                stardateLog: [], currentSeason: null, completedSeasons: [], personalArc: '', personalArcProgress: [], lastSaved: 0,
              };

              // Roll scenario dice on beat 1 if not provided; pass through on later beats
              const scenarioDice = providedDice ?? (beatNumber === 1
                ? rollScenario(assignmentType as AssignmentType, narrative.recentRolls ?? [])
                : null);
              if (beatNumber === 1 && scenarioDice) {
                logStats(logCtx, 'rolled dice', {
                  species: scenarioDice.species ?? 'none',
                  conflict: scenarioDice.conflictType,
                  setting: scenarioDice.setting,
                  tone: scenarioDice.tone,
                });
              }

              const system = buildAssignmentSystem(
                crew as any,
                narrative as any,
                assignmentType as AssignmentType,
                scenarioDice,
              );
              const user = buildBeatUserTurn(beatNumber, scenarioDice);

              const gen = await generate({
                system,
                messages: (providedHistory ?? []) as ConversationTurn[],
                user,
              });
              const scene = parseSceneResponse(gen.text);
              if (!scene) {
                // Log the full raw on failure — cut into lines so the terminal doesn't mangle it
                console.error(`[generate-beat] Parse failed. Full raw response (${gen.text.length} chars):`);
                console.error(gen.text);
                console.error('[generate-beat] (end of raw)');
                logRequestError(logCtx, new Error('Failed to parse beat response'), {
                  rawLen: gen.text.length,
                  rawPreview: gen.text.slice(0, 200),
                });
                res.statusCode = 500;
                res.end(JSON.stringify({ error: 'Failed to parse beat response', raw: gen.text.slice(0, 600) }));
                return;
              }

              logRequestEnd(logCtx, 200, {
                via: gen.via, beat: beatNumber, choices: scene.choices.length,
              });

              res.end(JSON.stringify({
                beatNumber,
                narrative: scene.narrative,
                choices: scene.choices,
                scenarioDice,
                history: gen.history,
                via: gen.via,
                elapsedMs: gen.elapsedMs,
                generatedAt: Date.now(),
              }));
            } catch (e: any) {
              logRequestError(logCtx, e);
              res.statusCode = 500;
              res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
            }
          } catch (e: any) {
            console.error('[generate-beat] Error (pre-log):', e);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
          }
        });
      });

      // Generate the outcome of a single choice (reactive — called after the player rolls)
      server.middlewares.use('/api/generate-outcome', (req: any, res: any) => {
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end('{"error":"POST only"}');
          return;
        }

        let body = '';
        req.on('data', (chunk: string) => body += chunk);
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          try {
            const {
              assignmentType, crewId,
              scenarioDice, history: providedHistory,
              choiceId, choiceText, band, margin, roll, factors,
            } = JSON.parse(body);
            const logCtx = logRequestStart('POST', '/api/generate-outcome', {
              crew: crewId, type: assignmentType, choice: choiceId, band,
              margin: margin >= 0 ? `+${margin}` : String(margin),
              roll, turns: (providedHistory ?? []).length,
            });
            try {
              const crewRaw = readFile(CREW_FILE);
              const roster = crewRaw ? JSON.parse(crewRaw) : { crew: [] };
              const crew = roster.crew.find((c: any) => c.id === crewId);
              if (!crew) { logRequestEnd(logCtx, 404, { error: 'crew not found' }); res.statusCode = 404; res.end('{"error":"Crew not found"}'); return; }

              const narrativeRaw = readFile(NARRATIVE_FILE);
              const narrative = narrativeRaw ? JSON.parse(narrativeRaw) : {
                version: 1, activeScene: null, completedAssignments: [], recentChoiceTags: [],
                stardateLog: [], currentSeason: null, completedSeasons: [], personalArc: '', personalArcProgress: [], lastSaved: 0,
              };

              const system = buildAssignmentSystem(
                crew as any,
                narrative as any,
                assignmentType as AssignmentType,
                scenarioDice ?? null,
              );
              const user = buildOutcomeUserTurn({ choiceId, choiceText, band, margin, roll, factors });

              const gen = await generate({
                system,
                messages: (providedHistory ?? []) as ConversationTurn[],
                user,
              });
              const parsed = parseOutcomeResponse(gen.text);

              logRequestEnd(logCtx, 200, {
                via: gen.via, consequences: parsed.consequences.length,
              });

              res.end(JSON.stringify({
                text: parsed.text,
                consequences: parsed.consequences,
                history: gen.history,
                via: gen.via,
                elapsedMs: gen.elapsedMs,
                generatedAt: Date.now(),
              }));
            } catch (e: any) {
              logRequestError(logCtx, e);
              res.statusCode = 500;
              res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
            }
          } catch (e: any) {
            console.error('[generate-outcome] Error (pre-log):', e);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
          }
        });
      });

      // Generate the resolution narrative for a completed scenario
      server.middlewares.use('/api/generate-resolution', (req: any, res: any) => {
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end('{"error":"POST only"}');
          return;
        }

        let body = '';
        req.on('data', (chunk: string) => body += chunk);
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          try {
            const {
              assignmentType, crewId, allBeats, cumulativeConsequences,
              scenarioDice, history: providedHistory,
            } = JSON.parse(body);
            const logCtx = logRequestStart('POST', '/api/generate-resolution', {
              crew: crewId, type: assignmentType,
              beats: (allBeats ?? []).length,
              consequences: (cumulativeConsequences ?? []).length,
              turns: (providedHistory ?? []).length,
            });
            try {
              const crewRaw = readFile(CREW_FILE);
              const roster = crewRaw ? JSON.parse(crewRaw) : { crew: [] };
              const crew = roster.crew.find((c: any) => c.id === crewId);
              if (!crew) { logRequestEnd(logCtx, 404, { error: 'crew not found' }); res.statusCode = 404; res.end('{"error":"Crew not found"}'); return; }

              // If we have a running conversation history, use the cached assignment system
              // and send a "write the resolution" user turn. Otherwise fall back to the
              // single-shot resolution prompt for legacy callers that don't track history.
              let system: string;
              let user: string;
              let messages: ConversationTurn[] = [];
              if (providedHistory && providedHistory.length > 0) {
                const narrativeRaw = readFile(NARRATIVE_FILE);
                const narrative = narrativeRaw ? JSON.parse(narrativeRaw) : {
                  version: 1, activeScene: null, completedAssignments: [], recentChoiceTags: [],
                  stardateLog: [], currentSeason: null, completedSeasons: [], personalArc: '', personalArcProgress: [], lastSaved: 0,
                };
                system = buildAssignmentSystem(
                  crew as any,
                  narrative as any,
                  assignmentType as AssignmentType,
                  scenarioDice ?? null,
                );
                const consSummary = (cumulativeConsequences && cumulativeConsequences.length > 0)
                  ? cumulativeConsequences.join(', ')
                  : 'minimal';
                user = `The scenario is complete. Write the closing resolution scene now — 150-200 words of prose that shows the quiet moment after everything settles. Reference the cumulative consequences (${consSummary}): weave them in organically (commendation → senior officer acknowledges it; reprimand → awkward debrief; reputation shifts → a moment reinforcing the trait; relationship shifts → a brief interaction). Begin directly with the prose. Do not acknowledge this prompt. Do not emit CONSEQUENCES or any other structured output — this is pure narrative.`;
                messages = providedHistory as ConversationTurn[];
              } else {
                const built = buildResolutionMessages(
                  crew as any,
                  assignmentType as AssignmentType,
                  allBeats || [],
                  cumulativeConsequences || [],
                );
                system = built.system;
                user = built.user;
              }

              const gen = await generate({ system, messages, user });

              logRequestEnd(logCtx, 200, { via: gen.via });

              res.end(JSON.stringify({
                narrative: gen.text.trim(),
                history: gen.history,
                via: gen.via,
                elapsedMs: gen.elapsedMs,
                generatedAt: Date.now(),
              }));
            } catch (e: any) {
              logRequestError(logCtx, e);
              res.statusCode = 500;
              res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
            }
          } catch (e: any) {
            console.error('[generate-resolution] Error (pre-log):', e);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
          }
        });
      });

      // ── Space Battle (Feature 5: Hearthstone-style CCG) ─────
      // Start a battle: generate enemy description (Claude), pick an archetype,
      // initialize MatchState, return to client. The client then drives play
      // with /api/battle/action, receiving updated state each turn.
      server.middlewares.use('/api/battle/start', (req: any, res: any) => {
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end('{"error":"POST only"}');
          return;
        }

        let body = '';
        req.on('data', (chunk: string) => body += chunk);
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          try {
            const { crewId, archetypeId: reqArchetype } = JSON.parse(body);
            const logCtx = logRequestStart('POST', '/api/battle/start', { crew: crewId });
            try {
              const crewRaw = readFile(CREW_FILE);
              const roster = crewRaw ? JSON.parse(crewRaw) : { crew: [] };
              const crew = roster.crew.find((c: any) => c.id === crewId);
              if (!crew) { logRequestEnd(logCtx, 404, { error: 'crew not found' }); res.statusCode = 404; res.end('{"error":"Crew not found"}'); return; }

              // Pick an archetype (for now: the one requested or the only one we have)
              const archetypeId = reqArchetype ?? 'romulan_warbird';

              // Roll scenario dice to flavor setting
              const narrativeRaw = readFile(NARRATIVE_FILE);
              const narrative = narrativeRaw ? JSON.parse(narrativeRaw) : { recentRolls: [] };
              const dice = rollScenario(AssignmentType.SPACE_BATTLE, narrative.recentRolls ?? []);

              const state = initMatch({
                crew,
                archetypeId,
                setting: dice.setting,
              });

              logRequestEnd(logCtx, 200, {
                enemy: state.enemy.heroName,
                handSize: state.player.hand.length,
                deckSize: state.player.deck.length,
              });

              res.end(JSON.stringify({
                state,
                scenarioDice: dice,
                generatedAt: Date.now(),
              }));
            } catch (e: any) {
              logRequestError(logCtx, e);
              res.statusCode = 500;
              res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
            }
          } catch (e: any) {
            console.error('[battle/start] Error (pre-log):', e);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
          }
        });
      });

      // Apply a single player action: play_card / attack / hero_power / end_turn.
      // When actionType is end_turn, the server also runs the enemy turn before responding.
      // Request: { crewId, state, action: { type, ...params } }
      // Response: { state, result }
      server.middlewares.use('/api/battle/action', (req: any, res: any) => {
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end('{"error":"POST only"}');
          return;
        }

        let body = '';
        req.on('data', (chunk: string) => body += chunk);
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          try {
            const { crewId, state, action } = JSON.parse(body);
            const logCtx = logRequestStart('POST', '/api/battle/action', {
              crew: crewId, type: action?.type, turn: state?.turnNumber,
            });
            try {
              const crewRaw = readFile(CREW_FILE);
              const roster = crewRaw ? JSON.parse(crewRaw) : { crew: [] };
              const crew = roster.crew.find((c: any) => c.id === crewId);
              if (!crew) { logRequestEnd(logCtx, 404, { error: 'crew not found' }); res.statusCode = 404; res.end('{"error":"Crew not found"}'); return; }

              if (!state) {
                logRequestError(logCtx, new Error('Missing state'));
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Missing state in request body' }));
                return;
              }
              if (state.status !== 'in_progress') {
                logRequestError(logCtx, new Error('Match already ended'));
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Match already ended', state }));
                return;
              }

              let result: any = { ok: true };
              switch (action.type) {
                case 'play_card': {
                  result = playCard({ state, side: 'player', cardIndex: action.cardIndex, target: action.target, crew });
                  break;
                }
                case 'attack': {
                  result = attack({ state, attackerSide: 'player', attackerId: action.attackerId, targetId: action.targetId });
                  break;
                }
                case 'hero_power': {
                  result = activateHeroPower({ state, side: 'player', target: action.target, crew });
                  break;
                }
                case 'end_turn': {
                  endTurn(state);
                  // Now run the enemy turn
                  runEnemyTurn(state);
                  result = { ok: true };
                  break;
                }
                default:
                  result = { ok: false, error: 'unknown_action' };
              }

              logRequestEnd(logCtx, result.ok ? 200 : 400, {
                ok: result.ok, error: result.error, status: state.status,
                turn: state.turnNumber,
              });

              res.end(JSON.stringify({
                state,
                result,
                generatedAt: Date.now(),
              }));
            } catch (e: any) {
              logRequestError(logCtx, e);
              res.statusCode = 500;
              res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
            }
          } catch (e: any) {
            console.error('[battle/action] Error (pre-log):', e);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
          }
        });
      });

      server.middlewares.use('/api/battle/aftermath', (req: any, res: any) => {
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end('{"error":"POST only"}');
          return;
        }

        let body = '';
        req.on('data', (chunk: string) => body += chunk);
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          try {
            const { crewId, state, outcome } = JSON.parse(body);
            const logCtx = logRequestStart('POST', '/api/battle/aftermath', {
              crew: crewId, status: outcome?.status, hull: state?.hull, enemy: state?.enemy?.hull,
            });
            try {
              const crewRaw = readFile(CREW_FILE);
              const roster = crewRaw ? JSON.parse(crewRaw) : { crew: [] };
              const crew = roster.crew.find((c: any) => c.id === crewId);
              if (!crew) { logRequestEnd(logCtx, 404, { error: 'crew not found' }); res.statusCode = 404; res.end('{"error":"Crew not found"}'); return; }

              const { system, user } = buildBattleAftermathMessages(crew, state, outcome);
              const response = await generateText(system, user);
              logRequestEnd(logCtx, 200, { status: outcome?.status });

              res.end(JSON.stringify({
                narrative: response.trim(),
                generatedAt: Date.now(),
              }));
            } catch (e: any) {
              logRequestError(logCtx, e);
              res.statusCode = 500;
              res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
            }
          } catch (e: any) {
            console.error('[battle/aftermath] Error (pre-log):', e);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
          }
        });
      });
    },
  };
}
