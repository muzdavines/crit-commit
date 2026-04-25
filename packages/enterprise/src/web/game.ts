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
  ownedCards?: Record<string, number>;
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

interface Choice {
  id: string;
  text: string;
  tags: string[];
  consequences: string[];
  dc?: 'easy' | 'medium' | 'hard' | 'very_hard';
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

type OutcomeBand =
  | 'CRIT_SUCCESS'
  | 'SUCCESS'
  | 'PARTIAL'
  | 'SILVER_LINING'
  | 'FAILURE'
  | 'CRIT_FAILURE';

interface QueuedScene {
  id: string;
  assignmentType: string;
  creditCost: number;
  narrative: string;
  choices: Choice[];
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
  | { id: 'service-record' }
  | { id: 'requisitions' }
  | { id: 'battle' }
  | { id: 'generating-battle' }
  | { id: 'generating-aftermath' };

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

// Canon NPC ids → display names. Mirrors server/npc-database.ts for the browser build.
// When a new rel_* entry is created, use this to get the proper TNG name.
const CANON_NPC_NAMES: Record<string, string> = {
  guinan: 'Guinan',
  laforge: 'Commander La Forge',
  worf: 'Lt. Commander Worf',
  data: 'Commander Data',
  crusher: 'Doctor Crusher',
  riker: 'Commander Riker',
  obrien: "Chief O'Brien",
  barclay: 'Lt. Barclay',
  ro: 'Ensign Ro',
  ogawa: 'Nurse Ogawa',
  picard: 'Captain Picard',
  troi: 'Counselor Troi',
  wesley: 'Wesley Crusher',
  pulaski: 'Doctor Pulaski',
  yar: 'Lieutenant Yar',
};

/** Pretty-print an NPC id for display. Canon ids get their full name; others are title-cased. */
function prettyNpcName(npcId: string): string {
  if (CANON_NPC_NAMES[npcId]) return CANON_NPC_NAMES[npcId];
  return npcId
    .split('_')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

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
let scenarioBeats: Array<{ narrative: string; choiceText: string; tags: string[]; consequences: string[]; outcomeBand?: OutcomeBand }> = [];
let activeBeat: any = null; // The current beat being played
let resolutionText: string = '';
let showNumericOdds = false; // Toggled by `?` key — shows band probabilities on each choice
let lastBeatOutcome: { choiceId: string; choiceText: string; band: OutcomeBand } | null = null;

// Running multi-turn conversation sent to the AI on every call for this assignment.
// Starts empty; each /api/generate-beat and /api/generate-outcome returns an updated
// history that replaces this. Cleared when assignment ends.
let currentAssignmentHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];

// ── Skill check resolution (browser port of server/resolve-outcome.ts) ─

const DC_BY_DIFFICULTY: Record<string, number> = { easy: 5, medium: 10, hard: 15, very_hard: 20 };
const RANK_BONUS: Record<string, number> = {
  'Ensign': 0, 'Lt. Junior Grade': 1, 'Lieutenant': 2, 'Lt. Commander': 3, 'Commander': 4,
};
const CRIT_SUCCESS_CHANCE = 0.03;
const CRIT_FAILURE_CHANCE = 0.02;

interface FactorBreakdown {
  skill: { name: string | null; level: number; bonus: number };
  reputation: { lean: string | null; score: number; bonus: number };
  relationship: { npcId: string | null; npcName: string | null; score: number; bonus: number };
  rank: { rank: string; bonus: number };
  difficulty: { label: string; dc: number };
  expectedMargin: number;
}

function factorBreakdown(crew: CrewMember, choice: Choice): FactorBreakdown {
  const skillName = choice.skill ?? null;
  const skillLevel = (skillName && crew.skills?.[skillName]) || 0;
  const skillBonus = skillName ? skillLevel * 2 : 0;

  const leans = choice.leans ?? null;
  const repScore = (leans && crew.reputation?.[leans]) || 0;
  let repBonus = 0;
  if (leans) {
    if (repScore >= 5) repBonus = 2;
    else if (repScore <= -5) repBonus = -1;
  }

  const npcId = choice.involvesNpc ?? null;
  const rel = npcId ? crew.relationships?.find(r => r.npcId === npcId) : undefined;
  const relScore = rel ? (rel.respect ?? 0) + (rel.trust ?? 0) : 0;
  const relBonusRaw = rel ? Math.floor(relScore / 5) : 0;
  const relBonus = Math.max(-3, Math.min(3, relBonusRaw));

  const rankBonus = RANK_BONUS[crew.rank] ?? 0;
  const dc = DC_BY_DIFFICULTY[choice.dc ?? 'medium'];
  // 1d20 average roll is 10.5 — round to 11 for integer-friendly badge thresholds.
  const expectedMargin = 11 + skillBonus + repBonus + relBonus + rankBonus - dc;

  return {
    skill: { name: skillName, level: skillLevel, bonus: skillBonus },
    reputation: { lean: leans, score: repScore, bonus: repBonus },
    relationship: { npcId, npcName: rel?.npcName ?? null, score: relScore, bonus: relBonus },
    rank: { rank: crew.rank, bonus: rankBonus },
    difficulty: { label: choice.dc ?? 'medium', dc },
    expectedMargin,
  };
}

function badgeFor(expectedMargin: number): string {
  if (expectedMargin >= 8) return 'Routine';
  if (expectedMargin >= 3) return 'Solid';
  if (expectedMargin >= -2) return 'Uncertain';
  if (expectedMargin >= -7) return 'Long shot';
  return 'Desperate';
}

function bandForMargin(margin: number): OutcomeBand {
  if (margin >= 10) return 'SUCCESS';
  if (margin >= 0) return 'PARTIAL';
  if (margin >= -9) return 'SILVER_LINING';
  return 'FAILURE';
}

function resolveChoice(crew: CrewMember, choice: Choice): { band: OutcomeBand; margin: number; factors: FactorBreakdown } {
  const r = rollChoice(crew, choice);
  return { band: r.band, margin: r.margin, factors: r.factors };
}

/** Same as resolveChoice but also returns the raw 1d20 value so the UI can show the dice. */
function rollChoice(crew: CrewMember, choice: Choice): { band: OutcomeBand; margin: number; factors: FactorBreakdown; roll: number } {
  const factors = factorBreakdown(crew, choice);
  const roll = 1 + Math.floor(Math.random() * 20);
  const margin = roll + factors.skill.bonus + factors.reputation.bonus + factors.relationship.bonus + factors.rank.bonus - factors.difficulty.dc;

  // Natural 20 → automatic CRIT_SUCCESS regardless of modifiers or DC.
  // Natural 1  → automatic CRIT_FAILURE regardless of modifiers or DC.
  // These are the dramatic moments you want no matter how skilled (or green) the officer is.
  let band: OutcomeBand;
  if (roll === 20) {
    band = 'CRIT_SUCCESS';
  } else if (roll === 1) {
    band = 'CRIT_FAILURE';
  } else {
    const base = bandForMargin(margin);
    band = base;
    // Non-nat-20 can still occasionally crit (rare), non-nat-1 can still occasionally catastrophe.
    if (base === 'SUCCESS' && Math.random() < CRIT_SUCCESS_CHANCE) band = 'CRIT_SUCCESS';
    else if (base === 'FAILURE' && Math.random() < CRIT_FAILURE_CHANCE) band = 'CRIT_FAILURE';
  }

  return { band, margin, factors, roll };
}

function branchFor(choice: Choice, band: OutcomeBand): { text: string; consequences: string[] } {
  const map: Record<OutcomeBand, { t?: string; c?: string[] }> = {
    CRIT_SUCCESS: { t: choice.successText, c: choice.successConsequences },
    SUCCESS: { t: choice.successText, c: choice.successConsequences },
    PARTIAL: { t: choice.partialText, c: choice.partialConsequences },
    SILVER_LINING: { t: choice.silverLiningText, c: choice.silverLiningConsequences },
    FAILURE: { t: choice.failureText, c: choice.failureConsequences },
    CRIT_FAILURE: { t: choice.failureText, c: choice.failureConsequences },
  };
  const picked = map[band];
  const text = picked.t ?? choice.text;
  let cons = (picked.c && picked.c.length ? picked.c : choice.consequences) ?? [];
  if (band === 'CRIT_SUCCESS') cons = [...cons, 'commendation'];
  else if (band === 'CRIT_FAILURE') cons = [...cons, 'reprimand'];
  return { text, consequences: cons };
}

function bandProbabilities(crew: CrewMember, choice: Choice, iterations = 2000): Record<OutcomeBand, number> {
  const counts: Record<OutcomeBand, number> = {
    CRIT_SUCCESS: 0, SUCCESS: 0, PARTIAL: 0, SILVER_LINING: 0, FAILURE: 0, CRIT_FAILURE: 0,
  };
  for (let i = 0; i < iterations; i++) {
    counts[resolveChoice(crew, choice).band]++;
  }
  const out = { ...counts };
  for (const k of Object.keys(out) as OutcomeBand[]) out[k] = out[k] / iterations;
  return out;
}

function factorSummary(f: FactorBreakdown): string {
  const parts: string[] = [];
  if (f.skill.name) parts.push(`${f.skill.name} Lv ${f.skill.level}`);
  if (f.reputation.lean && f.reputation.bonus > 0) parts.push(`${f.reputation.lean} reputation`);
  if (f.reputation.lean && f.reputation.bonus < 0) parts.push(`${f.reputation.lean} mismatch`);
  if (f.relationship.npcName && f.relationship.bonus > 0) parts.push(`${f.relationship.npcName} trusts you`);
  else if (f.relationship.npcName && f.relationship.bonus < 0) parts.push(`${f.relationship.npcName} distrusts you`);
  if (f.rank.bonus > 0) parts.push(`${f.rank.rank} rank`);
  parts.push(`${f.difficulty.label.replace('_', ' ')} DC`);
  return parts.join(' · ');
}

const BAND_LABEL: Record<OutcomeBand, string> = {
  CRIT_SUCCESS: '✦ CRITICAL SUCCESS',
  SUCCESS: '✓ SUCCESS',
  PARTIAL: '◐ PARTIAL SUCCESS',
  SILVER_LINING: '◑ SILVER LINING',
  FAILURE: '✗ FAILURE',
  CRIT_FAILURE: '✗✗ CRITICAL FAILURE',
};
const BAND_COLOR: Record<OutcomeBand, string> = {
  CRIT_SUCCESS: '#ffd94a',
  SUCCESS: '#7de27d',
  PARTIAL: '#a9d6ff',
  SILVER_LINING: '#d0a9ff',
  FAILURE: '#ff9e7d',
  CRIT_FAILURE: '#ff6b6b',
};
const BADGE_COLOR: Record<string, string> = {
  'Routine': '#7de27d',
  'Solid': '#a9d6ff',
  'Uncertain': '#ffd94a',
  'Long shot': '#ff9e7d',
  'Desperate': '#ff6b6b',
};

// ── Battle state (browser) ────────────────────────────

// Feature 5 CCG battle types (browser-side mirror of server/types.ts)

type Keyword = 'intercept' | 'shielded' | 'rapid_deploy';
type CardType = 'minion' | 'spell' | 'weapon';

interface AbilityEffect {
  kind: string;
  // Discriminated union on the server — we treat it as opaque here and pass it
  // along untouched when rendering card text. Logic lives server-side.
  [key: string]: any;
}

interface CCGCard {
  id: string;
  name: string;
  type: CardType;
  cost: number;
  department: string;
  tier: number;
  text: string;
  flavor?: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  attack?: number;
  health?: number;
  keywords?: Keyword[];
  protocol?: AbilityEffect;
  lastWords?: AbilityEffect;
  spell?: AbilityEffect;
  targeted?: boolean;
  weaponAttack?: number;
  weaponDurability?: number;
  skillCheck?: { skill: string; dc: string; leans?: string | null; outcomes: Record<string, AbilityEffect> };
  requiresRelationship?: { npcId: string; respect?: number; trust?: number; friendship?: number };
  purchasable?: boolean;
  purchasePrice?: number;
  deckExclude?: boolean;
}

interface BoardMinion {
  instanceId: string;
  cardId: string;
  name: string;
  attack: number;
  health: number;
  healthMax: number;
  keywords: Keyword[];
  shieldedUsed: boolean;
  summoningSick: boolean;
  attacksThisTurn: number;
}

interface EquippedWeapon { name: string; attack: number; durability: number; }

interface HeroPower {
  id: string;
  name: string;
  cost: number;
  text: string;
  department: string;
  targeted: boolean;
  effect: AbilityEffect;
}

interface PlayerSide {
  heroName: string;
  department: string;
  hull: number; hullMax: number;
  armor: number;
  mana: number; maxMana: number;
  bonusManaThisTurn: number;
  deck: CCGCard[];
  hand: CCGCard[];
  board: BoardMinion[];
  weapon: EquippedWeapon | null;
  heroPower: HeroPower;
  heroPowerUsedThisTurn: boolean;
  fatigueDamage: number;
}

type MatchStatus = 'in_progress' | 'victory' | 'defeat' | 'draw';

interface MatchLogEntry {
  turn: number;
  side: 'player' | 'enemy' | 'system';
  kind: string;
  text: string;
  data?: any;
}

interface MatchState {
  crewId: string;
  player: PlayerSide;
  enemy: PlayerSide;
  turn: 'player' | 'enemy';
  turnNumber: number;
  status: MatchStatus;
  enemyArchetype: string;
  setting: string;
  log: MatchLogEntry[];
  startedAt: number;
}

interface BattleOutcome { status: MatchStatus | 'disengage'; evalDelta: number; consequences: string[]; summary: string; }

// ── Battle state (client-side) ───────────────────────

let matchState: MatchState | null = null;
let battleBusy = false;                        // waiting on a server action
let selectedCardIndex: number | null = null;   // card in hand the player is trying to play
let selectedMinionId: string | null = null;    // minion on board the player is trying to attack with
let pickingHeroPower = false;                  // player is picking a target for their hero power
let battleFinalOutcome: BattleOutcome | null = null;
let battleAftermathText = '';

// ── Shop state (client-side) ─────────────────────────
let shopCardCache: CCGCard[] | null = null;
let pendingPurchaseCardId: string | null = null;
let recentAcquisitions: string[] = [];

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
    case 'generating-battle': renderGenerating(el, 'Red Alert. All hands to battle stations...'); break;
    case 'generating-aftermath': renderGenerating(el, 'Damage control reports incoming...'); break;
    case 'playing': renderPlaying(el); break;
    case 'resolution': /* managed by startResolution */ break;
    case 'battle': renderBattle(el); break;
    case 'relationships': renderRelationships(el); break;
    case 'mission-log': renderMissionLog(el); break;
    case 'service-record': renderServiceRecord(el); break;
    case 'requisitions': renderRequisitions(el); break;
  }
}

