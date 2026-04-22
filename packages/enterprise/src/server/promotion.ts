import { CrewMember, Rank } from '../types.js';
import { RANK_THRESHOLDS, RANK_EVAL_MINIMUM } from '../constants.js';

export interface PromotionCheck {
  eligible: boolean;
  nextRank?: Rank;
  reason?: string;
  creditsNeeded?: number;
  evalNeeded?: number;
}

const RANK_ORDER = [Rank.ENSIGN, Rank.LT_JG, Rank.LIEUTENANT, Rank.LT_COMMANDER, Rank.COMMANDER];

export function checkPromotionEligibility(crew: CrewMember): PromotionCheck {
  const idx = RANK_ORDER.indexOf(crew.rank);
  if (idx >= RANK_ORDER.length - 1) {
    return { eligible: false, reason: 'Already at maximum rank.' };
  }

  const nextRank = RANK_ORDER[idx + 1];
  const creditThreshold = RANK_THRESHOLDS[nextRank];
  const evalMinimum = RANK_EVAL_MINIMUM[nextRank];

  if (crew.lifetimeDutyCredits < creditThreshold) {
    return {
      eligible: false,
      nextRank,
      reason: `Need ${creditThreshold} lifetime duty credits (have ${crew.lifetimeDutyCredits}).`,
      creditsNeeded: creditThreshold - crew.lifetimeDutyCredits,
    };
  }

  if (crew.evaluationScore < evalMinimum) {
    return {
      eligible: false,
      nextRank,
      reason: `Evaluation score must be at least ${evalMinimum} (currently ${crew.evaluationScore}).`,
      evalNeeded: evalMinimum - crew.evaluationScore,
    };
  }

  return { eligible: true, nextRank };
}

export function applyPromotion(crew: CrewMember): Rank | null {
  const check = checkPromotionEligibility(crew);
  if (!check.eligible || !check.nextRank) return null;
  crew.rank = check.nextRank;
  return check.nextRank;
}
