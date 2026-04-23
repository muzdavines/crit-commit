// Enterprise RPG — Starfleet Domain Types

export enum Department {
  ENGINEERING = 'Engineering',
  SECURITY = 'Security',
  SCIENCE = 'Science',
  MEDICAL = 'Medical',
  OPERATIONS = 'Operations',
  FLIGHT_CONTROL = 'Flight Control',
}

export enum Rank {
  ENSIGN = 'Ensign',
  LT_JG = 'Lt. Junior Grade',
  LIEUTENANT = 'Lieutenant',
  LT_COMMANDER = 'Lt. Commander',
  COMMANDER = 'Commander',
}

export enum CrewStatus {
  OFF_DUTY = 'OFF_DUTY',
  ON_DUTY = 'ON_DUTY',
  ON_ASSIGNMENT = 'ON_ASSIGNMENT',
  IN_SICKBAY = 'IN_SICKBAY',
}

export enum AssignmentType {
  DUTY = 'DUTY',
  SHIP_CRISIS = 'SHIP_CRISIS',
  AWAY_MISSION = 'AWAY_MISSION',
  DIPLOMATIC = 'DIPLOMATIC',
  SPACE_BATTLE = 'SPACE_BATTLE',
  HOLODECK = 'HOLODECK',
}

export interface DepartmentSkills {
  [skillName: string]: number;
}

export enum Gender {
  MALE = 'male',
  FEMALE = 'female',
}

export interface CrewMember {
  id: string;
  name: string;
  gender: Gender;
  department: Department;
  rank: Rank;
  status: CrewStatus;
  dutyCredits: number;
  lifetimeDutyCredits: number;
  skills: DepartmentSkills;
  background: string;
  reputation: {
    cautious: number;
    bold: number;
    diplomatic: number;
    direct: number;
    byTheBook: number;
    creative: number;
  };
  evaluationScore: number;
  commendations: number;
  reprimands: number;
  relationships: Relationship[];
  assignmentsCompleted: number;
  shiftsCompleted: number;
  createdAt: string;
  lastActiveAt: string;
}

export interface Deployment {
  crewId: string;
  crewName: string;
  department: Department;
  rank: Rank;
  startedAt: string;
}

export interface CrewRoster {
  version: number;
  crew: CrewMember[];
  lastSaved: string;
}

export const DEPARTMENT_SKILLS: Record<Department, string[]> = {
  [Department.ENGINEERING]: ['Warp Systems', 'Structural', 'Power Grid'],
  [Department.SECURITY]: ['Tactical', 'Investigation', 'Hand-to-Hand'],
  [Department.SCIENCE]: ['Analysis', 'Xenobiology', 'Theoretical'],
  [Department.MEDICAL]: ['Trauma', 'Pathology', 'Psychology'],
  [Department.OPERATIONS]: ['Sensors', 'Logistics', 'Coordination'],
  [Department.FLIGHT_CONTROL]: ['Helm', 'Navigation', 'Shuttle Ops'],
};

export const DEPARTMENT_HEADS: Record<Department, string> = {
  [Department.ENGINEERING]: 'Commander La Forge',
  [Department.SECURITY]: 'Lieutenant Commander Worf',
  [Department.SCIENCE]: 'Commander Data',
  [Department.MEDICAL]: 'Doctor Crusher',
  [Department.OPERATIONS]: 'Commander Riker',
  [Department.FLIGHT_CONTROL]: 'Bridge Rotation',
};

export function createCrewMember(
  id: string,
  name: string,
  department: Department,
  background?: string,
  gender: Gender = Gender.MALE,
): CrewMember {
  const skills: DepartmentSkills = {};
  for (const skill of DEPARTMENT_SKILLS[department]) {
    skills[skill] = 1;
  }

  return {
    id,
    name,
    gender,
    department,
    rank: Rank.ENSIGN,
    status: CrewStatus.OFF_DUTY,
    dutyCredits: 0,
    lifetimeDutyCredits: 0,
    skills,
    background: background ?? '',
    reputation: {
      cautious: 0,
      bold: 0,
      diplomatic: 0,
      direct: 0,
      byTheBook: 0,
      creative: 0,
    },
    evaluationScore: 50,
    commendations: 0,
    reprimands: 0,
    relationships: [],
    assignmentsCompleted: 0,
    shiftsCompleted: 0,
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
  };
}

export function createDefaultRoster(): CrewRoster {
  return {
    version: 1,
    crew: [],
    lastSaved: new Date().toISOString(),
  };
}

// ── Narrative Types ──────────────────────────────────

export interface Choice {
  id: string;
  text: string;
  tags: string[];
  consequences: string[];
}

export interface ActiveScene {
  assignmentType: AssignmentType;
  promptContext: string;
  choices: Choice[];
  creditCost: number;
  startedAt: number;
}

export interface CompletedAssignment {
  type: AssignmentType;
  choiceMade: string;
  tags: string[];
  consequences: string[];
  timestamp: number;
}

export interface ScenarioDice {
  species: string | null;
  speciesTraits: string | null;
  conflictType: string;
  conflictDescription: string;
  setting: string;
  twist: string;
  twistDescription: string;
  stakesLevel: string;
  stakesDescription: string;
  tone: string;
  archetype: string | null;
  archetypeDescription: string | null;
}

export interface NarrativeState {
  version: number;
  activeScene: ActiveScene | null;
  completedAssignments: CompletedAssignment[];
  recentChoiceTags: string[];
  stardateLog: string[];
  /** Current season arc (null if no season active) */
  currentSeason: SeasonArc | null;
  /** Completed season arcs */
  completedSeasons: SeasonArc[];
  /** Personal story arc description */
  personalArc: string;
  /** Personal arc progress notes */
  personalArcProgress: string[];
  /** Recently rolled scenario dice — used to bias away from repetition. Keep last 10. */
  recentRolls?: ScenarioDice[];
  lastSaved: number;
}

// ── Relationship Types ───────────────────────────────

export interface Relationship {
  npcId: string;
  npcName: string;
  respect: number;
  trust: number;
  friendship: number;
  lastInteraction: string;
}

// ── Season/Episode Types ─────────────────────────────

export interface SeasonArc {
  id: string;
  title: string;
  description: string;
  totalEpisodes: number;
  completedEpisodes: number;
  currentEpisode: Episode | null;
  keyFacts: string[];
  startedAt: number;
  completedAt: number | null;
}

export interface Episode {
  id: string;
  title: string;
  description: string;
  seasonId: string;
  episodeNumber: number;
  totalBeats: number;
  completedBeats: number;
  keyEvents: string[];
  startedAt: number;
  completedAt: number | null;
}

export function createDefaultNarrativeState(): NarrativeState {
  return {
    version: 1,
    activeScene: null,
    completedAssignments: [],
    recentChoiceTags: [],
    stardateLog: [],
    currentSeason: null,
    completedSeasons: [],
    personalArc: '',
    personalArcProgress: [],
    lastSaved: Date.now(),
  };
}