function renderFooter(): void {
  const el = document.getElementById('footer')!;
  if (screen.id === 'playing') {
    const s = screen as { id: 'playing'; beatNumber: number; revealed: boolean };
    if (!s.revealed) {
      el.innerHTML = '<span class="key-hint">[ANY KEY] Skip typewriter</span>';
    } else {
      el.innerHTML = '<span class="key-hint">[A] Choice A</span><span class="key-hint">[B] Choice B</span><span class="key-hint">[C] Choice C</span><span class="key-hint">[?] Toggle odds</span>';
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
  if (screen.id === 'generating' || screen.id === 'generating-next' || screen.id === 'generating-resolution' || screen.id === 'generating-battle' || screen.id === 'generating-aftermath') {
    el.innerHTML = '<span class="key-hint">Generating...</span>';
    return;
  }
  if (screen.id === 'battle') {
    el.innerHTML = '<span class="key-hint">[click] Play card/attack</span><span class="key-hint">[Enter] End turn</span><span class="key-hint">[Esc] Cancel target</span>';
    return;
  }
  el.innerHTML = `
    <span class="key-hint">[1] Dashboard</span>
    <span class="key-hint">[2] Assignments</span>
    <span class="key-hint">[3] Relationships</span>
    <span class="key-hint">[4] Mission Log</span>
    <span class="key-hint">[5] Service Record</span>
    <span class="key-hint">[6] Requisitions</span>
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
        <p style="margin-top:10px;color:#666;font-size:12px">[1] Dashboard &nbsp; [2] Assignments &nbsp; [3] Relationships &nbsp; [4] Mission Log &nbsp; [5] Service Record &nbsp; [6] Requisitions &nbsp; [B] Back</p>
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
  // Reset conversation history for this new assignment
  currentAssignmentHistory = [];

  pendingScene = fetch(API + '/api/generate-beat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      assignmentType: type,
      crewId,
      beatNumber: 1,
      history: [],
    }),
  })
    .then(async res => {
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const body = await res.json();
          if (body?.error) detail = body.error;
          if (body?.raw) detail += ` — raw: ${String(body.raw).slice(0, 120)}`;
        } catch { /* not json */ }
        throw new Error(detail);
      }
      return res.json();
    })
    .then(beat => {
      pendingSceneReady = beat;
      pendingScene = null;
      if (screen.id === 'assignments') renderAll();
    })
    .catch(err => {
      console.error('[startBackgroundGeneration] failed:', err);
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

  // Start the scenario — capture scenario dice + conversation history rolled by the server on beat 1
  currentScenarioType = type;
  currentScenarioDice = pendingSceneReady.scenarioDice ?? null;
  currentAssignmentHistory = pendingSceneReady.history ?? [];
  scenarioBeats = [];
  lastBeatOutcome = null;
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

  renderChoicesArea();
}

function renderChoicesArea(): void {
  if (!activeBeat || !crew) return;
  const choicesEl = document.getElementById('choices-area');
  if (!choicesEl) return;
  choicesEl.style.display = 'flex';
  const keys = ['A', 'B', 'C'];
  choicesEl.innerHTML = activeBeat.choices.map((c: Choice, i: number) => {
    const factors = factorBreakdown(crew!, c);
    const badge = badgeFor(factors.expectedMargin);
    const summary = factorSummary(factors);
    let oddsHtml: string;
    if (showNumericOdds) {
      const probs = bandProbabilities(crew!, c, 1500);
      const pct = (x: number) => `${Math.round(x * 100)}%`;
      const positive = probs.CRIT_SUCCESS + probs.SUCCESS;
      const partial = probs.PARTIAL;
      const silver = probs.SILVER_LINING;
      const negative = probs.FAILURE + probs.CRIT_FAILURE;
      oddsHtml = `<div class="choice-odds mono" style="font-size:11px;color:#aaa;margin-top:4px">
        Success <span style="color:${BAND_COLOR.SUCCESS}">${pct(positive)}</span> ·
        Partial <span style="color:${BAND_COLOR.PARTIAL}">${pct(partial)}</span> ·
        Silver <span style="color:${BAND_COLOR.SILVER_LINING}">${pct(silver)}</span> ·
        Fail <span style="color:${BAND_COLOR.FAILURE}">${pct(negative)}</span>
      </div>`;
    } else {
      oddsHtml = `<div class="choice-odds" style="font-size:11px;color:#999;margin-top:4px">${esc(summary)}</div>`;
    }
    return `
    <div class="choice-btn" data-choice="${i}">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span><span class="choice-key">[${keys[i]}]</span> ${esc(c.text)}</span>
        <span class="choice-badge mono" style="color:${BADGE_COLOR[badge] ?? '#aaa'};font-size:11px;white-space:nowrap;border:1px solid ${BADGE_COLOR[badge] ?? '#555'};padding:2px 6px;border-radius:10px">${badge}</span>
      </div>
      ${oddsHtml}
    </div>
  `;
  }).join('');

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

// ── Outcome banner ─────────────────────────────────

/**
 * Animate the dice roll in place of the choices. Shows the raw 1d20 roll first,
 * then slides in each modifier one at a time, then the final margin + band.
 * Ends leaving the band banner on screen (no dismiss required — the outcome
 * text will stream in right after).
 */
async function showDiceAnimation(
  roll: number,
  band: OutcomeBand,
  margin: number,
  factors: FactorBreakdown,
): Promise<void> {
  const choicesEl = document.getElementById('choices-area');
  if (!choicesEl) return;
  choicesEl.style.display = 'flex';

  // Build the modifier list — only the non-zero ones show
  const mods: Array<{ label: string; value: number }> = [];
  if (factors.skill.name) mods.push({ label: `${factors.skill.name} Lv ${factors.skill.level}`, value: factors.skill.bonus });
  if (factors.reputation.bonus !== 0) mods.push({ label: `${factors.reputation.lean} rep`, value: factors.reputation.bonus });
  if (factors.relationship.npcName && factors.relationship.bonus !== 0) {
    mods.push({ label: factors.relationship.npcName, value: factors.relationship.bonus });
  }
  if (factors.rank.bonus !== 0) mods.push({ label: factors.rank.rank, value: factors.rank.bonus });
  mods.push({ label: `${factors.difficulty.label.replace('_', ' ')} DC`, value: -factors.difficulty.dc });

  // Initial shell — roll bubble, empty mod list, empty margin
  choicesEl.innerHTML = `
    <div id="dice-box" style="padding:14px;border:2px solid var(--ltblue);border-radius:10px;background:#0a0a0a">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
        <div class="mono" style="font-size:13px;color:#888">ROLLING 1d20...</div>
        <div id="dice-roll" class="mono" style="font-size:22px;font-weight:700;color:var(--gold);min-width:40px;text-align:center">?</div>
      </div>
      <div id="dice-mods" style="display:flex;flex-direction:column;gap:3px;font-size:12px;color:#aaa"></div>
      <div id="dice-margin" class="mono" style="margin-top:10px;font-size:14px;color:#666;min-height:18px"></div>
      <div id="dice-band" style="margin-top:8px;min-height:26px"></div>
    </div>
  `;

  const rollEl = document.getElementById('dice-roll')!;
  const modsEl = document.getElementById('dice-mods')!;
  const marginEl = document.getElementById('dice-margin')!;
  const bandEl = document.getElementById('dice-band')!;

  // Spin the roll display briefly (values 1-20 to match 1d20 range)
  for (let i = 0; i < 8; i++) {
    rollEl.textContent = String(1 + Math.floor(Math.random() * 20));
    await sleep(50);
  }
  rollEl.textContent = String(roll);
  // Highlight natural 20 / natural 1 visually
  if (roll === 20) rollEl.style.color = BAND_COLOR.CRIT_SUCCESS;
  else if (roll === 1) rollEl.style.color = BAND_COLOR.CRIT_FAILURE;

  // Slide in each modifier
  for (const m of mods) {
    await sleep(180);
    const sign = m.value >= 0 ? '+' : '';
    const color = m.value > 0 ? '#7de27d' : m.value < 0 ? '#ff9e7d' : '#aaa';
    const row = document.createElement('div');
    row.innerHTML = `<span style="color:#aaa">${esc(m.label)}</span> <span class="mono" style="color:${color};font-weight:600">${sign}${m.value}</span>`;
    modsEl.appendChild(row);
  }

  // Reveal final margin
  await sleep(220);
  const marginStr = margin >= 0 ? `+${margin}` : `${margin}`;
  marginEl.innerHTML = `MARGIN: <span class="mono" style="color:var(--gold);font-weight:700;font-size:16px">${marginStr}</span>`;

  // Reveal band
  await sleep(280);
  bandEl.innerHTML = `<span style="display:inline-block;padding:4px 10px;border:2px solid ${BAND_COLOR[band]};border-radius:16px;color:${BAND_COLOR[band]};font-weight:700;font-size:13px">${BAND_LABEL[band]}</span>`;
  // Tint the box to match the band
  const box = document.getElementById('dice-box');
  if (box) box.style.borderColor = BAND_COLOR[band];

  // Small pause so the band registers before the outcome text starts streaming in
  await sleep(500);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Type the AI-generated outcome text below the dice box, then wait for Enter/click
 * before moving on.
 */
async function revealOutcomeText(
  band: OutcomeBand,
  margin: number,
  factors: FactorBreakdown,
  outcomeText: string,
): Promise<void> {
  const box = document.getElementById('dice-box');
  if (!box) return;

  // Append an outcome text region under the dice breakdown
  const textWrap = document.createElement('div');
  textWrap.style.cssText = 'margin-top:12px;padding-top:10px;border-top:1px solid #222;color:#ddd;font-size:14px;line-height:1.55;min-height:40px';
  textWrap.id = 'outcome-text';
  box.appendChild(textWrap);

  // Type the outcome text (skippable with any key)
  await typewrite(textWrap, outcomeText, 20);

  // Margin/factor footer
  const footer = document.createElement('div');
  footer.className = 'mono';
  footer.style.cssText = 'margin-top:10px;color:#666;font-size:11px';
  footer.textContent = `roll margin ${margin >= 0 ? '+' : ''}${margin} · ${factorSummary(factors)}`;
  box.appendChild(footer);

  const continueHint = document.createElement('div');
  continueHint.style.cssText = 'margin-top:8px;color:var(--amber);font-size:12px;font-weight:600';
  continueHint.textContent = 'Press [ENTER] or click to continue →';
  box.appendChild(continueHint);

  const footerEl = document.getElementById('footer');
  const prevFooter = footerEl?.innerHTML ?? '';
  if (footerEl) footerEl.innerHTML = '<span class="key-hint">[ENTER] Continue</span>';

  await new Promise<void>((resolve) => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') { cleanup(); resolve(); }
    };
    const onClick = () => { cleanup(); resolve(); };
    const cleanup = () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
  });

  if (footerEl) footerEl.innerHTML = prevFooter;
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
        rel = { npcId, npcName: prettyNpcName(npcId), respect: 0, trust: 0, friendship: 0 };
        crew.relationships.push(rel);
        summary.push(`Met ${rel.npcName}`);
      }
      const current = (rel as unknown as Record<string, number>)[field] || 0;
      (rel as unknown as Record<string, number>)[field] = Math.max(-10, Math.min(10, current + d));
      summary.push(`${rel.npcName}: ${field} ${d > 0 ? '+' : ''}${d}`);
      continue;
    }
  }

  return summary;
}

/**
 * Push one or more "Captain's log"-style entries to narrativeData.stardateLog
 * when a scenario wraps up. Covers completion, commendations/reprimands, and new
 * relationships. Caller is responsible for saving narrative data afterwards.
 */
function appendStardateLog(
  crewMember: CrewMember,
  assignmentType: string,
  consequences: string[],
  beats: Array<{ choiceText: string }>,
): void {
  if (!narrativeData) return;
  const sd = toStardate();
  const typeLabel = assignmentType.replace(/_/g, ' ').toLowerCase();
  const finalChoice = beats.length > 0 ? beats[beats.length - 1].choiceText : 'resolved the situation';

  const lines: string[] = [];
  lines.push(`Stardate ${sd}: Completed ${typeLabel}. ${crewMember.name} ${truncate(finalChoice, 100)}`);

  for (const c of consequences) {
    if (c === 'commendation') {
      lines.push(`Stardate ${sd}: ⭐ Commendation entered into ${crewMember.name}'s record.`);
    } else if (c === 'reprimand') {
      lines.push(`Stardate ${sd}: ⚠ Reprimand noted in ${crewMember.name}'s record.`);
    }
  }

  // Log first-time meetings — any relationship whose combined respect/trust/friendship
  // equals the delta in the consequences list (i.e., a fresh entry).
  const relIdsThisScene = new Set<string>();
  for (const c of consequences) {
    const m = c.match(/^rel_(.+?)_(respect|trust|friendship)([+-]\d+)$/);
    if (m) relIdsThisScene.add(m[1]);
  }
  for (const npcId of relIdsThisScene) {
    const rel = crewMember.relationships?.find(r => r.npcId === npcId);
    if (!rel) continue;
    // First-meeting heuristic: total interaction is small (|r|+|t|+|f| ≤ 2)
    const totalAbs = Math.abs(rel.respect) + Math.abs(rel.trust) + Math.abs(rel.friendship);
    if (totalAbs <= 2) {
      lines.push(`Stardate ${sd}: First contact noted — ${rel.npcName}.`);
    }
  }

  narrativeData.stardateLog.push(...lines);
  // Keep the log manageable
  if (narrativeData.stardateLog.length > 500) {
    narrativeData.stardateLog = narrativeData.stardateLog.slice(-500);
  }
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1).trimEnd() + '…';
}

