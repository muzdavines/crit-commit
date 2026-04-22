import type { Plugin } from 'vite';
import * as fs from 'fs';
import * as path from 'path';
import { resolvePath, SAVE_DIR, CREW_FILE } from '../constants.js';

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

export function enterpriseApiPlugin(): Plugin {
  return {
    name: 'enterprise-api',
    configureServer(server) {
      server.middlewares.use('/api/crew', handleEndpoint(CREW_FILE, '{"version":1,"crew":[],"lastSaved":""}'));
      server.middlewares.use('/api/narrative', handleEndpoint(NARRATIVE_FILE, '{"version":1,"activeScene":null,"completedAssignments":[],"recentChoiceTags":[],"stardateLog":[],"currentSeason":null,"completedSeasons":[],"personalArc":"","personalArcProgress":[],"lastSaved":0}'));
      server.middlewares.use('/api/scenes', handleEndpoint(SCENE_QUEUE_FILE, '{"scenes":[]}'));
    },
  };
}
