// Enterprise RPG — Main Menu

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
  relationships: Array<{ npcId: string; npcName: string; respect: number; trust: number; friendship: number }>;
  assignmentsCompleted: number;
  shiftsCompleted: number;
}

interface CrewRoster {
  version: number;
  crew: CrewMember[];
  lastSaved: string;
}

interface NarrativeState {
  version: number;
  currentSeason: {
    title: string;
    description: string;
    totalEpisodes: number;
    completedEpisodes: number;
    currentEpisode: { title: string; description: string } | null;
    keyFacts: string[];
  } | null;
  personalArc: string;
  completedAssignments: Array<unknown>;
  stardateLog: string[];
}

const API = '';
let crewData: CrewRoster = { version: 1, crew: [], lastSaved: '' };
let narrativeData: NarrativeState | null = null;
let selectedIndex = -1;
let showSeason = false;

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

async function fetchData(): Promise<void> {
  try {
    const [cr, nr] = await Promise.all([
      fetch(API + '/api/crew').then(r => r.json()),
      fetch(API + '/api/narrative').then(r => r.json()),
    ]);
    crewData = cr;
    narrativeData = nr;
  } catch { /* ignore */ }
  render();
}

function render(): void {
  document.getElementById('stardate')!.textContent = 'STARDATE ' + toStardate();
  renderCrewList();
  renderDetail();
  renderSeason();
}

function renderCrewList(): void {
  const el = document.getElementById('crew-list')!;
  if (!crewData.crew || crewData.crew.length === 0) {
    el.innerHTML = '<div class="empty">NO CREW — PRESS [N] TO CREATE</div>';
    return;
  }
  el.innerHTML = crewData.crew.map((c, i) => `
    <div class="crew-item ${i === selectedIndex ? 'active' : ''}">
      <div>
        <span class="mono" style="color:var(--amber);margin-right:6px">[${i + 1}]</span>
        <span class="status-dot status-${c.status}"></span>
        <span class="crew-name">${esc(c.rank)} ${esc(c.name)}</span>
        <div class="crew-meta" style="margin-left:28px">${esc(c.department)}</div>
      </div>
      <div class="crew-credits mono">${c.dutyCredits} DC</div>
    </div>
  `).join('');
}

