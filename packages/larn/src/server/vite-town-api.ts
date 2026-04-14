/**
 * Vite plugin that adds API routes for town state persistence.
 * Bridges the browser UI to the filesystem via simple REST endpoints:
 *   GET  /api/town   → read town.json (or null if not found)
 *   POST /api/town   → write town.json
 *   DELETE /api/town → delete town.json (reset)
 */

import type { Plugin } from 'vite';
import { readTownFile, writeTownFile, deleteTownFile } from './town-file-store.js';

export function townApiPlugin(): Plugin {
  return {
    name: 'town-api',
    configureServer(server) {
      server.middlewares.use('/api/town', (req, res) => {
        // CORS for local dev
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method === 'GET') {
          const json = readTownFile();
          res.setHeader('Content-Type', 'application/json');
          res.statusCode = 200;
          res.end(json ?? 'null');
          return;
        }

        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: Buffer) => { body += chunk.toString(); });
          req.on('end', () => {
            try {
              // Validate it's valid JSON before saving
              JSON.parse(body);
              writeTownFile(body);
              res.statusCode = 200;
              res.end('{"ok":true}');
            } catch {
              res.statusCode = 400;
              res.end('{"error":"Invalid JSON"}');
            }
          });
          return;
        }

        if (req.method === 'DELETE') {
          deleteTownFile();
          res.statusCode = 200;
          res.end('{"ok":true}');
          return;
        }

        res.statusCode = 405;
        res.end('{"error":"Method not allowed"}');
      });
    },
  };
}
