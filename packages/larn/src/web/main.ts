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
import { loadTownState, saveTownState, recordRunResult, fetchTownState } from './town/town-state.js';
import { AgentStatus } from '../engine/types.js';
import { computeUpgradeBonuses, UpgradeBonuses } from '../engine/upgrade-effects.js';
import { getItemName } from '../engine/items-engine.js';
import { ObjectType } from '../engine/types.js';

// Global state
let playbackController: PlaybackController | null = null;
let terminalRenderer: TerminalRenderer | null = null;
let eventLog: EventLog | null = null;
let currentGameState: any = null;
let currentSeed = Math.floor(Math.random() * 1000000);
let currentSpeed = 500; // ms per turn
let lastMapSnapshot: any[][] | null = null; // cache last known map snapshot
let lastPlayerState: any = {}; // cache last known full player state
let activeAgentId: string | null = null; // agent from town, if any
let activeBonuses: UpgradeBonuses | undefined; // village upgrade bonuses

// Check URL for agent parameter
const urlParams = new URLSearchParams(window.location.search);
activeAgentId = urlParams.get('agent');

// Initialize UI when DOM is ready — async to fetch town state from server
document.addEventListener('DOMContentLoaded', async () => {
  // Fetch town state from server before anything else
  if (activeAgentId) {
    await fetchTownState();
    const townState = loadTownState();
    activeBonuses = computeUpgradeBonuses(townState.upgrades);
  }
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
  setupSidebarTabs();

  // If deployed from town, auto-start the run
  if (activeAgentId) {
    startNewRun();
  } else {
    renderWelcome();
  }
}

function setupSidebarTabs(): void {
  const tabs = document.querySelectorAll('.sidebar-tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = (tab as HTMLElement).dataset.tab;
      // Toggle active tab
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      // Toggle panels
      document.querySelectorAll('.sidebar-panel').forEach(p => {
        (p as HTMLElement).style.display = 'none';
      });
      if (target === 'log') {
        const el = document.getElementById('event-log');
        if (el) el.style.display = '';
      } else if (target === 'inventory') {
        const el = document.getElementById('inventory-panel');
        if (el) el.style.display = '';
      }
    });
  });
}

function categorizeItem(type: ObjectType): string {
  const weapons = [ObjectType.ODAGGER, ObjectType.OSPEAR, ObjectType.OBATTLEAXE,
    ObjectType.OLONGSWORD, ObjectType.O2SWORD, ObjectType.OSWORD,
    ObjectType.OSWORDofSLASHING, ObjectType.OHAMMER, ObjectType.OLANCE,
    ObjectType.OVORPAL, ObjectType.OSLAYER];
  const armors = [ObjectType.OLEATHER, ObjectType.OSTUDLEATHER, ObjectType.ORING,
    ObjectType.OCHAIN, ObjectType.OSPLINT, ObjectType.OPLATE,
    ObjectType.OPLATEARMOR, ObjectType.OSSPLATE, ObjectType.OSHIELD, ObjectType.OELVENCHAIN];
  const rings = [ObjectType.OPROTRING, ObjectType.OSTRRING, ObjectType.ODEXRING,
    ObjectType.OCLEVERRING, ObjectType.OENERGYRING, ObjectType.ODAMRING,
    ObjectType.OREGENRING, ObjectType.ORINGOFEXTRA];

  if (weapons.includes(type)) return 'weapon';
  if (armors.includes(type)) return 'armor';
  if (rings.includes(type)) return 'ring';
  if (type === ObjectType.OPOTION) return 'potion';
  if (type === ObjectType.OSCROLL) return 'scroll';
  return 'misc';
}