function renderDetail(): void {
  const el = document.getElementById('detail-body')!;
  if (selectedIndex < 0 || selectedIndex >= crewData.crew.length) {
    el.innerHTML = '<div class="empty">SELECT A CREW MEMBER [1-9]</div>';
    return;
  }
  const c = crewData.crew[selectedIndex];

  const skills = Object.entries(c.skills || {}).map(([k, v]) => `
    <div class="skill-bar-wrap">
      <span class="skill-name mono">${esc(k)}</span>
      <div class="skill-bar"><div class="skill-fill" style="width:${Math.min(v * 20, 100)}%"></div></div>
      <span class="mono" style="width:24px;font-size:12px;color:#aaa">${v}</span>
    </div>
  `).join('');

  const rep = c.reputation || {};
  const repBars = Object.entries(rep).map(([k, v]) => `
    <div class="rep-bar-wrap">
      <span class="rep-label">${esc(k)}</span>
      <div class="rep-bar"><div class="rep-fill" style="width:${Math.min(Math.abs(v) * 10, 100)}%"></div></div>
      <span class="rep-val mono">${v}</span>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="detail-grid">
      <div>
        <div class="detail-label">Name</div>
        <div class="detail-value">${esc(c.rank)} ${esc(c.name)}</div>
        <div class="detail-label">Department</div>
        <div class="detail-value">${esc(c.department)}</div>
        <div class="detail-label">Status</div>
        <div class="detail-value"><span class="status-dot status-${c.status}"></span> ${esc(c.status.replace(/_/g, ' '))}</div>
        <div class="detail-label">Duty Credits</div>
        <div class="detail-value mono">${c.dutyCredits} <span style="color:#666">(${c.lifetimeDutyCredits} lifetime)</span></div>
      </div>
      <div>
        <div class="detail-label">Evaluation</div>
        <div class="detail-value mono">${c.evaluationScore}/100</div>
        <div class="detail-label">Assignments</div>
        <div class="detail-value mono">${c.assignmentsCompleted}</div>
        <div class="detail-label">Shifts</div>
        <div class="detail-value mono">${c.shiftsCompleted}</div>
        <div class="detail-label">Commendations / Reprimands</div>
        <div class="detail-value mono" style="color:${c.commendations >= c.reprimands ? '#4c4' : '#c44'}">${c.commendations} / ${c.reprimands}</div>
      </div>
    </div>
    ${c.background ? `<div style="margin-top:8px"><div class="detail-label">Background</div><div class="detail-value" style="font-size:13px;color:#aaa">${esc(c.background)}</div></div>` : ''}
    <div style="margin-top:10px"><div class="detail-label" style="margin-bottom:6px">Skills</div>${skills || '<span class="empty">NONE</span>'}</div>
    <div style="margin-top:10px"><div class="detail-label" style="margin-bottom:6px">Reputation</div>${repBars}</div>
    <div style="margin-top:12px;text-align:center">
      <span class="key-hint" style="font-size:14px;color:var(--amber)">Press [ENTER] to play as ${esc(c.rank)} ${esc(c.name)}</span>
    </div>
  `;
}

function renderSeason(): void {
  const el = document.getElementById('season-body')!;
  if (!showSeason) {
    const s = narrativeData?.currentSeason;
    if (s) {
      el.innerHTML = `<div class="detail-label">Current Season</div><div class="detail-value" style="margin-top:4px">${esc(s.title)}</div>
        <div style="font-size:13px;color:#aaa">${esc(s.description)}</div>
        <div class="mono" style="font-size:12px;margin-top:4px;color:var(--ltblue)">Episode ${s.completedEpisodes + 1} of ${s.totalEpisodes}</div>`;
    } else {
      const arc = narrativeData?.personalArc;
      if (arc) {
        el.innerHTML = `<div class="detail-label">Personal Arc</div><div class="detail-value" style="margin-top:4px">${esc(arc)}</div>`;
      } else {
        el.innerHTML = '<div class="empty">NO SEASON DATA — PRESS [S] FOR DETAILS</div>';
      }
    }
    return;
  }

  // Full season view
  const s = narrativeData?.currentSeason;
  if (!s) {
    el.innerHTML = '<div class="empty">NO ACTIVE SEASON</div>';
    return;
  }
  const dots: string[] = [];
  for (let i = 1; i <= s.totalEpisodes; i++) {
    const cls = i <= s.completedEpisodes ? 'done' : (i === s.completedEpisodes + 1 && s.currentEpisode ? 'current' : '');
    dots.push(`<div class="ep-dot ${cls}" title="Episode ${i}"></div>`);
  }
  let html = `
    <div class="detail-label">Season</div>
    <div class="detail-value">${esc(s.title)}</div>
    <div style="font-size:13px;color:#aaa;margin-bottom:6px">${esc(s.description)}</div>
    <div class="season-progress">${dots.join('')}</div>
    <div class="mono" style="font-size:12px;color:var(--ltblue);margin-bottom:6px">Episode ${s.completedEpisodes + 1} of ${s.totalEpisodes}</div>
  `;
  if (s.currentEpisode) {
    html += `<div class="detail-label" style="margin-top:6px">Current Episode</div>
      <div class="detail-value">${esc(s.currentEpisode.title)}</div>
      <div style="font-size:12px;color:#aaa">${esc(s.currentEpisode.description)}</div>`;
  }
  if (s.keyFacts && s.keyFacts.length) {
    html += `<div class="detail-label" style="margin-top:8px">Key Facts</div>
      <ul style="margin:4px 0 0 16px;font-size:12px;color:var(--ltblue)">${s.keyFacts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`;
  }
  const arc = narrativeData?.personalArc;
  if (arc) {
    html += `<div class="detail-label" style="margin-top:8px">Personal Arc</div><div style="font-size:13px;color:#aaa;margin-top:2px">${esc(arc)}</div>`;
  }
  el.innerHTML = html;
}

const DEPARTMENTS = ['Engineering', 'Security', 'Science', 'Medical', 'Operations', 'Flight Control'];
const DEPT_SKILLS: Record<string, string[]> = {
  'Engineering': ['Warp Systems', 'Structural', 'Power Grid'],
  'Security': ['Tactical', 'Investigation', 'Hand-to-Hand'],
  'Science': ['Analysis', 'Xenobiology', 'Theoretical'],
  'Medical': ['Trauma', 'Pathology', 'Psychology'],
  'Operations': ['Sensors', 'Logistics', 'Coordination'],
  'Flight Control': ['Helm', 'Navigation', 'Shuttle Ops'],
};

async function createNewCrew(): Promise<void> {
  const name = prompt('Enter crew name:');
  if (!name || !name.trim()) return;

  const dept = prompt(`Department:\n1) Engineering\n2) Security\n3) Science\n4) Medical\n5) Operations\n6) Flight Control\n\nEnter number or name:`);
  if (!dept) return;

  let department = dept.trim();
  const num = parseInt(department);
  if (num >= 1 && num <= 6) {
    department = DEPARTMENTS[num - 1];
  }
  // Normalize
  const match = DEPARTMENTS.find(d => d.toLowerCase() === department.toLowerCase());
  if (!match) {
    alert('Invalid department. Try again.');
    return;
  }
  department = match;

  const id = name.trim().toLowerCase().replace(/\s+/g, '-') + '-' + Date.now().toString(36);
  const skills: Record<string, number> = {};
  for (const s of DEPT_SKILLS[department] || []) {
    skills[s] = 1;
  }

  const newCrew: CrewMember = {
    id,
    name: name.trim(),
    department,
    rank: 'Ensign',
    status: 'OFF_DUTY',
    dutyCredits: 0,
    lifetimeDutyCredits: 0,
    skills,
    background: '',
    reputation: { cautious: 0, bold: 0, diplomatic: 0, direct: 0, byTheBook: 0, creative: 0 },
    evaluationScore: 50,
    commendations: 0,
    reprimands: 0,
    relationships: [],
    assignmentsCompleted: 0,
    shiftsCompleted: 0,
  };

  crewData.crew.push(newCrew);
  crewData.lastSaved = new Date().toISOString();

  await fetch(API + '/api/crew', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(crewData),
  });

  selectedIndex = crewData.crew.length - 1;
  render();
}

function handleKey(e: KeyboardEvent): void {
  const key = e.key.toLowerCase();

  // Number keys 1-9
  if (key >= '1' && key <= '9') {
    const idx = parseInt(key) - 1;
    if (idx < crewData.crew.length) {
      selectedIndex = idx;
      showSeason = false;
      render();
    }
    return;
  }

  if (key === 'n') {
    createNewCrew();
    return;
  }

  if (key === 's') {
    showSeason = !showSeason;
    render();
    return;
  }

  if (key === 'enter' && selectedIndex >= 0 && selectedIndex < crewData.crew.length) {
    const crew = crewData.crew[selectedIndex];
    window.location.href = `game.html?crew=${encodeURIComponent(crew.id)}`;
    return;
  }

  if (key === 'arrowup') {
    if (crewData.crew.length > 0) {
      selectedIndex = Math.max(0, selectedIndex - 1);
      render();
    }
    return;
  }

  if (key === 'arrowdown') {
    if (crewData.crew.length > 0) {
      selectedIndex = Math.min(crewData.crew.length - 1, selectedIndex + 1);
      render();
    }
    return;
  }
}

document.addEventListener('keydown', handleKey);
fetchData();
