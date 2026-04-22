import { describe, it, expect } from 'vitest';
import { checkPromotionEligibility, applyPromotion } from '../server/promotion.js';
import { createCrewMember, Department, Rank } from '../types.js';

describe('Promotion System', () => {
  it('Ensign is not eligible with insufficient credits', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.ENGINEERING);
    crew.lifetimeDutyCredits = 100;
    const result = checkPromotionEligibility(crew);
    expect(result.eligible).toBe(false);
  });

  it('Ensign is eligible for Lt. JG with 500+ credits and 55+ eval', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.SCIENCE);
    crew.lifetimeDutyCredits = 600;
    crew.evaluationScore = 60;
    const result = checkPromotionEligibility(crew);
    expect(result.eligible).toBe(true);
    expect(result.nextRank).toBe(Rank.LT_JG);
  });

  it('not eligible if eval score too low despite credits', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.SECURITY);
    crew.lifetimeDutyCredits = 600;
    crew.evaluationScore = 40;
    const result = checkPromotionEligibility(crew);
    expect(result.eligible).toBe(false);
    expect(result.reason).toContain('Evaluation');
  });

  it('Commander has no next rank', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.MEDICAL);
    crew.rank = Rank.COMMANDER;
    const result = checkPromotionEligibility(crew);
    expect(result.eligible).toBe(false);
    expect(result.reason).toContain('maximum');
  });

  it('applyPromotion updates rank', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.OPERATIONS);
    crew.lifetimeDutyCredits = 600;
    crew.evaluationScore = 60;
    const newRank = applyPromotion(crew);
    expect(newRank).toBe(Rank.LT_JG);
    expect(crew.rank).toBe(Rank.LT_JG);
  });
});
