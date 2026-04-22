import { Rank, AssignmentType } from './types.js';

export const SAVE_DIR = '~/.enterprise-rpg/save';
export const CREW_FILE = 'crew.json';
export const DEPLOYMENT_FILE = 'deployment.json';

export function resolvePath(filePath: string): string {
  return filePath.replace('~', process.env.HOME ?? process.env.USERPROFILE ?? '.');
}

export const CREDITS_PER_200_TOKENS = 1;
export const MAX_CREDITS_PER_REPORT = 25;
export const DAILY_CREDIT_CAP = 500;

export const ASSIGNMENT_COSTS: Record<AssignmentType, number> = {
  [AssignmentType.DUTY]: 10,
  [AssignmentType.SHIP_CRISIS]: 30,
  [AssignmentType.AWAY_MISSION]: 60,
  [AssignmentType.DIPLOMATIC]: 25,
  [AssignmentType.SPACE_BATTLE]: 80,
  [AssignmentType.HOLODECK]: 15,
};

export const RANK_COST_MULTIPLIER: Record<Rank, number> = {
  [Rank.ENSIGN]: 1.0,
  [Rank.LT_JG]: 0.85,
  [Rank.LIEUTENANT]: 0.7,
  [Rank.LT_COMMANDER]: 0.55,
  [Rank.COMMANDER]: 0.4,
};

export const RANK_THRESHOLDS: Record<Rank, number> = {
  [Rank.ENSIGN]: 0,
  [Rank.LT_JG]: 500,
  [Rank.LIEUTENANT]: 2000,
  [Rank.LT_COMMANDER]: 6000,
  [Rank.COMMANDER]: 15000,
};

export const RANK_EVAL_MINIMUM: Record<Rank, number> = {
  [Rank.ENSIGN]: 0,
  [Rank.LT_JG]: 55,
  [Rank.LIEUTENANT]: 65,
  [Rank.LT_COMMANDER]: 75,
  [Rank.COMMANDER]: 85,
};

export const NAME_FUZZY_THRESHOLD = 2;