async function makeBeatChoice(choiceIndex: number): Promise<void> {
  if (!activeBeat || !crew || !narrativeData) return;
  const choice: Choice = activeBeat.choices[choiceIndex];
  if (!choice) return;

  // Local roll — computes band + margin + factor breakdown. Pure math, no AI yet.
  const { band, margin, factors, roll } = rollChoice(crew, choice);
  lastBeatOutcome = { choiceId: choice.id, choiceText: choice.text, band };

  // Show the visible dice animation (reveals roll + modifiers + band)
  await showDiceAnimation(roll, band, margin, factors);

  // Ask the AI to narrate the outcome, with the full running conversation history
  const currentBeat = (screen as any).beatNumber || scenarioBeats.length + 1;
  let outcomeText = '';
  let outcomeConsequences: string[] = [];
  try {
    const res = await fetch(API + '/api/generate-outcome', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assignmentType: currentScenarioType,
        crewId,
        scenarioDice: currentScenarioDice,
        history: currentAssignmentHistory,
        choiceId: choice.id,
        choiceText: choice.text,
        band,
        margin,
        roll,
        factors,
      }),
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const b = await res.json();
        if (b?.error) detail = b.error;
      } catch { /* not json */ }
      throw new Error(detail);
    }
    const data = await res.json();
    outcomeText = data.text ?? '';
    outcomeConsequences = data.consequences ?? [];
    currentAssignmentHistory = data.history ?? currentAssignmentHistory;
  } catch (err: any) {
    console.error('[generate-outcome] failed:', err);
    // Fallback to the pre-generated branch if the AI call fails, so the game doesn't stall.
    const branch = branchFor(choice, band);
    outcomeText = branch.text;
    outcomeConsequences = branch.consequences;
  }

  // Reveal the AI-written outcome prose
  await revealOutcomeText(band, margin, factors, outcomeText);

  // Record this beat with the consequences that were actually applied
  scenarioBeats.push({
    narrative: activeBeat.narrative,
    choiceText: choice.text,
    tags: choice.tags,
    consequences: outcomeConsequences,
    outcomeBand: band,
  });

  // Apply consequences to crew
  applyConsequences(crew, outcomeConsequences);

  // Track tags in narrative recent
  narrativeData.recentChoiceTags.push(...choice.tags);
  if (narrativeData.recentChoiceTags.length > 20) {
    narrativeData.recentChoiceTags = narrativeData.recentChoiceTags.slice(-20);
  }
  await Promise.all([saveCrewData(), saveNarrativeData()]);

  if (currentBeat < 3) {
    // Generate next beat — replay the running conversation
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
          scenarioDice: currentScenarioDice,
          history: currentAssignmentHistory,
        }),
      });
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const body = await res.json();
          if (body?.error) detail = body.error;
          if (body?.raw) detail += ` — raw: ${String(body.raw).slice(0, 120)}`;
        } catch { /* not json */ }
        throw new Error(detail);
      }
      const beat = await res.json();
      activeBeat = beat;
      currentAssignmentHistory = beat.history ?? currentAssignmentHistory;
      startPlayingBeat(currentBeat + 1);
    } catch (e: any) {
      console.error('[generate-next] failed:', e);
      alert(`Failed to generate next beat: ${e?.message ?? e}. Returning to assignments.`);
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
          scenarioDice: currentScenarioDice,
          history: currentAssignmentHistory,
        }),
      });
      if (!res.ok) throw new Error('Resolution generation failed');
      const data = await res.json();
      resolutionText = data.narrative;
      currentAssignmentHistory = data.history ?? currentAssignmentHistory;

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

      appendStardateLog(crew, currentScenarioType, cumulativeConsequences, scenarioBeats);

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

  // Map -10..+10 → 0..100%. Zero sits at 50% (center), max positive fills the bar.
  const pct = (v: number) => Math.min(Math.max((v + 10) * 5, 0), 100);
  const fmt = (v: number) => (v > 0 ? `+${v}` : `${v}`);
  const rows = crew.relationships.map(r => `
    <div class="rel-row">
      <span class="rel-name">${esc(r.npcName)}</span>
      <div class="rel-bars">
        <div class="rel-mini-bar" title="Respect ${fmt(r.respect)}"><div class="rel-mini-fill fill-respect" style="width:${pct(r.respect)}%"></div></div>
        <div class="rel-mini-bar" title="Trust ${fmt(r.trust)}"><div class="rel-mini-fill fill-trust" style="width:${pct(r.trust)}%"></div></div>
        <div class="rel-mini-bar" title="Friendship ${fmt(r.friendship)}"><div class="rel-mini-fill fill-friendship" style="width:${pct(r.friendship)}%"></div></div>
      </div>
      <span class="rel-nums mono">${fmt(r.respect)}·${fmt(r.trust)}·${fmt(r.friendship)}</span>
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

// ── Requisitions ────────────────────────────────────

const RARITY_DC: Record<string, number> = {
  common: 40, rare: 100, epic: 250, legendary: 600,
};

const RARITY_COLOR: Record<string, string> = {
  common: '#bbb',
  rare: '#7bc6ff',
  epic: '#d0a9ff',
  legendary: '#ffd94a',
};

const RARITY_ORDER_SHOP = ['common', 'rare', 'epic', 'legendary'] as const;

function copyCapForRarity(r: string): number {
  return r === 'legendary' ? 1 : 2;
}

function ownedCount(crewMember: CrewMember, cardId: string): number {
  return (crewMember.ownedCards ?? {})[cardId] ?? 0;
}

function renderRequisitions(el: HTMLElement): void {
  if (!crew) return;

  if (!shopCardCache) {
    el.innerHTML = `<div class="panel"><div class="panel-head">Requisitions</div><div class="panel-body"><div class="empty">LOADING CATALOG…</div></div></div>`;
    loadShopCards().then(() => {
      if (screen.id === 'requisitions') renderAll();
    });
    return;
  }

  const cards = shopCardCache;
  const totalUnique = cards.length;
  const ownedUnique = cards.filter(c => ownedCount(crew!, c.id) > 0).length;

  const sections = RARITY_ORDER_SHOP.map(rarity => {
    const inRarity = cards.filter(c => c.rarity === rarity);
    if (inRarity.length === 0) return '';
    const tiles = inRarity.map(card => renderShopTile(card)).join('');
    return `
      <div style="margin-top:14px">
        <div class="detail-label" style="color:${RARITY_COLOR[rarity]};font-size:11px;letter-spacing:1px">
          ${rarity.toUpperCase()} (${RARITY_DC[rarity]} DC)
        </div>
        <div class="shop-grid">${tiles}</div>
      </div>`;
  }).join('');

  const ackBanner = recentAcquisitions.length > 0
    ? `<div style="padding:6px 8px;background:#0d1f0d;border:1px solid #2a4d2a;border-radius:6px;margin-bottom:10px;font-size:11px;color:#7de27d">
         ${recentAcquisitions.map(a => `<div>✓ ${esc(a)}</div>`).join('')}
       </div>`
    : '';

  el.innerHTML = `
    <div class="panel" style="border-color:var(--amber)">
      <div class="panel-head" style="background:var(--amber);color:#000">Requisitions — Starfleet Tactical</div>
      <div class="panel-body">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div class="mono" style="color:var(--amber)">Credits: ${crew.dutyCredits} DC</div>
          <div class="mono" style="color:#aaa">Collection: ${ownedUnique}/${totalUnique} unique</div>
        </div>
        ${ackBanner}
        ${sections}
      </div>
    </div>
  `;

  wireShopInteractions();
}

async function loadShopCards(): Promise<CCGCard[]> {
  if (shopCardCache) return shopCardCache;
  const res = await fetch('/api/cards-meta');
  if (!res.ok) return [];
  const data = await res.json() as { cards: CCGCard[] };
  shopCardCache = data.cards.filter(c => c.purchasable);
  return shopCardCache!;
}

function renderShopTile(card: CCGCard): string {
  if (!crew) return '';
  const owned = ownedCount(crew, card.id);
  const cap = copyCapForRarity(card.rarity);
  const price = card.purchasePrice ?? 0;
  const canAfford = crew.dutyCredits >= price;
  const atCap = owned >= cap;
  const showConfirm = pendingPurchaseCardId === card.id;

  const rarityColor = RARITY_COLOR[card.rarity] ?? '#bbb';
  const typeIcon = card.type === 'minion' ? '🧍' : card.type === 'spell' ? '✨' : '⚔️';
  const stats = card.type === 'minion'
    ? `<span class="mono" style="color:#ff9e7d">⚔${card.attack ?? 0}</span> <span class="mono" style="color:#7de27d">♥${card.health ?? 0}</span>`
    : '';

  let bottom: string;
  if (showConfirm) {
    bottom = `
      <div style="font-size:11px;color:var(--amber)">Buy for ${price} DC?</div>
      <div style="display:flex;gap:6px;margin-top:4px">
        <button class="shop-confirm-btn" data-card-id="${card.id}" style="flex:1;background:var(--amber);color:#000;border:none;padding:4px;border-radius:4px;cursor:pointer;font-weight:700">[Y] CONFIRM</button>
        <button class="shop-cancel-btn" style="flex:1;background:#333;color:#ddd;border:none;padding:4px;border-radius:4px;cursor:pointer">[Esc] CANCEL</button>
      </div>`;
  } else if (atCap && card.rarity === 'legendary') {
    bottom = `<div class="mono" style="color:var(--amber);font-size:11px">OWNED ✓</div>`;
  } else if (atCap) {
    bottom = `<div class="mono" style="color:var(--amber);font-size:11px">Owned ${owned}/${cap}</div>`;
  } else if (!canAfford) {
    bottom = `<div class="mono" style="color:#888;font-size:10px">${owned > 0 ? `Owned ${owned}/${cap} · ` : ''}<span style="color:#c44">${price} DC (need ${price - crew.dutyCredits} more)</span></div>`;
  } else {
    bottom = `
      <div class="mono" style="color:#aaa;font-size:10px">${owned > 0 ? `Owned ${owned}/${cap}` : ''}</div>
      <button class="shop-buy-btn" data-card-id="${card.id}" style="margin-top:4px;width:100%;background:#0a0a0a;color:var(--amber);border:1px solid var(--amber);padding:4px;border-radius:4px;cursor:pointer;font-size:11px;font-weight:700">Buy ${price} DC</button>`;
  }

  return `
    <div class="shop-tile" data-card-id="${card.id}" style="border:2px solid ${rarityColor};background:#0a0a0a;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:4px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span class="mono" style="color:var(--ltblue);font-weight:700">${card.cost}🔹</span>
        <span>${typeIcon}</span>
      </div>
      <div class="mono" style="color:${rarityColor};font-weight:700;font-size:12px">${esc(card.name)}</div>
      <div>${stats}</div>
      <div style="font-size:10px;color:#aaa;line-height:1.25;flex:1">${esc(card.text ?? '')}</div>
      ${bottom}
    </div>`;
}

function wireShopInteractions(): void {
  document.querySelectorAll('.shop-buy-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = (btn as HTMLElement).dataset.cardId!;
      pendingPurchaseCardId = id;
      renderAll();
    });
  });
  document.querySelectorAll('.shop-confirm-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = (btn as HTMLElement).dataset.cardId!;
      await confirmShopPurchase(id);
    });
  });
  document.querySelectorAll('.shop-cancel-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      pendingPurchaseCardId = null;
      renderAll();
    });
  });
}

async function confirmShopPurchase(cardId: string): Promise<void> {
  if (!crew || !shopCardCache) {
    pendingPurchaseCardId = null;
    renderAll();
    return;
  }
  const card = shopCardCache.find(c => c.id === cardId);
  if (!card) {
    pendingPurchaseCardId = null;
    renderAll();
    return;
  }

  const owned = (crew.ownedCards ?? {})[card.id] ?? 0;
  const cap = copyCapForRarity(card.rarity);
  const price = card.purchasePrice ?? 0;

  // Guard: mirrors server-side canBuy checks
  if (!card.purchasable || owned >= cap || crew.dutyCredits < price) {
    pendingPurchaseCardId = null;
    renderAll();
    return;
  }

  // Apply purchase
  if (!crew.ownedCards) crew.ownedCards = {};
  crew.dutyCredits -= price;
  crew.ownedCards[card.id] = owned + 1;

  // Persist via existing crew save endpoint
  await saveCrewData();

  // Acquisition log: keep the last 3
  recentAcquisitions.unshift(`Acquired ${card.name}.`);
  if (recentAcquisitions.length > 3) recentAcquisitions.length = 3;

  pendingPurchaseCardId = null;
  renderAll();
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
      if (key === '?' || (e.shiftKey && key === '/')) {
        showNumericOdds = !showNumericOdds;
        renderChoicesArea();
        return;
      }
      if (key === 'a') { makeBeatChoice(0); return; }
      if (key === 'b') { makeBeatChoice(1); return; }
      if (key === 'c') { makeBeatChoice(2); return; }
    }
    // Skip typewriter is handled by the typewrite function's own listener
    return;
  }

  // In battle screen
  if (screen.id === 'battle') {
    if (key === 'escape') {
      selectedCardIndex = null;
      selectedMinionId = null;
      pickingHeroPower = false;
      renderAll();
      return;
    }
    if (key === 'enter' && matchState && matchState.turn === 'player' && !battleBusy) {
      doBattleAction({ type: 'end_turn' });
      return;
    }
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
      currentAssignmentHistory = [];
      lastBeatOutcome = null;
      resolutionText = '';
      // Battle-specific cleanup (safe if not in a battle)
      matchState = null;
      selectedCardIndex = null;
      selectedMinionId = null;
      pickingHeroPower = false;
      battleBusy = false;
      battleFinalOutcome = null;
      battleAftermathText = '';
      screen = { id: 'assignments' };
      renderAll();
    }
    return;
  }

  // Requisitions screen — confirm/cancel pending purchase
  if (screen.id === 'requisitions') {
    if (pendingPurchaseCardId) {
      const k = e.key.toLowerCase();
      if (k === 'y' || k === 'enter') {
        void confirmShopPurchase(pendingPurchaseCardId);
        return;
      }
      if (k === 'escape') {
        pendingPurchaseCardId = null;
        renderAll();
        return;
      }
    }
    // fall through to normal nav keys (1-6, B)
  }

  // Navigation
  if (key === '1') { screen = { id: 'dashboard' }; renderAll(); return; }
  if (key === '2') { screen = { id: 'assignments' }; renderAll(); return; }
  if (key === '3') { screen = { id: 'relationships' }; renderAll(); return; }
  if (key === '4') { screen = { id: 'mission-log' }; renderAll(); return; }
  if (key === '5') { screen = { id: 'service-record' }; renderAll(); return; }
  if (key === '6') { screen = { id: 'requisitions' }; renderAll(); return; }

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
      if (type === 'SPACE_BATTLE') {
        console.log('[keydown] → startBattle(', type, ')');
        startBattle();
        return;
      }
      console.log('[keydown] → startBackgroundGeneration(', type, ')');
      startBackgroundGeneration(type);
      return;
    }
    console.log('[keydown] no match in assignments handler');
    return;
  }
  console.log('[keydown] fell through all handlers');
}

// ── Battle flow (Feature 5: CCG) ─────────────────────

async function startBattle(): Promise<void> {
  if (!crew) return;
  const cost = ASSIGNMENT_COSTS.SPACE_BATTLE;
  if (crew.dutyCredits < cost) return;

  // Deduct credits up front
  crew.dutyCredits -= cost;
  await saveCrewData();
  renderSidebar();

  screen = { id: 'generating-battle' };
  renderAll();

  try {
    const res = await fetch(API + '/api/battle/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ crewId }),
    });
    if (!res.ok) throw new Error(`Battle start failed: ${res.status}`);
    const data = await res.json();
    matchState = data.state;
    selectedCardIndex = null;
    selectedMinionId = null;
    pickingHeroPower = false;
    battleBusy = false;
    battleFinalOutcome = null;
    battleAftermathText = '';
    screen = { id: 'battle' };
    renderAll();
  } catch (err: any) {
    console.error('[startBattle] error:', err);
    alert('Failed to start battle: ' + (err?.message ?? err));
    if (crew) { crew.dutyCredits += cost; await saveCrewData(); renderSidebar(); }
    screen = { id: 'assignments' };
    renderAll();
  }
}

// ── Battle UI ────────────────────────────────────────

function renderBattle(el: HTMLElement): void {
  if (!matchState || !crew) {
    el.innerHTML = '<div class="panel"><div class="panel-head">Battle</div><div class="panel-body"><div class="empty">NO BATTLE ACTIVE</div></div></div>';
    return;
  }
  const m = matchState;
  const isPlayerTurn = m.turn === 'player' && m.status === 'in_progress';
  const targetMode = selectedCardIndex !== null || selectedMinionId !== null || pickingHeroPower;

  // Hero/hull bar helper
  const hpBar = (cur: number, max: number, color: string) => {
    const pct = Math.max(0, Math.min(100, Math.round((cur / max) * 100)));
    return `<div class="rep-bar" style="width:120px;height:10px;border-color:${color}"><div class="rep-fill" style="width:${pct}%;background:${color}"></div></div>`;
  };

  // Hero header (top = enemy, bottom = player)
  const heroHeader = (side: 'enemy' | 'player') => {
    const s = side === 'player' ? m.player : m.enemy;
    const isTurn = m.turn === side;
    const color = side === 'enemy' ? '#ff6b6b' : '#7de27d';
    const clickable = (side === 'enemy' && targetMode) || (side === 'player' && pickingHeroPower && s.heroPower.targeted);
    const heroTargetId = side === 'player' ? 'player_hero' : 'enemy_hero';
    return `
      <div class="hero-row" data-hero-target="${heroTargetId}" style="display:flex;align-items:center;gap:10px;padding:8px;background:#0a0a0a;border:2px solid ${isTurn ? 'var(--gold)' : '#222'};border-radius:8px;${clickable ? 'cursor:pointer;outline:2px dashed var(--amber)' : ''}">
        <div class="mono" style="min-width:180px;font-weight:700;color:${color}">${esc(s.heroName)}${side === 'enemy' ? ` <span style="color:#888;font-size:11px">(${esc(m.enemyArchetype)})</span>` : ''}</div>
        ${hpBar(s.hull, s.hullMax, color)}
        <span class="mono" style="color:${color};min-width:60px">${s.hull}/${s.hullMax}${s.armor > 0 ? ` +${s.armor}🛡` : ''}</span>
        <span class="mono" style="color:var(--ltblue);min-width:80px">Mana ${s.mana}/${s.maxMana}</span>
        ${s.weapon ? `<span class="mono" style="color:var(--amber);font-size:11px">⚔${s.weapon.attack}/${s.weapon.durability}</span>` : ''}
        <span class="mono" style="color:#888;font-size:11px">Hand ${s.hand.length} · Deck ${s.deck.length}</span>
      </div>`;
  };

  // Minion on the board
  const minionCard = (mm: BoardMinion, side: 'player' | 'enemy') => {
    const isAttackable =
      (side === 'enemy' && targetMode) ||
      (side === 'player' && isPlayerTurn && !battleBusy && !targetMode && canMinionAttack(mm));
    const isSelected = selectedMinionId === mm.instanceId;
    const bgColor = mm.keywords.includes('intercept') ? '#1a1200' : '#0a0a0a';
    const border = isSelected ? 'var(--gold)' : mm.keywords.includes('shielded') && !mm.shieldedUsed ? '#ffd94a' : (side === 'player' ? 'var(--ltblue)' : '#ff6b6b');
    const kwIcons = mm.keywords.map(k => {
      if (k === 'intercept') return '🛡️';
      if (k === 'shielded') return mm.shieldedUsed ? '' : '✨';
      if (k === 'rapid_deploy') return '⚡';
      return '';
    }).filter(Boolean).join('');
    return `
      <div class="minion-card" data-minion-id="${mm.instanceId}" data-side="${side}"
        style="display:flex;flex-direction:column;align-items:center;min-width:100px;padding:6px;border:2px solid ${border};border-radius:8px;background:${bgColor};${isAttackable ? 'cursor:pointer' : ''};${mm.summoningSick && side === 'player' ? 'opacity:0.6' : ''}">
        <div class="mono" style="font-size:11px;color:#ddd;font-weight:700;text-align:center;line-height:1.1;max-width:95px;overflow:hidden">${esc(mm.name)}${kwIcons ? ' ' + kwIcons : ''}</div>
        <div style="display:flex;gap:10px;margin-top:4px">
          <span class="mono" style="color:#ff9e7d;font-weight:700">⚔${mm.attack}</span>
          <span class="mono" style="color:${mm.health === mm.healthMax ? '#7de27d' : '#ffd94a'};font-weight:700">♥${mm.health}</span>
        </div>
      </div>`;
  };

  const enemyBoard = m.enemy.board.length > 0
    ? `<div class="board-row" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;padding:10px">${m.enemy.board.map(mm => minionCard(mm, 'enemy')).join('')}</div>`
    : `<div style="text-align:center;padding:14px;color:#555;font-size:11px">(no enemy minions)</div>`;

  const playerBoard = m.player.board.length > 0
    ? `<div class="board-row" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;padding:10px">${m.player.board.map(mm => minionCard(mm, 'player')).join('')}</div>`
    : `<div style="text-align:center;padding:14px;color:#555;font-size:11px">(your board is empty)</div>`;

  // Hand
  const handCards = m.player.hand.map((card, i) => {
    const canAfford = card.cost <= m.player.mana;
    const selected = selectedCardIndex === i;
    const disabled = !isPlayerTurn || battleBusy || !canAfford;
    const cardColor = card.rarity === 'legendary' ? '#ffd94a' : card.rarity === 'epic' ? '#d0a9ff' : card.rarity === 'rare' ? '#7bc6ff' : '#ddd';
    const typeIcon = card.type === 'minion' ? '🧍' : card.type === 'spell' ? '✨' : '⚔️';
    const statsLine = card.type === 'minion'
      ? `<span class="mono" style="color:#ff9e7d">⚔${card.attack ?? 0}</span> <span class="mono" style="color:#7de27d">♥${card.health ?? 0}</span>`
      : card.type === 'weapon'
        ? `<span class="mono" style="color:var(--amber)">⚔${card.weaponAttack}/${card.weaponDurability}</span>`
        : '';
    return `
      <div class="hand-card" data-card-index="${i}"
        style="display:flex;flex-direction:column;min-width:140px;max-width:160px;padding:8px;border:2px solid ${selected ? 'var(--gold)' : (canAfford ? cardColor : '#444')};border-radius:8px;background:#0a0a0a;${disabled ? 'opacity:0.55' : 'cursor:pointer'}">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="mono" style="color:var(--ltblue);font-weight:700">${card.cost}🔹</span>
          <span>${typeIcon}</span>
        </div>
        <div class="mono" style="font-size:12px;color:${cardColor};font-weight:700;margin-top:2px">${esc(card.name)}</div>
        <div style="margin-top:2px">${statsLine}</div>
        <div style="font-size:10px;color:#aaa;margin-top:4px;line-height:1.25">${esc(card.text)}</div>
        ${card.skillCheck ? `<div class="mono" style="font-size:9px;color:#ffd94a;margin-top:3px">🎲 ${esc(card.skillCheck.skill)} · ${esc(card.skillCheck.dc)}</div>` : ''}
      </div>`;
  }).join('');

  // Hero power button
  const hp = m.player.heroPower;
  const hpDisabled = !isPlayerTurn || battleBusy || m.player.heroPowerUsedThisTurn || m.player.mana < hp.cost;
  const heroPowerBtn = `
    <div id="hero-power-btn" style="display:flex;flex-direction:column;padding:6px 10px;border:2px solid ${pickingHeroPower ? 'var(--gold)' : (hpDisabled ? '#444' : 'var(--purple)')};border-radius:8px;background:#0a0a0a;${hpDisabled ? 'opacity:0.55' : 'cursor:pointer'};min-width:140px">
      <div style="display:flex;justify-content:space-between"><span class="mono" style="color:var(--ltblue);font-weight:700">${hp.cost}🔹</span><span style="font-size:11px;color:var(--purple)">HERO POWER</span></div>
      <div class="mono" style="color:var(--purple);font-weight:700;font-size:13px">${esc(hp.name)}</div>
      <div style="font-size:10px;color:#aaa;margin-top:2px">${esc(hp.text)}</div>
    </div>`;

  const endTurnBtn = `<div id="end-turn-btn" style="padding:12px 18px;background:${isPlayerTurn && !battleBusy ? 'var(--gold)' : '#333'};color:${isPlayerTurn && !battleBusy ? '#000' : '#666'};border-radius:8px;cursor:${isPlayerTurn && !battleBusy ? 'pointer' : 'not-allowed'};font-weight:700;text-align:center;min-width:120px">${isPlayerTurn ? (battleBusy ? 'WAITING...' : 'END TURN ⏎') : 'ENEMY TURN…'}</div>`;

  const cancelTargetBtn = targetMode ? `<div id="cancel-target-btn" style="padding:8px 14px;background:#333;color:#ddd;border-radius:8px;cursor:pointer;font-size:12px">Cancel target (Esc)</div>` : '';

  const targetHint = targetMode ? `<div style="color:var(--amber);font-size:12px;padding:4px 8px">🎯 Click a valid target (minion or hero) — or press Esc to cancel</div>` : '';

  // Recent log (last 6 entries)
  const recentLog = m.log.slice(-6).map(e => `
    <div style="font-size:11px;color:${e.side === 'player' ? '#7de27d' : e.side === 'enemy' ? '#ff9e7d' : '#888'};padding:2px 0">
      T${e.turn} · ${esc(e.text)}
    </div>`).join('');

  el.innerHTML = `
    <div class="panel" style="border-color:#ff6b6b">
      <div class="panel-head" style="background:#ff6b6b;color:#000">⚠ RED ALERT — Turn ${m.turnNumber} · ${isPlayerTurn ? 'YOUR MOVE' : 'ENEMY MOVE'}</div>
      <div class="panel-body" style="padding:0">
        <div style="padding:10px">${heroHeader('enemy')}</div>
        <div style="background:#050505">${enemyBoard}</div>
        <div style="border-top:2px solid #222;border-bottom:2px solid #222;background:#000;padding:4px;text-align:center">
          ${targetHint}${!targetMode ? '<div style="color:#444;font-size:10px">— midline —</div>' : ''}
        </div>
        <div style="background:#050505">${playerBoard}</div>
        <div style="padding:10px">${heroHeader('player')}</div>
        <div style="padding:10px;border-top:1px solid #222;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          ${heroPowerBtn}
          ${endTurnBtn}
          ${cancelTargetBtn}
        </div>
        <div style="padding:10px;display:flex;gap:8px;overflow-x:auto">
          ${handCards || '<div style="color:#555;font-size:11px;padding:14px">(hand empty)</div>'}
        </div>
      </div>
    </div>

    <div class="panel" style="margin-top:8px;border-color:#333">
      <div class="panel-head" style="background:#222;color:#aaa;font-size:11px">BATTLE LOG</div>
      <div class="panel-body" style="padding:6px 10px;max-height:120px;overflow-y:auto">${recentLog}</div>
    </div>
  `;

  // Wire up interactions
  wireBattleInteractions();
}