function updateInventoryPanel(playerState: any): void {
  const panel = document.getElementById('inventory-panel');
  if (!panel) return;

  let html = '';

  // Equipment section
  html += '<div class="inv-section">';
  html += '<div class="inv-header">⚔ Equipment</div>';

  const weapon = playerState.weapon;
  const armor = playerState.armor;
  const shield = playerState.shield;

  html += `<div class="inv-item inv-weapon">Weapon: ${weapon
    ? getItemName(weapon.type, weapon.enchantment) + (weapon.enchantment ? ` +${weapon.enchantment}` : '')
    : '<span class="inv-empty">(none)</span>'}</div>`;
  html += `<div class="inv-item inv-armor">Armor: ${armor
    ? getItemName(armor.type, armor.enchantment) + (armor.enchantment ? ` +${armor.enchantment}` : '')
    : '<span class="inv-empty">(none)</span>'}</div>`;
  html += `<div class="inv-item inv-armor">Shield: ${shield
    ? getItemName(shield.type, shield.enchantment)
    : '<span class="inv-empty">(none)</span>'}</div>`;
  html += '</div>';

  // Gold
  html += `<div class="inv-section"><div class="inv-item inv-gold">💰 ${(playerState.gold || 0).toLocaleString()} gold</div></div>`;

  // Inventory section
  html += '<div class="inv-section">';
  html += '<div class="inv-header">🎒 Inventory</div>';

  const inventory = playerState.inventory || [];
  let hasItems = false;
  for (let i = 0; i < inventory.length; i++) {
    const item = inventory[i];
    if (!item) continue;
    hasItems = true;

    const cat = categorizeItem(item.type);
    const name = getItemName(item.type, item.enchantment);
    const showBonus = item.enchantment && item.type !== ObjectType.OPOTION && item.type !== ObjectType.OSCROLL;
    const letter = String.fromCharCode(97 + i);

    html += `<div class="inv-item inv-${cat}">`;
    html += `<span class="inv-slot">${letter})</span> ${name}${showBonus ? ` +${item.enchantment}` : ''}`;
    html += '</div>';
  }

  if (!hasItems) {
    html += '<div class="inv-item inv-empty">(empty)</div>';
  }

  const usedSlots = inventory.filter((i: any) => i !== null).length;
  html += `<div class="inv-item" style="color:#444;margin-top:4px">${usedSlots}/26 slots used</div>`;
  html += '</div>';

  panel.innerHTML = html;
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

  // Load agent base stats and equipment if deploying from town
  let agentBaseStats: import('../engine/types.js').AgentBaseStats | undefined;
  let agentEquipment: import('../engine/game.js').RunGameOptions['agentEquipment'];
  if (activeAgentId) {
    const townState = loadTownState();
    const agent = townState.agents.find(a => a.id === activeAgentId);
    if (agent?.baseStats) {
      agentBaseStats = {
        ...agent.baseStats,
        level: agent.level,
        experience: agent.experience,
      };
    }
    if (agent?.equipment) {
      agentEquipment = agent.equipment;
    }
  }

  // Run the game simulation
  console.log(`Starting run with seed ${currentSeed}...`);
  const runResult = runGame(currentSeed, {
    storeSnapshots: true,
    upgradeBonuses: activeBonuses,
    agentBaseStats,
    agentEquipment,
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
  } else if (text.startsWith('[CAST]')) {
    cssClass = 'event-cast';
    displayText = '🔮 ' + text.slice(7);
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

  // Build player state from turn log's stored state (cached between snapshots)
  if (entry.playerState) {
    lastPlayerState = entry.playerState;
  }
  const ps = lastPlayerState;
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
      inventory: ps.inventory || [],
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

  // Check for spell visual effects — animate projectile before showing result
  const effect = (entry as any).spellEffect;
  if (effect && effect.projectilePath && effect.projectilePath.length > 0) {
    animateSpellProjectile(mapLines, hudLines, logLines, effect, gameState.player);
  } else if (effect && !effect.projectilePath) {
    // Buff/heal flash — briefly highlight the caster position
    animateSpellFlash(mapLines, hudLines, logLines, effect);
  } else {
    // Normal render — no spell effect
    terminalRenderer.renderFrame(mapLines, hudLines, logLines);
  }

  // Update inventory panel with current player state
  updateInventoryPanel(gameState.player);
}

/**
 * Animate a spell projectile traveling from caster to target.
 * Renders multiple frames with the projectile character overlaid on the map.
 */
function animateSpellProjectile(
  baseMapLines: string[],
  hudLines: string[],
  logLines: string[],
  effect: any,
  _player: any
): void {
  if (!terminalRenderer) return;

  const path: Array<{x: number; y: number}> = effect.projectilePath;
  const char: string = effect.char || '*';
  const FRAME_DELAY = 40; // ms per frame — fast but visible

  // Show each projectile position as a frame
  let frameIndex = 0;

  function renderProjectileFrame() {
    if (!terminalRenderer) return;

    if (frameIndex < path.length) {
      const pos = path[frameIndex];
      // Clone map lines and overlay the projectile character
      const animatedLines = baseMapLines.map((line, y) => {
        if (y === pos.y && pos.x >= 0 && pos.x < line.length) {
          return line.substring(0, pos.x) + char + line.substring(pos.x + 1);
        }
        return line;
      });
      terminalRenderer!.renderFrame(animatedLines, hudLines, logLines);
      frameIndex++;
      setTimeout(renderProjectileFrame, FRAME_DELAY);
    } else {
      // Final frame — show impact (brief flash of the char at target)
      const target = path[path.length - 1];
      if (target) {
        const impactLines = baseMapLines.map((line, y) => {
          if (y === target.y && target.x >= 0 && target.x < line.length) {
            return line.substring(0, target.x) + '#' + line.substring(target.x + 1);
          }
          return line;
        });
        terminalRenderer!.renderFrame(impactLines, hudLines, logLines);
        // After a brief pause, render the clean result
        setTimeout(() => {
          terminalRenderer!.renderFrame(baseMapLines, hudLines, logLines);
        }, 80);
      } else {
        terminalRenderer!.renderFrame(baseMapLines, hudLines, logLines);
      }
    }
  }

  renderProjectileFrame();
}

/**
 * Animate a brief flash on the caster for buff/heal spells.
 */
function animateSpellFlash(
  baseMapLines: string[],
  hudLines: string[],
  logLines: string[],
  effect: any
): void {
  if (!terminalRenderer) return;

  const pos = effect.casterPos;
  const char = effect.char || '+';

  // Flash frame: overlay character at caster position
  const flashLines = baseMapLines.map((line, y) => {
    if (y === pos.y && pos.x >= 0 && pos.x < line.length) {
      return line.substring(0, pos.x) + char + line.substring(pos.x + 1);
    }
    return line;
  });

  terminalRenderer.renderFrame(flashLines, hudLines, logLines);

  // After a brief pause, show the normal map
  setTimeout(() => {
    if (terminalRenderer) {
      terminalRenderer.renderFrame(baseMapLines, hudLines, logLines);
    }
  }, 120);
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
