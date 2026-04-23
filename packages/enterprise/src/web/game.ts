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
  | { id: 'playing'; beatNumber: number; revealed: boolean }
  | { id: 'generating-next' }
  | { id: 'generating-resolution' }
  | { id: 'resolution'; revealed: boolean }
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
let pendingScene: Promise<any> | null = null; // Background generation in progress
let pendingSceneReady: any = null; // Resolved scene waiting to be played
let pendingSceneType: string = ''; // Type of scene being generated
let pendingSceneError: string = ''; // Error message if generation failed

// Multi-beat scenario state
let currentScenarioType: string = '';
let currentScenarioDice: any = null; // Dice rolled for the active scenario (shared across all beats + resolution)
let scenarioBeats: Array<{ narrative: string; choiceText: string; tags: string[]; consequences: string[] }> = [];
let activeBeat: any = null; // The current beat being played
let resolutionText: string = '';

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
    case 'generating': renderGenerating(el, 'Generating Assignment...'); break;
    case 'generating-next': renderGenerating(el, `Generating Beat ${scenarioBeats.length + 1}...`); break;
    case 'generating-resolution': renderGenerating(el, 'Generating Resolution...'); break;
    case 'playing': renderPlaying(el); break;
    case 'resolution': /* managed by startResolution */ break;
    case 'relationships': renderRelationships(el); break;
    case 'mission-log': renderMissionLog(el); break;
    case 'service-record': renderServiceRecord(el); break;
  }
}

