import * as fs from 'fs';
import * as path from 'path';
import { resolvePath, SAVE_DIR } from '../constants.js';

const saveDir = resolvePath(SAVE_DIR);
const SCENE_QUEUE_FILE = 'scene-queue.json';

export interface QueuedScene {
  id: string;
  assignmentType: string;
  creditCost: number;
  narrative: string;
  choices: Array<{
    id: string;
    text: string;
    tags: string[];
    consequences: string[];
  }>;
  generatedAt: number;
}

export interface SceneQueue {
  scenes: QueuedScene[];
}

export function loadSceneQueue(): SceneQueue {
  try {
    const data = fs.readFileSync(path.join(saveDir, SCENE_QUEUE_FILE), 'utf-8');
    return JSON.parse(data) as SceneQueue;
  } catch {
    return { scenes: [] };
  }
}

export function saveSceneQueue(queue: SceneQueue): void {
  if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });
  fs.writeFileSync(path.join(saveDir, SCENE_QUEUE_FILE), JSON.stringify(queue, null, 2), 'utf-8');
}

export function addScene(scene: QueuedScene): void {
  const queue = loadSceneQueue();
  queue.scenes.push(scene);
  saveSceneQueue(queue);
}

export function consumeScene(sceneId: string): QueuedScene | null {
  const queue = loadSceneQueue();
  const idx = queue.scenes.findIndex(s => s.id === sceneId);
  if (idx === -1) return null;
  const [scene] = queue.scenes.splice(idx, 1);
  saveSceneQueue(queue);
  return scene;
}
