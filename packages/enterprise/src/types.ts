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
  /** cardId → count owned. Used by the Requisitions shop and the deckbuilder. */
  ownedCards: Record<string, number>;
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
    ownedCards: {},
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

export type Difficulty = 'easy' | 'medium' | 'hard' | 'very_hard';

export type OutcomeBand =
  | 'CRIT_SUCCESS'
  | 'SUCCESS'
  | 'PARTIAL'
  | 'SILVER_LINING'
  | 'FAILURE'
  | 'CRIT_FAILURE';

export interface Choice {
  id: string;
  text: string;
  tags: string[];
  /** Legacy: flat consequences, applied when skill-check branches are absent. */
  consequences: string[];
  /** Difficulty class. Maps to numeric DC in resolve-outcome. */
  dc?: Difficulty;
  /** Department skill referenced (e.g. 'Tactical'). null = no skill check, roll alone. */
  skill?: string | null;
  /** Reputation track this choice leans into (e.g. 'bold'). null = no rep bias. */
  leans?: string | null;
  /** NPC id involved — uses relationship for modifier. null = no NPC. */
  involvesNpc?: string | null;
  /** Per-band narrative text. If any is missing at resolve time, fall back to `text` + flat consequences. */
  successText?: string;
  successConsequences?: string[];
  partialText?: string;
  partialConsequences?: string[];
  silverLiningText?: string;
  silverLiningConsequences?: string[];
  failureText?: string;
  failureConsequences?: string[];
}

export interface PreviousBeatOutcome {
  choiceId: string;
  choiceText: string;
  band: OutcomeBand;
}

// ── Space Battle Module ──────────────────────────────

export type BattlePhase = 'approach' | 'contact' | 'climax' | 'aftermath';

export interface BattleCardEffects {
  /** Enemy hull damage (positive = damage dealt). */
  enemyHull?: number;
  /** Own shield delta (negative = shields damaged). */
  shield?: number;
  /** Own hull delta. */
  hull?: number;
  /** Crew casualties accrued (Medical/Security flavor). */
  casualties?: number;
  /** Carries a buff to the NEXT phase: extra crit chance or bonus damage. */
  nextPhaseBuff?: { critBonus?: number; damageBonus?: number; label?: string };
}

export interface BattleCardOutcome {
  text: string;
  effects: BattleCardEffects;
  /** Consequence codes applied via applyConsequences (same grammar as Choice). */
  consequences: string[];
}

export interface BattleCard {
  id: string;
  name: string;
  department: Department;
  /** Minimum skill level in the gating skill to unlock this card. */
  tier: 1 | 2 | 3;
  /** Which department skill this card uses for the resolution roll. */
  skill: string;
  /** Which phases this card can appear in. */
  phases: BattlePhase[];
  /** Base DC for the skill check. */
  dc: Difficulty;
  /** Reputation lean for the resolver. */
  leans: string | null;
  /** Flavor tag shown in logs. */
  tags: string[];
  /** Per-band narratives + effects. */
  outcomes: {
    success: BattleCardOutcome;
    partial: BattleCardOutcome;
    silverLining: BattleCardOutcome;
    failure: BattleCardOutcome;
  };
}

export interface BattleEnemy {
  name: string;
  classification: string;   // e.g. "Romulan Warbird"
  description: string;      // one-line tactical blurb
  hull: number;
  hullMax: number;
}

export interface BattleDirectives {
  approach: string;
  contact: string;
  climax: string;
  aftermath: string;
}

export interface BattleLogEntry {
  phase: BattlePhase;
  cardName: string;
  band: OutcomeBand;
  margin: number;
  narrative: string;
  effectsApplied: BattleCardEffects;
  consequences: string[];
}

export interface BattleState {
  crewId: string;
  department: Department;
  enemy: BattleEnemy;
  setting: string;           // e.g. "Neutral Zone, responding to distress call"
  directives: BattleDirectives;

  phase: BattlePhase;
  phaseIndex: number;        // 0..3 mirrors BattlePhase order

  shield: number;   shieldMax: number;
  hull: number;     hullMax: number;
  casualties: number;

  /** Buffs applied to the NEXT phase's card resolution. Consumed once. */
  pendingBuff: { critBonus: number; damageBonus: number; labels: string[] };

  log: BattleLogEntry[];
  startedAt: number;
}

export type BattleOutcomeStatus = 'victory' | 'disengage' | 'defeat' | 'in_progress';

export interface BattleOutcome {
  status: BattleOutcomeStatus;
  /** Evaluation score delta applied at aftermath. */
  evalDelta: number;
  /** Consequence codes to run through applyConsequences. */
  consequences: string[];
  /** Short summary shown on the resolution screen. */
  summary: string;
}

export const PHASE_ORDER: BattlePhase[] = ['approach', 'contact', 'climax', 'aftermath'];

// ── Feature 5: Hearthstone-style CCG battle ──────────
// These types coexist with the Feature-2 legacy battle types above during
// the transition. Once Feature 5 lands end-to-end the old ones get removed.

export type CardType = 'minion' | 'spell' | 'weapon';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type Keyword = 'intercept' | 'shielded' | 'rapid_deploy';

export type AbilityEffect =
  | { kind: 'damage'; target: 'enemy_hero' | 'friendly_hero' | 'any_minion' | 'chosen_minion' | 'all_enemy_minions' | 'random_enemy_minion'; amount: number }
  | { kind: 'heal'; target: 'friendly_hero' | 'friendly_minion' | 'chosen_minion' | 'all_friendly_minions'; amount: number }
  | { kind: 'draw'; count: number }
  | { kind: 'buff'; target: 'self' | 'friendly_minion' | 'all_friendly_minions'; attack?: number; health?: number }
  | { kind: 'armor'; amount: number }
  | { kind: 'gain_mana'; amount: number; thisTurnOnly?: boolean }
  | { kind: 'destroy'; target: 'chosen_minion' | 'random_enemy_minion' }
  | { kind: 'give_keyword'; target: 'self' | 'friendly_minion'; keyword: Keyword }
  | { kind: 'summon'; cardId: string; count: number }
  | { kind: 'compound'; effects: AbilityEffect[] };