function renderFooter(): void {
  const el = document.getElementById('footer')!;
  if (screen.id === 'playing') {
    const s = screen as { id: 'playing'; beatNumber: number; revealed: boolean };
    if (!s.revealed) {
      el.innerHTML = '<span class="key-hint">[ANY KEY] Skip typewriter</span>';
    } else {
      el.innerHTML = '<span class="key-hint">[A] Choice A</span><span class="key-hint">[B] Choice B</span><span class="key-hint">[C] Choice C</span>';
    }
    return;
  }
  if (screen.id === 'resolution') {
    const s = screen as { id: 'resolution'; revealed: boolean };
    if (!s.revealed) {
      el.innerHTML = '<span class="key-hint">[ANY KEY] Skip typewriter</span>';
    } else {
      el.innerHTML = '<span class="key-hint">[ENTER] Continue</span>';
    }
    return;
  }
  if (screen.id === 'generating' || screen.id === 'generating-next' || screen.id === 'generating-resolution') {
    el.innerHTML = '<span class="key-hint">Generating...</span>';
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

function renderGenerating(el: HTMLElement, title: string = 'Generating Assignment...'): void {
  el.innerHTML = `
    <div class="panel orange">
      <div class="panel-head">${esc(title)}</div>
      <div class="panel-body loading-panel">
        <div style="font-size:20px;margin-bottom:12px">${esc(title)}</div>
        <div style="color:var(--ltblue)">Incoming transmission from Starfleet Command</div>
        <div class="loading-bar"><div class="loading-bar-fill"></div></div>
        <div style="margin-top:12px;font-size:12px;color:#666">Working...</div>
      </div>
    </div>
  `;
}

/** Start generating a scenario's first beat in the background. Doesn't block or change screens. */
function startBackgroundGeneration(type: string): void {
  console.log('[startBackgroundGeneration] called with type=', type);
  if (pendingScene || !crew) {
    console.log('[startBackgroundGeneration] aborted — pendingScene:', !!pendingScene, 'crew:', !!crew);
    return;
  }
  const cost = (ASSIGNMENT_COSTS as any)[type];
  if (cost === undefined || crew.dutyCredits < cost) {
    console.log('[startBackgroundGeneration] aborted — cost:', cost, 'credits:', crew.dutyCredits);
    return;
  }

  pendingSceneType = type;
  pendingSceneReady = null;
  pendingSceneError = '';

  console.log('[startBackgroundGeneration] fetching beat 1 for', type);

  // Start the fetch and assign to pendingScene BEFORE re-rendering,
  // so renderAssignments sees pendingScene=truthy and shows the loading state
  pendingScene = fetch(API + '/api/generate-beat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assignmentType: type, crewId, beatNumber: 1, previousBeats: [] }),
  })
    .then(res => {
      if (!res.ok) throw new Error('Generation failed');
      return res.json();
    })
    .then(beat => {
      pendingSceneReady = beat;
      pendingScene = null;
      if (screen.id === 'assignments') renderAll();
    })
    .catch(err => {
      pendingSceneError = err.message || 'Generation failed';
      pendingScene = null;
      if (screen.id === 'assignments') renderAll();
    });

  // Re-render now that pendingScene is assigned (truthy Promise) so the UI shows loading state
  if (screen.id === 'assignments') renderAll();
}

/** Play the ready scenario — deduct credits and start beat 1 */
async function playReadyScene(): Promise<void> {
  if (!pendingSceneReady || !crew) return;
  const type = pendingSceneType;
  const cost = (ASSIGNMENT_COSTS as any)[type] ?? 0;

  if (crew.dutyCredits < cost) return;

  crew.dutyCredits -= cost;
  await saveCrewData();

  // Start the scenario — capture scenario dice rolled by the server on beat 1
  currentScenarioType = type;
  currentScenarioDice = pendingSceneReady.scenarioDice ?? null;
  scenarioBeats = [];
  activeBeat = pendingSceneReady;
  pendingSceneReady = null;
  pendingSceneType = '';

  renderSidebar();
  startPlayingBeat(1);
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

async function startPlayingBeat(beatNumber: number): Promise<void> {
  if (!activeBeat || !crew) return;

  screen = { id: 'playing', beatNumber, revealed: false };
  renderFooter();

  const el = document.getElementById('main-content')!;
  el.innerHTML = `
    <div class="panel">
      <div class="panel-head">${esc(currentScenarioType.replace(/_/g, ' '))} — Beat ${beatNumber} of 3</div>
      <div class="panel-body">
        <div class="typewriter-text" id="narrative-text"></div>
        <div class="choices" id="choices-area" style="display:none"></div>
      </div>
    </div>
  `;

  const textEl = document.getElementById('narrative-text')!;
  await typewrite(textEl, activeBeat.narrative);

  // Reveal choices
  screen = { id: 'playing', beatNumber, revealed: true };
  renderFooter();

  const choicesEl = document.getElementById('choices-area')!;
  choicesEl.style.display = 'flex';
  const keys = ['A', 'B', 'C'];
  choicesEl.innerHTML = activeBeat.choices.map((c: any, i: number) => `
    <div class="choice-btn" data-choice="${i}">
      <span class="choice-key">[${keys[i]}]</span> ${esc(c.text)}
    </div>
  `).join('');

  choicesEl.querySelectorAll('.choice-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt((btn as HTMLElement).dataset.choice!);
      makeBeatChoice(idx);
    });
  });
}

function renderPlaying(el: HTMLElement): void {
  // Managed by startPlayingBeat; if re-rendered show a loading state
  if (el.children.length === 0) {
    el.innerHTML = '<div class="panel"><div class="panel-head">Loading Scene...</div><div class="panel-body"><div class="empty">PREPARING ASSIGNMENT...</div></div></div>';
  }
}

// ── Consequence Application ─────────────────────────