function canMinionAttack(m: BoardMinion): boolean {
  if (m.attacksThisTurn >= 1) return false;
  if (m.attack <= 0) return false;
  if (m.summoningSick && !m.keywords.includes('rapid_deploy')) return false;
  return true;
}

function wireBattleInteractions(): void {
  // Card clicks in hand
  document.querySelectorAll('.hand-card').forEach((el) => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!matchState || battleBusy || matchState.turn !== 'player') return;
      const idx = parseInt((el as HTMLElement).dataset.cardIndex!);
      const card = matchState.player.hand[idx];
      if (!card) return;
      if (card.cost > matchState.player.mana) return;

      if (cardNeedsTarget(card)) {
        // Enter target-picking mode
        selectedCardIndex = idx;
        selectedMinionId = null;
        pickingHeroPower = false;
        renderAll();
      } else {
        selectedCardIndex = idx;
        await doBattleAction({ type: 'play_card', cardIndex: idx });
        selectedCardIndex = null;
      }
    });
  });

  // Minion clicks (friendly = select as attacker; enemy = target)
  document.querySelectorAll('.minion-card').forEach((el) => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!matchState || battleBusy) return;
      const side = (el as HTMLElement).dataset.side as 'player' | 'enemy';
      const id = (el as HTMLElement).dataset.minionId!;

      // If a card is selected waiting for a target
      if (selectedCardIndex !== null) {
        await doBattleAction({ type: 'play_card', cardIndex: selectedCardIndex, target: id });
        selectedCardIndex = null;
        return;
      }
      // If hero power is picking target
      if (pickingHeroPower) {
        await doBattleAction({ type: 'hero_power', target: id });
        pickingHeroPower = false;
        return;
      }
      // If a minion is selected waiting for an attack target
      if (selectedMinionId) {
        if (side === 'enemy') {
          await doBattleAction({ type: 'attack', attackerId: selectedMinionId, targetId: id });
          selectedMinionId = null;
        }
        return;
      }
      // Otherwise, selecting a friendly minion as an attacker
      if (side === 'player' && matchState.turn === 'player') {
        const mm = matchState.player.board.find((x) => x.instanceId === id);
        if (mm && canMinionAttack(mm)) {
          selectedMinionId = id;
          renderAll();
        }
      }
    });
  });

  // Hero portraits (as targets during target-mode, or as attack target on own hero for heal hero-powers)
  document.querySelectorAll('.hero-row').forEach((el) => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!matchState || battleBusy) return;
      const heroTargetId = (el as HTMLElement).dataset.heroTarget!;
      // During target-picking
      if (selectedCardIndex !== null) {
        await doBattleAction({ type: 'play_card', cardIndex: selectedCardIndex, target: heroTargetId });
        selectedCardIndex = null;
        return;
      }
      if (pickingHeroPower) {
        await doBattleAction({ type: 'hero_power', target: heroTargetId });
        pickingHeroPower = false;
        return;
      }
      if (selectedMinionId && heroTargetId === 'enemy_hero') {
        await doBattleAction({ type: 'attack', attackerId: selectedMinionId, targetId: 'hero' });
        selectedMinionId = null;
      }
    });
  });

  // Hero power button
  const hpEl = document.getElementById('hero-power-btn');
  if (hpEl) {
    hpEl.addEventListener('click', async () => {
      if (!matchState || battleBusy || matchState.turn !== 'player') return;
      const hp = matchState.player.heroPower;
      if (matchState.player.heroPowerUsedThisTurn) return;
      if (matchState.player.mana < hp.cost) return;
      if (hp.targeted) {
        pickingHeroPower = true;
        selectedCardIndex = null;
        selectedMinionId = null;
        renderAll();
      } else {
        await doBattleAction({ type: 'hero_power' });
      }
    });
  }

  // End turn
  const etEl = document.getElementById('end-turn-btn');
  if (etEl) {
    etEl.addEventListener('click', async () => {
      if (!matchState || battleBusy || matchState.turn !== 'player') return;
      await doBattleAction({ type: 'end_turn' });
    });
  }

  // Cancel target
  const cancelEl = document.getElementById('cancel-target-btn');
  if (cancelEl) {
    cancelEl.addEventListener('click', () => {
      selectedCardIndex = null;
      selectedMinionId = null;
      pickingHeroPower = false;
      renderAll();
    });
  }
}

