/**
 * Main entry point for the web UI
 * Wires together the game engine, playback controller, renderers, and terminal
 */

import { runGame } from '../engine/game.js';
import { RunResult } from '../engine/types.js';
import { renderLevel } from '../renderer/ascii.js';
import { renderHUD } from '../renderer/hud.js';
import { EventLog } from '../renderer/log.js';
import { PlaybackController } from '../runner/playback.js';
import { TerminalRenderer } from './terminal.js';
import { loadTownState, saveTownState, recordRunResult } from './town/town-state.js';
import { AgentStatus } from '../engine/types.js';
import { computeUpgradeBonuses, UpgradeBonuses } from '../engine/upgrade-effects.js';

// Global state
let playbackController: PlaybackController | null = null;
let terminalRenderer: TerminalRenderer | null = null;
let eventLog: EventLog | null = null;
let currentGameState: any = null;
let currentSeed = Math.floor(Math.random() * 1000000);
let currentSpeed = 500; // ms per turn
let lastMapSnapshot: any[][] | null = null; // cache last known map snapshot
let activeAgentId: string | null = null; // agent from town, if any
let activeBonuses: UpgradeBonuses | undefined; // village upgrade bonuses

// Check URL for agent parameter and load upgrade bonuses
const urlParams = new URLSearchParams(window.location.search);
activeAgentId = urlParams.get('agent');
if (activeAgentId) {
  const townState = loadTownState();
  activeBonuses = computeUpgradeBonuses(townState.upgrades);
}

// Initialize UI when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  initializeUI();
});

function initializeUI(): void {
  // Get container
  const container = document.getElementById('terminal');
  if (!container) {
    console.error('Terminal container not found');
    return;
  }

  // Create renderer
  terminalRenderer = new TerminalRenderer(container);
  eventLog = new EventLog();

  // Wire up buttons
  setupButtons();

  // If deployed from town, auto-start the run
  if (activeAgentId) {
    startNewRun();
  } else {
    renderWelcome();
  }
}

function setupButtons(): void {
  const btnStart = document.getElementById('btn-start') as HTMLButtonElement | null;
  const btnPause = document.getElementById('btn-pause') as HTMLButtonElement | null;
  const btnStep = document.getElementById('btn-step') as HTMLButtonElement | null;
  const btnSpeed1 = document.getElementById('btn-speed-1') as HTMLButtonElement | null;
  const btnSpeed2 = document.getElementById('btn-speed-2') as HTMLButtonElement | null;
  const btnSpeed4 = document.getElementById('btn-speed-4') as HTMLButtonElement | null;
  const btnSpeed10 = document.getElementById('btn-speed-10') as HTMLButtonElement | null;

  btnStart?.addEventListener('click', () => startNewRun());
  btnPause?.addEventListener('click', () => pausePlayback());
  btnStep?.addEventListener('click', () => stepForward());
  if (btnSpeed1 && btnSpeed2 && btnSpeed4 && btnSpeed10) {
    btnSpeed1.addEventListener('click', () => setSpeed(500, btnSpeed1, [btnSpeed2, btnSpeed4, btnSpeed10]));
    btnSpeed2.addEventListener('click', () => setSpeed(250, btnSpeed2, [btnSpeed1, btnSpeed4, btnSpeed10]));
    btnSpeed4.addEventListener('click', () => setSpeed(125, btnSpeed4, [btnSpeed1, btnSpeed2, btnSpeed10]));
    btnSpeed10.addEventListener('click', () => setSpeed(50, btnSpeed10, [btnSpeed1, btnSpeed2, btnSpeed4]));
  }
}

function renderWelcome(): void {
  if (!terminalRenderer) return;

  const welcome = [
    '',
    '     ⚔ CAVERNS OF LARN - AUTO-SIM ⚔',
    '',
    '   A roguelike dungeon crawler, auto-simulated.',
    '',
    '   Click "Start Run" to begin a new adventure.',
    '',
  ];

  terminalRenderer.renderFrame(welcome, [], []);
}