function applyConsequences(crew: CrewMember, consequences: string[]): string[] {
  const summary: string[] = [];

  // Ensure all fields exist (older crew records may be missing these)
  if (!crew.relationships) crew.relationships = [];
  if (!crew.reputation) crew.reputation = { cautious: 0, bold: 0, diplomatic: 0, direct: 0, byTheBook: 0, creative: 0 };
  if (!crew.skills) crew.skills = {};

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
      if (!crew.relationships) crew.relationships = [];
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

async function makeBeatChoice(choiceIndex: number): Promise<void> {
  if (!activeBeat || !crew || !narrativeData) return;
  const choice = activeBeat.choices[choiceIndex];
  if (!choice) return;

  // Record this beat
  scenarioBeats.push({
    narrative: activeBeat.narrative,
    choiceText: choice.text,
    tags: choice.tags,
    consequences: choice.consequences,
  });

  // Apply consequences to crew immediately (so sidebar updates)
  applyConsequences(crew, choice.consequences);

  // Track tags in narrative recent
  narrativeData.recentChoiceTags.push(...choice.tags);
  if (narrativeData.recentChoiceTags.length > 20) {
    narrativeData.recentChoiceTags = narrativeData.recentChoiceTags.slice(-20);
  }
  await Promise.all([saveCrewData(), saveNarrativeData()]);

  const currentBeat = (screen as any).beatNumber || scenarioBeats.length;

  if (currentBeat < 3) {
    // Generate next beat
    screen = { id: 'generating-next' };
    renderAll();

    try {
      const res = await fetch(API + '/api/generate-beat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignmentType: currentScenarioType,
          crewId,
          beatNumber: currentBeat + 1,
          previousBeats: scenarioBeats,
          scenarioDice: currentScenarioDice,
        }),
      });
      if (!res.ok) throw new Error('Generation failed');
      activeBeat = await res.json();
      startPlayingBeat(currentBeat + 1);
    } catch (e) {
      alert('Failed to generate next beat. Returning to assignments.');
      screen = { id: 'assignments' };
      renderAll();
    }
  } else {
    // Beat 3 done — generate resolution
    screen = { id: 'generating-resolution' };
    renderAll();

    const cumulativeConsequences = scenarioBeats.flatMap(b => b.consequences);

    try {
      const res = await fetch(API + '/api/generate-resolution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignmentType: currentScenarioType,
          crewId,
          allBeats: scenarioBeats,
          cumulativeConsequences,
        }),
      });
      if (!res.ok) throw new Error('Resolution generation failed');
      const data = await res.json();
      resolutionText = data.narrative;

      // Increment assignment counter
      crew.assignmentsCompleted++;

      // Record completed assignment
      narrativeData.completedAssignments.push({
        type: currentScenarioType as any,
        choiceMade: scenarioBeats.map((b, i) => `Beat ${i + 1}: ${b.choiceText}`).join(' | '),
        tags: scenarioBeats.flatMap(b => b.tags),
        consequences: cumulativeConsequences,
        timestamp: Date.now(),
      });

      await Promise.all([saveCrewData(), saveNarrativeData()]);

      screen = { id: 'resolution', revealed: false };
      startResolution();
    } catch (e) {
      alert('Failed to generate resolution. Returning to assignments.');
      screen = { id: 'assignments' };
      renderAll();
    }
  }
}