/**
 * A single card definition — the template, not the in-play instance.
 * All card instances in a match reference this template.
 */
export interface CCGCard {
  id: string;
  name: string;
  type: CardType;
  cost: number;                          // mana
  department: Department | 'neutral';
  tier: 1 | 2 | 3;                       // skill-level gate
  text: string;                          // rules text shown on the card
  flavor?: string;                       // italic one-liner
  rarity: Rarity;

  // Minion fields
  attack?: number;
  health?: number;
  keywords?: Keyword[];
  protocol?: AbilityEffect;              // battlecry (triggered when played)
  lastWords?: AbilityEffect;             // deathrattle (triggered when destroyed)

  // Spell fields
  spell?: AbilityEffect;
  /** True if the spell needs the caster to click a target on-board (minion). */
  targeted?: boolean;

  // Weapon fields
  weaponAttack?: number;
  weaponDurability?: number;

  // Skill Check (subset of cards): rolls 1d20 on play, scales effect by band
  skillCheck?: {
    skill: string;                       // department skill name
    dc: Difficulty;
    leans?: string | null;
    outcomes: Record<OutcomeBand, AbilityEffect>;
  };

  // Legendary NPC gating — deckbuilder filters based on crew.relationships
  requiresRelationship?: {
    npcId: string;
    respect?: number;
    trust?: number;
    friendship?: number;
  };

  // Shop / deckbuilder flags
  /** When true, this card appears in the Requisitions shop. Must be paired with `purchasePrice`. */
  purchasable?: boolean;
  /** Price in duty credits. Required when `purchasable === true`. */
  purchasePrice?: number;
  /** When true, the auto-deckbuilder never drafts this card. Used for summon-only tokens. */
  deckExclude?: boolean;
}

/** A minion instance on the board. */
export interface BoardMinion {
  instanceId: string;                    // unique per board entry
  cardId: string;                        // points at the CCGCard template
  name: string;                          // snapshot so we don't need the card for display
  attack: number;                        // current (may be buffed)
  health: number;
  healthMax: number;
  keywords: Keyword[];                   // may gain/lose during play
  shieldedUsed: boolean;                 // divine shield consumed?
  summoningSick: boolean;                // can't attack this turn (unless rapid_deploy)
  attacksThisTurn: number;
}

export interface EquippedWeapon {
  name: string;
  attack: number;
  durability: number;
}

export interface HeroPower {
  id: string;
  name: string;
  cost: number;
  text: string;
  department: Department;
  /** True if the power requires a target (e.g. "2 damage to any target"). */
  targeted: boolean;
  effect: AbilityEffect;
}

export type MatchStatus = 'in_progress' | 'victory' | 'defeat' | 'draw';

export interface PlayerSide {
  heroName: string;                      // "USS Enterprise" / "IRW Terix"
  /** 'enemy' for the AI side; a Department for the player side. */
  department: Department | 'enemy';
  hull: number; hullMax: number;         // 30 starting
  armor: number;                         // temp HP on top of hull
  mana: number; maxMana: number;         // refreshed each turn; +1 maxMana per turn up to 10
  bonusManaThisTurn: number;             // from Operations hero power etc.
  deck: CCGCard[];                       // face-down
  hand: CCGCard[];                       // max 10; overflow burns
  board: BoardMinion[];                  // max 7
  weapon: EquippedWeapon | null;
  heroPower: HeroPower;
  heroPowerUsedThisTurn: boolean;
  fatigueDamage: number;                 // starts 0; each empty-deck draw adds +1 and deals that much
}

export type MatchLogKind =
  | 'match_start'
  | 'turn_start'
  | 'draw'
  | 'fatigue'
  | 'play_minion'
  | 'play_spell'
  | 'equip_weapon'
  | 'attack'
  | 'hero_power'
  | 'skill_check'
  | 'effect'
  | 'damage'
  | 'destroy'
  | 'game_over';

export interface MatchLogEntry {
  turn: number;
  side: 'player' | 'enemy' | 'system';
  kind: MatchLogKind;
  text: string;                          // human-readable for the battle log panel
  data?: any;                            // optional structured payload
}

export interface MatchState {
  crewId: string;
  player: PlayerSide;
  enemy: PlayerSide;
  turn: 'player' | 'enemy';
  turnNumber: number;                    // starts at 1
  status: MatchStatus;
  enemyArchetype: string;                // e.g. "Romulan Warbird"
  setting: string;                       // "Neutral Zone, responding to distress call"
  log: MatchLogEntry[];
  startedAt: number;
}

/** Archetype metadata used by the enemy AI to bias play. */
export interface EnemyArchetype {
  id: string;                            // 'romulan_warbird', etc.
  name: string;                          // "Romulan Warbird"
  description: string;                   // one-line flavor
  heroPowerId: string;                   // from hero-powers.json
  deckIds: string[];                     // 20 card ids from battle-decks.json
  aiBias: {
    /** Preference for attacking the enemy hero directly vs. trading. 0=always trade, 1=always face. */
    faceAggression: number;
    /** Preference for spells over minions. 0=minions only, 1=spells only. */
    spellWeight: number;
    /** Saves Intercept minions back to protect hero. 0=no, 1=always keeps them back. */
    defensive: number;
  };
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