function startNewRun(): void {
  if (!terminalRenderer || !eventLog) return;

  // Generate new seed
  currentSeed = Math.floor(Math.random() * 1000000);
  lastMapSnapshot = null;

  // Clear sidebar
  const logEl = document.getElementById('event-log');
  if (logEl) logEl.innerHTML = '';

  // Run the game simulation
  console.log(`Starting run with seed ${currentSeed}...`);
  const runResult = runGame(currentSeed, {
    storeSnapshots: true,
    upgradeBonuses: activeBonuses,
  });

  // Create playback controller
  playbackController = new PlaybackController(runResult);

  // Hook up callbacks
  playbackController.onTurn((entry, turnIndex) => {
    renderTurn(entry, turnIndex, runResult);
  });

  playbackController.onFinish(() => {
    renderFinish(runResult);
  });

  // Start playback
  playbackController.play(currentSpeed);

  // Update button state
  updateButtonState(true);
}

/**
 * Add an important event to the sidebar adventure log.
 * Events prefixed with [KILL], [LOOT], [EQUIP], [LEVEL], [FLOOR] get shown.
 */
function addSidebarEvent(text: string, turnNum: number): void {
  const logEl = document.getElementById('event-log');
  if (!logEl) return;

  let cssClass = 'event-misc';
  let displayText = text;

  if (text.startsWith('[KILL]')) {
    cssClass = 'event-kill';
    displayText = '⚔ ' + text.slice(7);
  } else if (text.startsWith('[LOOT]')) {
    cssClass = 'event-loot';
    displayText = '💰 ' + text.slice(7);
  } else if (text.startsWith('[EQUIP]')) {
    cssClass = 'event-equip';
    displayText = '🛡 ' + text.slice(8);
  } else if (text.startsWith('[LEVEL]')) {
    cssClass = 'event-level';
    displayText = '⬆ ' + text.slice(8);
  } else if (text.startsWith('[FLOOR]')) {
    cssClass = 'event-floor';
    displayText = '🏚 ' + text.slice(8);
  } else if (text.startsWith('[USE]')) {
    cssClass = 'event-use';
    displayText = '✨ ' + text.slice(6);
  } else {
    return; // Only show tagged events
  }

  const div = document.createElement('div');
  div.className = `event ${cssClass}`;
  div.innerHTML = `<span class="event-turn">T${turnNum}</span> ${displayText}`;

  // Newest at top
  logEl.insertBefore(div, logEl.firstChild);
}

function renderTurn(entry: any, turnIndex: number, runResult: any): void {
  if (!terminalRenderer || !eventLog) return;

  // Add events to log
  if (entry.events && entry.events.length > 0) {
    eventLog.addEvents(entry.events);
    // Also filter important events to the sidebar
    for (const evt of entry.events) {
      addSidebarEvent(evt, entry.turn);
    }
  }
  if (entry.action && entry.action !== 'wait') {
    eventLog.addEvents([entry.action]);
  }

  // Use the actual map snapshot from the turn log (may be absent on non-snapshot turns)
  if (entry.mapSnapshot) {
    lastMapSnapshot = entry.mapSnapshot;
  }
  const level: any = {
    cells: lastMapSnapshot || createMockCells(entry),
    levelNumber: entry.currentFloor,
    visited: true,
  };

  // Build player state from turn log's stored state
  const ps = entry.playerState || {};
  const gameState: any = {
    player: {
      x: entry.playerPos.x,
      y: entry.playerPos.y,
      currentLevel: entry.currentFloor,
      hp: entry.playerHP,
      hpMax: ps.hpMax || 60,
      spells: entry.playerMana,
      spellsMax: ps.spellsMax || 20,
      experience: ps.experience || 0,
      level: entry.playerLevel,
      gold: ps.gold || 0,
      armorClass: ps.armorClass || 10,
      weaponClass: ps.weaponClass || 20,
      weapon: ps.weapon || null,
      armor: ps.armor || null,
      shield: ps.shield || null,
      strength: ps.strength || 12,
      intelligence: ps.intelligence || 12,
      wisdom: ps.wisdom || 12,
      constitution: ps.constitution || 12,
      dexterity: ps.dexterity || 12,
      charisma: ps.charisma || 12,
      protectionTime: ps.protectionTime || 0,
      dexCount: ps.dexCount || 0,
      strCount: ps.strCount || 0,
      blindCount: ps.blindCount || 0,
      confuse: ps.confuse || 0,
      invisibility: ps.invisibility || 0,
      hasteself: ps.hasteself || 0,
      scaremonst: 0,
      holdmonst: 0,
      fireResistance: ps.fireResistance || 0,
      cancellation: 0,
      giantStr: ps.giantStr || 0,
      heroism: ps.heroism || 0,
      globe: ps.globe || 0,
      halfDam: ps.halfDam || 0,
      itching: 0,
      clumsiness: 0,
      timeStop: 0,
      seeinvisible: 0,
    },
  };

  // Render map from actual snapshot
  const mapLines = renderLevel(level, entry.playerPos.x, entry.playerPos.y, true);

  // Render HUD with real stats
  const hudLines = renderHUD(gameState);

  // Render log (last 8 lines)
  const logLines = eventLog.render(8);

  // Update turn counter
  const info = document.getElementById('run-info');
  if (info) {
    info.textContent = `Turn ${turnIndex + 1} / ${runResult.log.length} | Floor ${entry.currentFloor} | HP ${entry.playerHP}`;
  }

  // Render frame
  terminalRenderer.renderFrame(mapLines, hudLines, logLines);
}