function cardNeedsTarget(card: CCGCard): boolean {
  if (card.targeted) return true;
  const anyNeedTarget = (e: AbilityEffect | undefined): boolean => {
    if (!e) return false;
    if (e.kind === 'compound') return (e.effects as AbilityEffect[]).some(anyNeedTarget);
    if (e.kind === 'damage') return e.target === 'chosen_minion' || e.target === 'any_minion';
    if (e.kind === 'heal') return e.target === 'chosen_minion' || e.target === 'friendly_minion';
    if (e.kind === 'buff') return e.target === 'friendly_minion';
    if (e.kind === 'destroy') return e.target === 'chosen_minion';
    return false;
  };
  if (card.skillCheck) {
    for (const effect of Object.values(card.skillCheck.outcomes)) if (anyNeedTarget(effect)) return true;
  }
  if (card.protocol && card.protocol.kind !== 'buff') {
    if (anyNeedTarget(card.protocol)) return true;
  }
  if (card.protocol && card.protocol.kind === 'buff' && card.protocol.target === 'friendly_minion') return true;
  if (card.spell && anyNeedTarget(card.spell)) return true;
  return false;
}

interface BattleActionInput {
  type: 'play_card' | 'attack' | 'hero_power' | 'end_turn';
  cardIndex?: number;
  target?: string;
  attackerId?: string;
  targetId?: string;
}