async function startResolution(): Promise<void> {
  if (!crew) return;
  renderSidebar();
  renderFooter();

  const cumulativeConsequences = scenarioBeats.flatMap(b => b.consequences);
  const summary: string[] = [];
  for (const c of cumulativeConsequences) {
    if (c === 'commendation') summary.push('⭐ Commendation received');
    else if (c === 'reprimand') summary.push('⚠️ Reprimand noted');
    else if (c.match(/^skill_/)) summary.push(`📈 ${c}`);
    else if (c.match(/^(cautious|bold|diplomatic|direct|byTheBook|creative)[+-]/)) summary.push(`🎭 ${c}`);
    else if (c.match(/^rel_/)) summary.push(`👥 ${c}`);
  }
  const uniqueSummary = Array.from(new Set(summary));

  const el = document.getElementById('main-content')!;
  el.innerHTML = `
    <div class="panel orange">
      <div class="panel-head">Assignment Resolution — ${esc(currentScenarioType.replace(/_/g, ' '))}</div>
      <div class="panel-body">
        <div class="typewriter-text" id="resolution-text" style="min-height:150px"></div>
        <div id="resolution-consequences" style="display:none;margin-top:12px">
          <div class="detail-label">Consequences</div>
          ${uniqueSummary.length > 0
            ? uniqueSummary.map(s => `<div class="consequence">${esc(s)}</div>`).join('')
            : '<div class="empty">No significant changes</div>'}
        </div>
      </div>
    </div>
  `;

  // Fallback if resolution text is empty, too short, or meta
  const badMetaPattern = /(narrative has been delivered|here is the resolution|ready for (your|the) next|resolution narrative:?$)/i;
  let finalText = resolutionText?.trim() || '';
  if (finalText.length < 50 || badMetaPattern.test(finalText)) {
    finalText = `The assignment concludes. ${crew.name} returns to their post, the scenario's outcomes now a matter of record. ${uniqueSummary.length > 0 ? 'The consequences will be noted in their service record.' : 'A routine entry in the ship\'s log.'}`;
  }

  const textEl = document.getElementById('resolution-text')!;
  await typewrite(textEl, finalText);

  // Show consequences and reveal
  document.getElementById('resolution-consequences')!.style.display = 'block';
  screen = { id: 'resolution', revealed: true };
  renderFooter();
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
  console.log('[keydown]', { rawKey: e.key, key, screen: screen.id, pendingScene: !!pendingScene, pendingSceneReady: !!pendingSceneReady, pendingSceneError });

  // Block input during generation
  if (screen.id === 'generating' || screen.id === 'generating-next' || screen.id === 'generating-resolution') {
    console.log('[keydown] blocked — generating');
    return;
  }

  // In playing screen, choices
  if (screen.id === 'playing') {
    const s = screen as { id: 'playing'; beatNumber: number; revealed: boolean };
    if (s.revealed) {
      if (key === 'a') { makeBeatChoice(0); return; }
      if (key === 'b') { makeBeatChoice(1); return; }
      if (key === 'c') { makeBeatChoice(2); return; }
    }
    // Skip typewriter is handled by the typewrite function's own listener
    return;
  }

  // In resolution screen, Enter to continue
  if (screen.id === 'resolution') {
    const s = screen as { id: 'resolution'; revealed: boolean };
    if (s.revealed && key === 'enter') {
      // Clean up and return to assignments
      activeBeat = null;
      scenarioBeats = [];
      currentScenarioType = '';
      currentScenarioDice = null;
      resolutionText = '';
      screen = { id: 'assignments' };
      renderAll();
    }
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
    console.log('[keydown] in assignments. ASSIGNMENT_KEYS[key]=', ASSIGNMENT_KEYS[key], 'crew credits=', crew?.dutyCredits);
    // Enter to play a ready scene
    if (key === 'enter' && pendingSceneReady) {
      console.log('[keydown] ENTER → playReadyScene');
      playReadyScene();
      return;
    }
    // Type keys to start background generation (only if not already generating)
    if (ASSIGNMENT_KEYS[key]) {
      if (pendingScene) {
        console.log('[keydown] blocked — already generating');
        return;
      }
      if (pendingSceneReady) {
        console.log('[keydown] blocked — scene already ready, press ENTER to play it first');
        return;
      }
      const type = ASSIGNMENT_KEYS[key];
      const cost = (ASSIGNMENT_COSTS as any)[type];
      console.log('[keydown] assignment key matched. type=', type, 'cost=', cost);
      if (!crew) { console.log('[keydown] no crew'); return; }
      if (cost === undefined) { console.log('[keydown] no cost for type'); return; }
      if (crew.dutyCredits < cost) { console.log('[keydown] insufficient credits'); return; }
      console.log('[keydown] → startBackgroundGeneration(', type, ')');
      startBackgroundGeneration(type);
      return;
    }
    console.log('[keydown] no match in assignments handler');
    return;
  }
  console.log('[keydown] fell through all handlers');
}

// ── Init ────────────────────────────────────────────

const params = new URLSearchParams(window.location.search);
crewId = params.get('crew') || '';

if (!crewId) {
  window.location.href = 'main.html';
} else {
  console.log('[init] Enterprise game starting. crewId=', crewId);
  document.addEventListener('keydown', handleKey);
  console.log('[init] keydown listener attached');
  fetchData();
}
