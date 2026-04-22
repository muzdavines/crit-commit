// Enterprise RPG — Crewmember Game

// ── Types (browser-side duplicates) ─────────────────

interface CrewMember {
  id: string;
  name: string;
  department: string;
  rank: string;
  status: string;
  dutyCredits: number;
  lifetimeDutyCredits: number;
  skills: Record<string, number>;
  background: string;
  reputation: Record<string, number>;
  evaluationScore: number;
  commendations: number;
  reprimands: number;
  relationships: Relationship[];
  assignmentsCompleted: number;
  shiftsCompleted: number;
}

interface Relationship {
  npcId: string;
  npcName: string;
  respect: number;
  trust: number;
  friendship: number;
  lastInteraction?: string;
}

interface CrewRoster {
  version: number;
  crew: CrewMember[];
  lastSaved: string;
}

interface NarrativeState {
  version: number;
  activeScene: unknown;
  completedAssignments: CompletedAssignment[];
  recentChoiceTags: string[];
  stardateLog: string[];
  currentSeason: SeasonArc | null;
  completedSeasons: SeasonArc[];
  personalArc: string;
  personalArcProgress: string[];
  lastSaved: number;
}

interface CompletedAssignment {
  type: string;
  choiceMade: string;
  tags: string[];
  consequences: string[];
  timestamp: number;
}

interface SeasonArc {
  title: string;
  description: string;
  totalEpisodes: number;
  completedEpisodes: number;
  currentEpisode: { title: string; description: string } | null;
  keyFacts: string[];
}

interface QueuedScene {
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

interface SceneQueue {
  scenes: QueuedScene[];
}

type Screen =
  | { id: 'dashboard' }
  | { id: 'assignments' }
  | { id: 'generating' }
  | { id: 'playing'; revealed: boolean }
  | { id: 'relationships' }
  | { id: 'mission-log' }
  | { id: 'service-record' };

// ── Constants ───────────────────────────────────────

const ASSIGNMENT_COSTS: Record<string, number> = {
  DUTY: 10,
  SHIP_CRISIS: 30,
  AWAY_MISSION: 60,
  DIPLOMATIC: 25,
  SPACE_BATTLE: 80,
  HOLODECK: 15,
};

const API = '';

// ── State ───────────────────────────────────────────

let crewData: CrewRoster = { version: 1, crew: [], lastSaved: '' };
let narrativeData: NarrativeState | null = null;
let sceneQueue: SceneQueue = { scenes: [] };
let crew: CrewMember | null = null;
let crewId = '';
let screen: Screen = { id: 'dashboard' };
let typewriterAbort: (() => void) | null = null;
let activeScene: any = null; // Currently playing scene (from API generation)
let pendingScene: Promise<any> | null = null; // Background generation in progress
let pendingSceneReady: any = null; // Resolved scene waiting to be played
let pendingSceneType: string = ''; // Type of scene being generated
let pendingSceneError: string = ''; // Error message if generation failed

// ── Helpers ─────────────────────────────────────────

function toStardate(): string {
  const now = new Date();
  const y = now.getFullYear() - 1900;
  const doy = Math.floor((+now - +new Date(now.getFullYear(), 0, 0)) / 86400000);
  return (y * 1000 + doy).toFixed(1);
}

function esc(s: string): string {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

// ── Data fetching ───────────────────────────────────

async function fetchData(): Promise<void> {
  try {
    const [cr, nr, sq] = await Promise.all([
      fetch(API + '/api/crew').then(r => r.json()),
      fetch(API + '/api/narrative').then(r => r.json()),
      fetch(API + '/api/scenes').then(r => r.json()),
    ]);
    crewData = cr;
    narrativeData = nr;
    sceneQueue = sq;
  } catch { /* ignore */ }

  crew = crewData.crew?.find(c => c.id === crewId) ?? null;
  if (!crew) {
    document.getElementById('main-content')!.innerHTML =
      '<div class="panel"><div class="panel-head">Error</div><div class="panel-body"><div class="empty">CREW MEMBER NOT FOUND — PRESS [B] TO GO BACK</div></div></div>';
    return;
  }
  renderAll();

  // Auto-start generating a duty assignment in the background
  if (crew.dutyCredits >= ASSIGNMENT_COSTS.DUTY && !pendingScene && !pendingSceneReady) {
    startBackgroundGeneration('DUTY');
  }
}

async function saveCrewData(): Promise<void> {
  crewData.lastSaved = new Date().toISOString();
  await fetch(API + '/api/crew', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(crewData),
  });
}

async function saveNarrativeData(): Promise<void> {
  if (!narrativeData) return;
  narrativeData.lastSaved = Date.now();
  await fetch(API + '/api/narrative', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(narrativeData),
  });
}

