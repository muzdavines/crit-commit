import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { resolvePath, SAVE_DIR, CREW_FILE } from '../constants.js';

const PORT = 1701; // NCC-1701-D

const saveDir = resolvePath(SAVE_DIR);
const htmlPath = path.join(path.dirname(new URL(import.meta.url).pathname), 'lcars.html');

const NARRATIVE_FILE = 'narrative.json';

const server = http.createServer((req, res) => {
  if (req.url === '/api/crew') {
    const crewPath = path.join(saveDir, CREW_FILE);
    try {
      const data = fs.readFileSync(crewPath, 'utf-8');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(data);
    } catch {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ version: 1, crew: [], lastSaved: '' }));
    }
  } else if (req.url === '/api/narrative') {
    const narrativePath = path.join(saveDir, NARRATIVE_FILE);
    try {
      const data = fs.readFileSync(narrativePath, 'utf-8');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(data);
    } catch {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        version: 1,
        activeScene: null,
        completedAssignments: [],
        recentChoiceTags: [],
        stardateLog: [],
        currentSeason: null,
        completedSeasons: [],
        personalArc: '',
        personalArcProgress: [],
        lastSaved: 0,
      }));
    }
  } else {
    try {
      const html = fs.readFileSync(htmlPath, 'utf-8');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
    } catch {
      res.writeHead(500);
      res.end('Error loading LCARS interface');
    }
  }
});

server.listen(PORT, () => {
  console.log('');
  console.log('\u{1F596} USS Enterprise LCARS Interface');
  console.log(`   http://localhost:${PORT}`);
  console.log('');
});