async function doBattleAction(action: BattleActionInput): Promise<void> {
  if (!matchState || !crew || battleBusy) return;
  battleBusy = true;
  renderAll();

  try {
    const res = await fetch(API + '/api/battle/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ crewId, state: matchState, action }),
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const b = await res.json();
        if (b?.error) detail = b.error;
      } catch { /* noop */ }
      throw new Error(detail);
    }
    const data = await res.json();
    matchState = data.state;
    battleBusy = false;

    // Apply any mid-battle consequences from the result (Skill Check cards can emit rep/skill deltas)
    // For simplicity, we re-apply all CONSEQUENCES-tagged log entries since last action
    // (Feature 5 v1: we only apply consequences at match end — skill check cards won't pollute crew.)

    renderAll();

    // If match is over, transition to aftermath
    if (matchState && matchState.status !== 'in_progress') {
      await finishBattle();
    }
  } catch (err: any) {
    console.error('[doBattleAction] failed:', err);
    battleBusy = false;
    alert(`Action failed: ${err?.message ?? err}`);
    renderAll();
  }
}

async function finishBattle(): Promise<void> {
  if (!matchState || !crew || !narrativeData) return;

  // Compute final outcome (client-side mirror of server computeOutcome for simplicity)
  const status = matchState.status;
  let evalDelta = 0;
  const consequences: string[] = [];
  let summary = '';
  if (status === 'victory') {
    const remaining = (matchState.player.hull + matchState.player.armor) / matchState.player.hullMax;
    evalDelta = Math.round(5 + remaining * 10);
    if (remaining >= 0.5) consequences.push('commendation');
    consequences.push('bold+1');
    summary = `Victory vs ${matchState.enemyArchetype}. Hull ${matchState.player.hull}/${matchState.player.hullMax}, turn ${matchState.turnNumber}.`;
  } else if (status === 'defeat') {
    evalDelta = -8;
    consequences.push('reprimand', 'cautious-1');
    summary = `Defeat vs ${matchState.enemyArchetype}. Turn ${matchState.turnNumber}.`;
  } else {
    evalDelta = 2;
    consequences.push('cautious+1');
    summary = `Disengaged vs ${matchState.enemyArchetype}.`;
  }
  battleFinalOutcome = { status: status as any, evalDelta, consequences, summary };

  crew.evaluationScore = Math.max(0, Math.min(100, crew.evaluationScore + evalDelta));
  applyConsequences(crew, consequences);
  crew.assignmentsCompleted = (crew.assignmentsCompleted ?? 0) + 1;

  screen = { id: 'generating-aftermath' };
  renderAll();

  try {
    const res = await fetch(API + '/api/battle/aftermath', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ crewId, state: matchState, outcome: battleFinalOutcome }),
    });
    const data = await res.json();
    battleAftermathText = data.narrative ?? '';
  } catch (err) {
    console.error('[finishBattle] aftermath error', err);
    battleAftermathText = `The engagement ends. ${crew.name} reports to the debrief.`;
  }

  const statusLabel = { victory: 'Victory', defeat: 'Defeated', draw: 'Draw', in_progress: 'Inconclusive' }[status];
  narrativeData.completedAssignments.push({
    type: 'SPACE_BATTLE',
    choiceMade: `${statusLabel} vs ${matchState.enemyArchetype}`,
    tags: [status, matchState.player.department],
    consequences,
    timestamp: Date.now(),
  });
  narrativeData.stardateLog.push(`Stardate ${toStardate()} — ${statusLabel} vs ${matchState.enemyArchetype}. ${summary}`);

  await Promise.all([saveCrewData(), saveNarrativeData()]);
  renderSidebar();

  resolutionText = battleAftermathText;
  screen = { id: 'resolution', revealed: false };
  renderAll();
  await startBattleResolutionRender();
}

