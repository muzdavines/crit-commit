import type { Plugin } from 'vite';
import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { resolvePath, SAVE_DIR, CREW_FILE } from '../constants.js';
import { buildAssignmentPrompt, buildBeatPrompt, buildResolutionPrompt } from './scene-prompts.js';
import { AssignmentType } from '../types.js';
import { rollScenario } from './scenario-elements.js';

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

// ── Claude CLI Scene Generation ──────────────────────

function generateWithClaude(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('claude', ['-p', prompt, '--model', 'sonnet'], {
      timeout: 120000,
      maxBuffer: 4 * 1024 * 1024,
    }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(`Claude CLI failed: ${error.message}\nstderr: ${stderr}`));
      } else {
        resolve(stdout);
      }
    });
  });
}

function parseSceneResponse(response: string): { narrative: string; choices: Array<{ id: string; text: string; tags: string[]; consequences: string[] }> } | null {
  const narrativeMatch = response.match(/NARRATIVE:\s*\n([\s\S]*?)(?=\nCHOICE A:)/i);
  if (!narrativeMatch) return null;
  const narrative = narrativeMatch[1].trim();
  const choices: Array<{ id: string; text: string; tags: string[]; consequences: string[] }> = [];

  for (const letter of ['A', 'B', 'C']) {
    const pattern = new RegExp(`CHOICE ${letter}:\\s*(.+?)\\nTAGS:\\s*(.+?)\\nCONSEQUENCES:\\s*(.+?)(?=\\nCHOICE [A-C]:|\\s*$)`, 'is');
    const match = response.match(pattern);
    if (match) {
      choices.push({
        id: letter,
        text: match[1].trim(),
        tags: match[2].trim().split(',').map((t: string) => t.trim()).filter(Boolean),
        consequences: match[3].trim().split(',').map((c: string) => c.trim()).filter(Boolean),
      });
    }
  }
  return choices.length >= 3 ? { narrative, choices } : null;
}

export function enterpriseApiPlugin(): Plugin {
  return {
    name: 'enterprise-api',
    configureServer(server) {
      server.middlewares.use('/api/crew', handleEndpoint(CREW_FILE, '{"version":1,"crew":[],"lastSaved":""}'));
      server.middlewares.use('/api/narrative', handleEndpoint(NARRATIVE_FILE, '{"version":1,"activeScene":null,"completedAssignments":[],"recentChoiceTags":[],"stardateLog":[],"currentSeason":null,"completedSeasons":[],"personalArc":"","personalArcProgress":[],"lastSaved":0}'));
      server.middlewares.use('/api/scenes', handleEndpoint(SCENE_QUEUE_FILE, '{"scenes":[]}'));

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
            const fullPrompt = basePrompt + '\n\nIMPORTANT: Return your response in this EXACT format:\n\nNARRATIVE:\n[Your 2-4 paragraph scene text here]\n\nCHOICE A: [choice text]\nTAGS: [comma-separated personality tags]\nCONSEQUENCES: [comma-separated consequence codes like cautious+1, commendation, rel_laforge_respect+1]\n\nCHOICE B: [choice text]\nTAGS: [comma-separated tags]\nCONSEQUENCES: [comma-separated codes]\n\nCHOICE C: [choice text]\nTAGS: [comma-separated tags]\nCONSEQUENCES: [comma-separated codes]';

            const response = await generateWithClaude(fullPrompt);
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
            const { assignmentType, crewId, beatNumber, previousBeats, scenarioDice: providedDice } = JSON.parse(body);
            const crewRaw = readFile(CREW_FILE);
            const roster = crewRaw ? JSON.parse(crewRaw) : { crew: [] };
            const crew = roster.crew.find((c: any) => c.id === crewId);
            if (!crew) { res.statusCode = 404; res.end('{"error":"Crew not found"}'); return; }

            const narrativeRaw = readFile(NARRATIVE_FILE);
            const narrative = narrativeRaw ? JSON.parse(narrativeRaw) : {
              version: 1, activeScene: null, completedAssignments: [], recentChoiceTags: [],
              stardateLog: [], currentSeason: null, completedSeasons: [], personalArc: '', personalArcProgress: [], lastSaved: 0,
            };

            // Roll scenario dice on beat 1 if not provided; pass through on later beats
            const scenarioDice = providedDice ?? (beatNumber === 1
              ? rollScenario(assignmentType as AssignmentType, narrative.recentRolls ?? [])
              : null);

            const prompt = buildBeatPrompt(
              crew as any,
              narrative as any,
              assignmentType as AssignmentType,
              beatNumber,
              previousBeats || [],
              scenarioDice,
            );
            const response = await generateWithClaude(prompt);
            const scene = parseSceneResponse(response);
            if (!scene) {
              console.error('[generate-beat] Parse failed. Raw response:', response.slice(0, 500));
              res.statusCode = 500;
              res.end(JSON.stringify({ error: 'Failed to parse beat response', raw: response.slice(0, 200) }));
              return;
            }

            res.end(JSON.stringify({
              beatNumber,
              narrative: scene.narrative,
              choices: scene.choices,
              scenarioDice,  // Return to client so it can pass back for beats 2/3 + resolution
              generatedAt: Date.now(),
            }));
          } catch (e: any) {
            console.error('[generate-beat] Error:', e);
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
            const { assignmentType, crewId, allBeats, cumulativeConsequences } = JSON.parse(body);
            const crewRaw = readFile(CREW_FILE);
            const roster = crewRaw ? JSON.parse(crewRaw) : { crew: [] };
            const crew = roster.crew.find((c: any) => c.id === crewId);
            if (!crew) { res.statusCode = 404; res.end('{"error":"Crew not found"}'); return; }

            const prompt = buildResolutionPrompt(crew as any, assignmentType as AssignmentType, allBeats || [], cumulativeConsequences || []);
            const response = await generateWithClaude(prompt);

            res.end(JSON.stringify({
              narrative: response.trim(),
              generatedAt: Date.now(),
            }));
          } catch (e: any) {
            console.error('[generate-resolution] Error:', e);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message || 'Unknown error' }));
          }
        });
      });
    },
  };
}