async function saveSceneQueue(): Promise<void> {
  await fetch(API + '/api/scenes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sceneQueue),
  });
}

// ── Rendering ───────────────────────────────────────

function renderAll(): void {
  if (!crew) return;
  document.getElementById('stardate')!.textContent = 'STARDATE ' + toStardate();
  document.getElementById('crew-header')!.textContent =
    `USS ENTERPRISE — ${crew.rank} ${crew.name} — ${crew.department}`;
  renderSidebar();
  renderScreen();
  renderFooter();
}

function renderSidebar(): void {
  if (!crew) return;
  const el = document.getElementById('sidebar-body')!;

  const skills = Object.entries(crew.skills || {}).map(([k, v]) => `
    <div class="skill-bar-wrap">
      <span class="skill-name mono">${esc(k)}</span>
      <div class="skill-bar"><div class="skill-fill" style="width:${Math.min(v * 20, 100)}%"></div></div>
      <span class="mono" style="width:24px;font-size:12px;color:#aaa">${v}</span>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="detail-label">Rank</div>
    <div class="detail-value">${esc(crew.rank)}</div>
    <div class="detail-label">Department</div>
    <div class="detail-value">${esc(crew.department)}</div>
    <div class="detail-label">Status</div>
    <div class="detail-value"><span class="status-dot status-${crew.status}"></span> ${esc(crew.status.replace(/_/g, ' '))}</div>
    <div class="detail-label">Duty Credits</div>
    <div class="detail-value mono">${crew.dutyCredits} DC</div>
    <div class="detail-label">Evaluation</div>
    <div class="detail-value mono">${crew.evaluationScore}/100</div>
    <div style="margin-top:8px">${skills}</div>
  `;
}

function renderScreen(): void {
  const el = document.getElementById('main-content')!;
  switch (screen.id) {
    case 'dashboard': renderDashboard(el); break;
    case 'assignments': renderAssignments(el); break;
    case 'generating': renderGenerating(el); break;
    case 'playing': renderPlaying(el); break;
    case 'relationships': renderRelationships(el); break;
    case 'mission-log': renderMissionLog(el); break;
    case 'service-record': renderServiceRecord(el); break;
  }
}

function renderFooter(): void {
  const el = document.getElementById('footer')!;
  if (screen.id === 'playing') {
    const s = screen as { id: 'playing'; revealed: boolean };
    if (!s.revealed) {
      el.innerHTML = '<span class="key-hint">[ANY KEY] Skip typewriter</span>';
    } else {
      el.innerHTML = '<span class="key-hint">[A] Choice A</span><span class="key-hint">[B] Choice B</span><span class="key-hint">[C] Choice C</span>';
    }
    return;
  }
  el.innerHTML = `
    <span class="key-hint">[1] Dashboard</span>
    <span class="key-hint">[2] Assignments</span>
    <span class="key-hint">[3] Relationships</span>
    <span class="key-hint">[4] Mission Log</span>
    <span class="key-hint">[5] Service Record</span>
    <span class="key-hint">[B] Back</span>
  `;
}

// ── Dashboard ───────────────────────────────────────

function renderDashboard(el: HTMLElement): void {
  if (!crew) return;

  const rep = crew.reputation || {};
  const repBars = Object.entries(rep).map(([k, v]) => `
    <div class="rep-bar-wrap">
      <span class="rep-label">${esc(k)}</span>
      <div class="rep-bar"><div class="rep-fill" style="width:${Math.min(Math.abs(v) * 10, 100)}%"></div></div>
      <span class="rep-val mono">${v}</span>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="panel orange">
      <div class="panel-head">Officer Dashboard</div>
      <div class="panel-body">
        <div class="detail-grid">
          <div>
            <div class="detail-label">Full Name</div>
            <div class="detail-value">${esc(crew.rank)} ${esc(crew.name)}</div>
            <div class="detail-label">Duty Credits</div>
            <div class="detail-value mono">${crew.dutyCredits} <span style="color:#666">(${crew.lifetimeDutyCredits} lifetime)</span></div>
            <div class="detail-label">Assignments Completed</div>
            <div class="detail-value mono">${crew.assignmentsCompleted}</div>
          </div>
          <div>
            <div class="detail-label">Evaluation Score</div>
            <div class="detail-value mono">${crew.evaluationScore}/100</div>
            <div class="detail-label">Shifts Completed</div>
            <div class="detail-value mono">${crew.shiftsCompleted}</div>
            <div class="detail-label">Commendations / Reprimands</div>
            <div class="detail-value mono" style="color:${crew.commendations >= crew.reprimands ? '#4c4' : '#c44'}">${crew.commendations} / ${crew.reprimands}</div>
          </div>
        </div>
        ${crew.background ? `<div style="margin-top:8px"><div class="detail-label">Background</div><div class="detail-value" style="font-size:13px;color:#aaa">${esc(crew.background)}</div></div>` : ''}
        <div style="margin-top:10px"><div class="detail-label" style="margin-bottom:6px">Reputation</div>${repBars}</div>
      </div>
    </div>

    <div class="panel" style="border-color:var(--ltblue)">
      <div class="panel-head" style="background:var(--ltblue)">How To Play</div>
      <div class="panel-body" style="font-size:13px;color:var(--ltblue);line-height:1.6">
        <p>You are <strong style="color:var(--gold)">${esc(crew.rank)} ${esc(crew.name)}</strong>, a junior officer aboard the USS Enterprise NCC-1701-D.</p>
        <p style="margin-top:6px"><strong style="color:var(--amber)">Duty Credits</strong> are earned by coding in Claude Code sessions. They're your currency for gameplay.</p>
        <p style="margin-top:6px">Press <span class="key-hint">[2]</span> to open <strong>Assignments</strong> — spend your credits on missions. Each assignment generates a unique narrative scene powered by AI. Read the scene, then choose your response.</p>
        <p style="margin-top:6px">Your choices shape your officer's <strong style="color:var(--purple)">reputation</strong>, build <strong style="color:var(--purple)">relationships</strong> with the crew, and determine your path to <strong style="color:var(--gold)">promotion</strong>.</p>
        <p style="margin-top:10px;color:#666;font-size:12px">[1] Dashboard &nbsp; [2] Assignments &nbsp; [3] Relationships &nbsp; [4] Mission Log &nbsp; [5] Service Record &nbsp; [B] Back</p>
      </div>
    </div>
  `;
}

// ── Assignments ─────────────────────────────────────

const ASSIGNMENT_KEYS: Record<string, string> = {
  'd': 'DUTY', 'r': 'SHIP_CRISIS', 'a': 'AWAY_MISSION',
  'p': 'DIPLOMATIC', 's': 'SPACE_BATTLE', 'h': 'HOLODECK',
};

const ASSIGNMENT_LABELS: Record<string, string> = {
  DUTY: 'Duty Assignment', SHIP_CRISIS: 'Ship Crisis', AWAY_MISSION: 'Away Mission',
  DIPLOMATIC: 'Diplomatic Event', SPACE_BATTLE: 'Space Battle', HOLODECK: 'Holodeck Training',
};

function renderAssignments(el: HTMLElement): void {
  if (!crew) return;

  // Status panel: generating, ready, error, or idle
  let statusHtml = '';
  if (pendingScene) {
    const label = ASSIGNMENT_LABELS[pendingSceneType] ?? pendingSceneType;
    statusHtml = `
      <div style="padding:16px;border:2px solid var(--amber);border-radius:12px;margin-bottom:16px;text-align:center">
        <div style="color:var(--amber);font-size:16px;font-weight:600;margin-bottom:8px">Generating: ${esc(label)}</div>
        <div style="color:var(--ltblue);font-size:13px;margin-bottom:12px">Incoming transmission from Starfleet Command...</div>
        <div class="loading-bar"><div class="loading-bar-fill"></div></div>
      </div>`;
  } else if (pendingSceneReady) {
    const label = ASSIGNMENT_LABELS[pendingSceneType] ?? pendingSceneType;
    statusHtml = `
      <div style="padding:16px;border:2px solid var(--gold);border-radius:12px;margin-bottom:16px;text-align:center;background:#1c1600">
        <div style="color:var(--gold);font-size:16px;font-weight:600;margin-bottom:8px">Assignment Ready: ${esc(label)}</div>
        <div style="color:var(--ltblue);font-size:14px;margin-bottom:4px">Press <span class="key-hint" style="font-size:16px">[ENTER]</span> to begin</div>
      </div>`;
  } else if (pendingSceneError) {
    statusHtml = `
      <div style="padding:12px;border:2px solid #c44;border-radius:12px;margin-bottom:16px">
        <div style="color:#c44;font-size:14px">Generation failed: ${esc(pendingSceneError)}</div>
        <div style="color:#666;font-size:12px;margin-top:4px">Select an assignment type below to try again.</div>
      </div>`;
  }

  // Assignment type list
  const rows = Object.entries(ASSIGNMENT_COSTS).map(([type, cost]) => {
    const canAfford = crew!.dutyCredits >= cost;
    const color = canAfford ? 'var(--gold)' : '#555';
    const key = Object.entries(ASSIGNMENT_KEYS).find(([, v]) => v === type)?.[0]?.toUpperCase() ?? '?';
    const label = ASSIGNMENT_LABELS[type] ?? type;
    const generating = pendingScene && pendingSceneType === type;
    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #111${generating ? ';background:#111' : ''}">
      <span>
        <span class="key-hint" style="color:${canAfford && !pendingScene ? 'var(--amber)' : '#555'}">[${key}]</span>
        <span style="color:${color};margin-left:8px">${esc(label)}</span>
        ${generating ? '<span style="color:var(--amber);font-size:11px;margin-left:8px">GENERATING...</span>' : ''}
      </span>
      <span class="mono" style="color:${color}">${cost} DC${canAfford ? '' : ' (need ' + (cost - crew!.dutyCredits) + ' more)'}</span>
    </div>`;
  }).join('');

  el.innerHTML = `
    <div class="panel blue">
      <div class="panel-head">Assignments</div>
      <div class="panel-body">
        ${statusHtml}
        ${rows}
        <div style="margin-top:12px;font-size:12px;color:#666">
          Your credits: <span class="mono" style="color:var(--amber)">${crew.dutyCredits} DC</span>
        </div>
        <div style="margin-top:8px;font-size:12px;color:#555">
          ${pendingScene ? 'Please wait for current generation to complete.' : 'Select an assignment type to generate a scene. Takes 30-60 seconds.'}
        </div>
      </div>
    </div>
  `;
}

function renderGenerating(el: HTMLElement): void {
  el.innerHTML = `
    <div class="panel orange">
      <div class="panel-head">Incoming Transmission</div>
      <div class="panel-body loading-panel">
        <div style="font-size:20px;margin-bottom:12px">Generating Assignment...</div>
        <div style="color:var(--ltblue)">Incoming transmission from Starfleet Command</div>
        <div class="loading-bar"><div class="loading-bar-fill"></div></div>
        <div style="margin-top:12px;font-size:12px;color:#666">This may take 30-60 seconds</div>
      </div>
    </div>
  `;
}

/** Start generating a scene in the background. Doesn't block or change screens. */
function startBackgroundGeneration(type: string): void {
  if (pendingScene || !crew) return;
  const cost = (ASSIGNMENT_COSTS as any)[type];
  if (cost === undefined || crew.dutyCredits < cost) return;

  pendingSceneType = type;
  pendingSceneReady = null;
  pendingSceneError = '';

  // Re-render assignments if we're on that screen
  if (screen.id === 'assignments') renderAll();

  pendingScene = fetch(API + '/api/generate-scene', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assignmentType: type, crewId }),
  })
    .then(res => {
      if (!res.ok) throw new Error('Generation failed');
      return res.json();
    })
    .then(scene => {
      pendingSceneReady = scene;
      pendingScene = null;
      if (screen.id === 'assignments') renderAll();
    })
    .catch(err => {
      pendingSceneError = err.message || 'Generation failed';
      pendingScene = null;
      if (screen.id === 'assignments') renderAll();
    });
}

/** Play the ready scene — deduct credits and start typewriter */
async function playReadyScene(): Promise<void> {
  if (!pendingSceneReady || !crew) return;
  const type = pendingSceneType;
  const cost = (ASSIGNMENT_COSTS as any)[type] ?? 0;

  if (crew.dutyCredits < cost) return;

  crew.dutyCredits -= cost;
  await saveCrewData();

  activeScene = pendingSceneReady;
  pendingSceneReady = null;
  pendingSceneType = '';

  // startPlaying will set screen state, render sidebar/footer, and trigger typewriter
  renderSidebar();
  startPlaying();
}

/** Pick a specific assignment type to generate */
async function generateAndPlayScene(type: string): Promise<void> {
  if (!crew) return;
  const cost = (ASSIGNMENT_COSTS as any)[type];
  if (cost === undefined || crew.dutyCredits < cost) return;

  // Deduct credits
  crew.dutyCredits -= cost;
  await saveCrewData();

  // Show loading
  screen = { id: 'generating' };
  renderAll();

  try {
    const res = await fetch(API + '/api/generate-scene', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignmentType: type, crewId }),
    });
    if (!res.ok) throw new Error('Generation failed');
    activeScene = await res.json();
    screen = { id: 'playing', revealed: false };
    renderAll();
  } catch (e) {
    crew.dutyCredits += cost;
    await saveCrewData();
    screen = { id: 'assignments' };
    renderAll();
  }
}

// ── Playing (typewriter + choices) ──────────────────

async function typewrite(element: HTMLElement, text: string, speed = 30): Promise<void> {
  return new Promise(resolve => {
    let i = 0;
    let skip = false;

    const skipHandler = () => { skip = true; };
    typewriterAbort = skipHandler;
    document.addEventListener('keydown', skipHandler, { once: true });

    const interval = setInterval(() => {
      if (skip || i >= text.length) {
        clearInterval(interval);
        element.textContent = text;
        document.removeEventListener('keydown', skipHandler);
        typewriterAbort = null;
        resolve();
      } else {
        element.textContent = text.slice(0, ++i);
      }
    }, speed);
  });
}

async function startPlaying(): Promise<void> {
  if (!activeScene || !crew) return;

  screen = { id: 'playing', revealed: false };
  renderFooter();

  const el = document.getElementById('main-content')!;
  el.innerHTML = `
    <div class="panel">
      <div class="panel-head">${esc((activeScene.assignmentType || '').replace(/_/g, ' '))}</div>
      <div class="panel-body">
        <div class="typewriter-text" id="narrative-text"></div>
        <div class="choices" id="choices-area" style="display:none"></div>
      </div>
    </div>
  `;

  const textEl = document.getElementById('narrative-text')!;
  await typewrite(textEl, activeScene.narrative);

  // Reveal choices
  screen = { id: 'playing', revealed: true };
  renderFooter();

  const choicesEl = document.getElementById('choices-area')!;
  choicesEl.style.display = 'flex';
  const keys = ['A', 'B', 'C'];
  choicesEl.innerHTML = activeScene.choices.map((c: any, i: number) => `
    <div class="choice-btn" data-choice="${i}">
      <span class="choice-key">[${keys[i]}]</span> ${esc(c.text)}
    </div>
  `).join('');

  choicesEl.querySelectorAll('.choice-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt((btn as HTMLElement).dataset.choice!);
      makeChoice(idx);
    });
  });
}

function renderPlaying(el: HTMLElement): void {
  // Managed by startPlaying; if re-rendered show a loading state
  if (el.children.length === 0) {
    el.innerHTML = '<div class="panel"><div class="panel-head">Loading Scene...</div><div class="panel-body"><div class="empty">PREPARING ASSIGNMENT...</div></div></div>';
  }
}

// ── Consequence Application ─────────────────────────

function applyConsequences(crew: CrewMember, consequences: string[]): string[] {
  const summary: string[] = [];

  for (const c of consequences) {
    // reputation: cautious+1, bold-1, etc.
    const repMatch = c.match(/^(cautious|bold|diplomatic|direct|byTheBook|creative)([+-]\d+)$/);
    if (repMatch) {
      const [, key, delta] = repMatch;
      const d = parseInt(delta);
      if (crew.reputation[key] !== undefined) {
        crew.reputation[key] += d;
        summary.push(`${key} reputation ${d > 0 ? '+' : ''}${d}`);
      }
      continue;
    }

    // commendation
    if (c === 'commendation') {
      crew.commendations++;
      crew.evaluationScore = Math.min(100, crew.evaluationScore + 3);
      summary.push('Commendation received! (+3 eval)');
      continue;
    }

    // reprimand
    if (c === 'reprimand') {
      crew.reprimands++;
      crew.evaluationScore = Math.max(0, crew.evaluationScore - 5);
      summary.push('Reprimand issued. (-5 eval)');
      continue;
    }

    // skill: skill_Name+1
    const skillMatch = c.match(/^skill_(.+?)([+-]\d+)$/);
    if (skillMatch) {
      const [, skillName, delta] = skillMatch;
      const d = parseInt(delta);
      const name = skillName.replace(/_/g, ' ');
      if (crew.skills[name] !== undefined) {
        crew.skills[name] = Math.max(0, crew.skills[name] + d);
      } else {
        crew.skills[name] = Math.max(0, d);
      }
      summary.push(`${name} skill ${d > 0 ? '+' : ''}${d}`);
      continue;
    }

    // relationship: rel_npcId_field+N
    const relMatch = c.match(/^rel_(.+?)_(respect|trust|friendship)([+-]\d+)$/);
    if (relMatch) {
      const [, npcId, field, delta] = relMatch;
      const d = parseInt(delta);
      let rel = crew.relationships.find(r => r.npcId === npcId);
      if (!rel) {
        rel = { npcId, npcName: npcId.replace(/_/g, ' '), respect: 0, trust: 0, friendship: 0 };
        crew.relationships.push(rel);
      }
      const current = (rel as unknown as Record<string, number>)[field] || 0;
      (rel as unknown as Record<string, number>)[field] = Math.max(-10, Math.min(10, current + d));
      summary.push(`${rel.npcName}: ${field} ${d > 0 ? '+' : ''}${d}`);
      continue;
    }
  }

  return summary;
}

async function makeChoice(choiceIndex: number): Promise<void> {
  if (!activeScene || !crew || !narrativeData) return;

  const choice = activeScene.choices[choiceIndex];
  if (!choice) return;

  // Apply consequences
  const summary = applyConsequences(crew, choice.consequences);

  // Credits already deducted when generation started
  crew.assignmentsCompleted++;

  // Record completed assignment
  narrativeData.completedAssignments.push({
    type: activeScene.assignmentType,
    choiceMade: choice.text,
    tags: choice.tags,
    consequences: choice.consequences,
    timestamp: Date.now(),
  });

  // Add tags to recent
  narrativeData.recentChoiceTags.push(...choice.tags);
  if (narrativeData.recentChoiceTags.length > 20) {
    narrativeData.recentChoiceTags = narrativeData.recentChoiceTags.slice(-20);
  }

  // Clear active scene
  activeScene = null;

  // Save all state
  await Promise.all([saveCrewData(), saveNarrativeData()]);

  // Show consequence summary
  const el = document.getElementById('main-content')!;
  el.innerHTML = `
    <div class="panel orange">
      <div class="panel-head">Assignment Complete</div>
      <div class="panel-body">
        <div class="detail-label">Choice Made</div>
        <div class="detail-value" style="margin-bottom:12px">${esc(choice.text)}</div>
        <div class="detail-label">Consequences</div>
        ${summary.length > 0
          ? summary.map(s => `<div class="consequence">${esc(s)}</div>`).join('')
          : '<div class="empty">No immediate effects</div>'}
        <div style="margin-top:12px;font-size:12px;color:#666">
          Remaining credits: ${crew.dutyCredits} DC
        </div>
      </div>
    </div>
  `;

  // Return to assignments after delay + auto-generate next scene
  setTimeout(() => {
    screen = { id: 'assignments' };
    renderAll();
    // Auto-start next generation if player can afford it
    if (crew && crew.dutyCredits >= ASSIGNMENT_COSTS.DUTY && !pendingScene && !pendingSceneReady) {
      startBackgroundGeneration('DUTY');
    }
  }, 2500);
}

// ── Relationships ───────────────────────────────────

function renderRelationships(el: HTMLElement): void {
  if (!crew) return;

  if (!crew.relationships || crew.relationships.length === 0) {
    el.innerHTML = '<div class="panel purple"><div class="panel-head">Relationships</div><div class="panel-body"><div class="empty">NO RELATIONSHIPS YET</div></div></div>';
    return;
  }

  const legend = `<div class="rel-legend">
    <span><span class="legend-dot" style="background:var(--gold)"></span>Respect</span>
    <span><span class="legend-dot" style="background:var(--blue)"></span>Trust</span>
    <span><span class="legend-dot" style="background:var(--purple)"></span>Friendship</span>
  </div>`;

  const pct = (v: number) => Math.min(Math.max((v + 100) / 2, 0), 100);
  const rows = crew.relationships.map(r => `
    <div class="rel-row">
      <span class="rel-name">${esc(r.npcName)}</span>
      <div class="rel-bars">
        <div class="rel-mini-bar"><div class="rel-mini-fill fill-respect" style="width:${pct(r.respect)}%"></div></div>
        <div class="rel-mini-bar"><div class="rel-mini-fill fill-trust" style="width:${pct(r.trust)}%"></div></div>
        <div class="rel-mini-bar"><div class="rel-mini-fill fill-friendship" style="width:${pct(r.friendship)}%"></div></div>
      </div>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="panel purple">
      <div class="panel-head">Relationships</div>
      <div class="panel-body">${legend}${rows}</div>
    </div>
  `;
}

// ── Mission Log ─────────────────────────────────────

function renderMissionLog(el: HTMLElement): void {
  const assigns = narrativeData?.completedAssignments;
  if (!assigns || assigns.length === 0) {
    el.innerHTML = '<div class="panel blue"><div class="panel-head">Mission Log</div><div class="panel-body"><div class="empty">NO COMPLETED ASSIGNMENTS</div></div></div>';
    return;
  }

  const entries = assigns.slice(-15).reverse().map(a => {
    const d = new Date(a.timestamp).toLocaleString();
    return `<div class="log-entry">
      <span class="log-type">${esc(a.type.replace(/_/g, ' '))}</span>
      <span class="log-choice">${esc(a.choiceMade)}</span>
      <div class="log-ts">${d}${a.tags.length ? ' — ' + a.tags.map(t => esc(t)).join(', ') : ''}</div>
    </div>`;
  }).join('');

  el.innerHTML = `
    <div class="panel blue">
      <div class="panel-head">Mission Log</div>
      <div class="panel-body">${entries}</div>
    </div>
  `;
}

// ── Service Record ──────────────────────────────────

function renderServiceRecord(el: HTMLElement): void {
  const logs = narrativeData?.stardateLog;
  if (!logs || logs.length === 0) {
    el.innerHTML = '<div class="panel"><div class="panel-head">Service Record</div><div class="panel-body"><div class="empty">NO LOG ENTRIES</div></div></div>';
    return;
  }

  const entries = logs.slice(-20).reverse().map(l =>
    `<div class="log-entry mono" style="font-size:12px;color:var(--ltblue)">${esc(l)}</div>`
  ).join('');

  el.innerHTML = `
    <div class="panel">
      <div class="panel-head">Service Record</div>
      <div class="panel-body">${entries}</div>
    </div>
  `;
}

// ── Keyboard Handler ────────────────────────────────

function handleKey(e: KeyboardEvent): void {
  const key = e.key.toLowerCase();

  // Block input during generation
  if (screen.id === 'generating') return;

  // In playing screen, choices are handled differently
  if (screen.id === 'playing') {
    const s = screen as { id: 'playing'; revealed: boolean };
    if (s.revealed) {
      if (key === 'a') { makeChoice(0); return; }
      if (key === 'b') { makeChoice(1); return; }
      if (key === 'c') { makeChoice(2); return; }
    }
    // Skip typewriter is handled by the typewrite function's own listener
    return;
  }

  // Navigation
  if (key === '1') { screen = { id: 'dashboard' }; renderAll(); return; }
  if (key === '2') { screen = { id: 'assignments' }; renderAll(); return; }
  if (key === '3') { screen = { id: 'relationships' }; renderAll(); return; }
  if (key === '4') { screen = { id: 'mission-log' }; renderAll(); return; }
  if (key === '5') { screen = { id: 'service-record' }; renderAll(); return; }

  if (key === 'b') {
    window.location.href = 'main.html';
    return;
  }

  // In assignments screen
  if (screen.id === 'assignments') {
    // Enter to play a ready scene
    if (key === 'enter' && pendingSceneReady) {
      playReadyScene();
      return;
    }
    // Type keys to start background generation (only if not already generating)
    if (!pendingScene && !pendingSceneReady && ASSIGNMENT_KEYS[key]) {
      const type = ASSIGNMENT_KEYS[key];
      const cost = (ASSIGNMENT_COSTS as any)[type];
      if (crew && cost !== undefined && crew.dutyCredits >= cost) {
        startBackgroundGeneration(type);
      }
      return;
    }
    return;
  }
}

// ── Init ────────────────────────────────────────────

const params = new URLSearchParams(window.location.search);
crewId = params.get('crew') || '';

if (!crewId) {
  window.location.href = 'main.html';
} else {
  document.addEventListener('keydown', handleKey);
  fetchData();
}