async function startBattleResolutionRender(): Promise<void> {
  const el = document.getElementById('main-content')!;
  if (!battleFinalOutcome || !crew) return;
  const statusColor =
    battleFinalOutcome.status === 'victory' ? '#7de27d' :
    battleFinalOutcome.status === 'draw' ? '#ffd94a' : '#ff6b6b';
  const statusLabel = String(battleFinalOutcome.status).toUpperCase();
  el.innerHTML = `
    <div class="panel" style="border-color:${statusColor}">
      <div class="panel-head" style="background:${statusColor};color:#000">BATTLE ${statusLabel}</div>
      <div class="panel-body">
        <div class="typewriter-text" id="resolution-text"></div>
        <div id="resolution-consequences" style="display:none;margin-top:12px">
          <div class="detail-label">Battle Summary</div>
          <div class="consequence">${esc(battleFinalOutcome.summary)}</div>
          <div class="detail-label" style="margin-top:8px">Evaluation ${battleFinalOutcome.evalDelta >= 0 ? '+' : ''}${battleFinalOutcome.evalDelta}</div>
          ${battleFinalOutcome.consequences.length > 0
            ? battleFinalOutcome.consequences.map(c => `<div class="consequence">${esc(c)}</div>`).join('')
            : ''}
        </div>
      </div>
    </div>
  `;
  const textEl = document.getElementById('resolution-text')!;
  await typewrite(textEl, battleAftermathText || 'The engagement ends.');
  document.getElementById('resolution-consequences')!.style.display = 'block';
  screen = { id: 'resolution', revealed: true };
  renderFooter();
}

const DEPARTMENT_HEAD_FOR: Record<string, string> = {
  Engineering: 'Commander La Forge',
  Security: 'Lieutenant Commander Worf',
  Science: 'Commander Data',
  Medical: 'Doctor Crusher',
  Operations: 'Commander Riker',
  'Flight Control': 'Bridge',
};

const STATION_LABEL: Record<string, string> = {
  Engineering: 'Main Engineering Console',
  Security: 'Tactical Console',
  Science: 'Science II Station',
  Medical: 'Sickbay',
  Operations: 'Ops II Station',
  'Flight Control': 'Relief Helm',
};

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