function renderFinish(runResult: any): void {
  if (!terminalRenderer) return;

  // Update town state with run results
  if (activeAgentId) {
    const townState = loadTownState();
    const goldMultiplier = activeBonuses?.goldMultiplier ?? 1;
    const rawGold = runResult.goldCollected || 0;
    const finalGold = Math.floor(rawGold * goldMultiplier);
    recordRunResult(townState, activeAgentId, {
      seed: runResult.seed,
      floorsReached: runResult.floorsReached,
      turnsElapsed: runResult.turnsElapsed,
      monstersKilled: runResult.monstersKilled,
      goldCollected: finalGold,
      causeOfDeath: runResult.causeOfDeath,
      timestamp: Date.now(),
    });
    // Update displayed gold with multiplier
    runResult.goldCollected = finalGold;
  }

  const summary = [
    '',
    '═══════════════════════════════════════════════════════════════════',
    '                        ⚰ YOU HAVE DIED ⚰',
    '═══════════════════════════════════════════════════════════════════',
    '',
    `Cause: ${runResult.causeOfDeath}`,
    `Floors Reached: ${runResult.floorsReached}`,
    `Turns Elapsed: ${runResult.turnsElapsed}`,
    `Monsters Killed: ${runResult.monstersKilled}`,
    `Gold Collected: ${runResult.goldCollected || 0}`,
    '',
    activeAgentId
      ? 'Your agent has been returned to town.'
      : '',
    'Click "Start Run" for another go, or return to Town.',
    '',
  ];

  terminalRenderer.renderFrame(summary, [], []);

  // Update button state
  updateButtonState(false);
}

function pausePlayback(): void {
  if (playbackController) {
    if (playbackController.isPlaying()) {
      playbackController.pause();
      updateButtonState(false);
    } else {
      playbackController.play(currentSpeed);
      updateButtonState(true);
    }
  }
}

function stepForward(): void {
  if (playbackController) {
    const wasPlaying = playbackController.isPlaying();
    if (wasPlaying) {
      playbackController.pause();
    }
    playbackController.step();
    if (!wasPlaying) {
      // Don't resume if we paused it
    }
  }
}

function setSpeed(ms: number, activeBtn: HTMLButtonElement, otherBtns: HTMLButtonElement[]): void {
  currentSpeed = ms;
  if (playbackController) {
    playbackController.setSpeed(ms);
  }

  // Update button styling
  activeBtn.classList.add('active');
  otherBtns.forEach((btn) => btn.classList.remove('active'));

  // Update speed display
  const speedDisplay = document.getElementById('speed-display');
  if (speedDisplay) {
    const multiplier = Math.round(500 / ms);
    speedDisplay.textContent = `Speed: ${multiplier}x`;
  }
}

function updateButtonState(isPlaying: boolean): void {
  const btnStart = document.getElementById('btn-start') as HTMLButtonElement | null;
  const btnPause = document.getElementById('btn-pause') as HTMLButtonElement | null;

  if (btnStart) {
    btnStart.disabled = isPlaying;
    btnStart.style.opacity = isPlaying ? '0.5' : '1';
  }
  if (btnPause) {
    btnPause.textContent = isPlaying ? 'Pause' : 'Resume';
  }
}

function createMockCells(entry: any): any[][] {
  // Create a 2D array of mock cells
  const cells: any[][] = [];
  for (let x = 0; x < 67; x++) {
    cells[x] = [];
    for (let y = 0; y < 17; y++) {
      cells[x][y] = {
        object: 0, // floor
        objectArg: 0,
        monster: null,
        item: null,
        known: true,
      };
    }
  }
  return cells;
}
