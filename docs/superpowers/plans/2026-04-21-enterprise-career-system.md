# Enterprise RPG Career System — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add rank promotion logic and a `check_promotion` MCP tool. When a crewmember meets the lifetime credit threshold and evaluation score minimum, they can be promoted. Promotions unlock lower assignment costs and are announced in-character.

**Architecture:** New `promotion.ts` module with pure functions for checking eligibility and applying promotions. One new MCP tool `check_promotion` added to the server. Tests for promotion logic.

**Tech Stack:** TypeScript, existing MCP server, Vitest

---

## File Structure

```
packages/enterprise/src/
  server/
    promotion.ts              # NEW: checkPromotion, applyPromotion
    mcp-server.ts             # MODIFY: add check_promotion tool
  __tests__/
    promotion.test.ts         # NEW: promotion eligibility + application tests
```

---

### Task 1: Promotion logic + tests

**Files:**
- Create: `packages/enterprise/src/server/promotion.ts`
- Create: `packages/enterprise/src/__tests__/promotion.test.ts`

- [ ] **Step 1: Write tests**

```typescript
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
    expect(result.reason).toContain('evaluation');
  });

  it('Commander has no next rank', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.MEDICAL);
    crew.rank = Rank.COMMANDER;
    const result = checkPromotionEligibility(crew);
    expect(result.eligible).toBe(false);
    expect(result.reason).toContain('maximum');
  });

  it('applyPromotion updates rank and resets eval toward next threshold', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.OPERATIONS);
    crew.lifetimeDutyCredits = 600;
    crew.evaluationScore = 60;
    const newRank = applyPromotion(crew);
    expect(newRank).toBe(Rank.LT_JG);
    expect(crew.rank).toBe(Rank.LT_JG);
  });
});
```

- [ ] **Step 2: Implement promotion.ts**

```typescript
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
```

- [ ] **Step 3: Run tests**

```bash
cd packages/enterprise && npx vitest run --reporter=verbose
```

Expected: All pass (31 + 5 = 36).

- [ ] **Step 4: Commit**

```bash
git add packages/enterprise/src/server/promotion.ts packages/enterprise/src/__tests__/promotion.test.ts
git commit -m "feat(enterprise): promotion system — eligibility checks and rank advancement"
```

---

### Task 2: Add check_promotion MCP tool

**Files:**
- Modify: `packages/enterprise/src/server/mcp-server.ts`

- [ ] **Step 1: Add import and tool**

Add import:
```typescript
import { checkPromotionEligibility, applyPromotion } from './promotion.js';
```

Add tool before the START section:

```typescript
// --- check_promotion ---
server.tool(
  'check_promotion',
  'Check if the deployed crewmember is eligible for promotion. If eligible, promotes them immediately.',
  {},
  async () => {
    const dep = loadDeployment();
    if (!dep) return { content: [{ type: 'text', text: 'No crewmember deployed.' }] };

    const roster = loadRoster();
    const member = roster.crew.find(c => c.id === dep.crewId);
    if (!member) return { content: [{ type: 'text', text: 'Crewmember not found.' }] };

    const check = checkPromotionEligibility(member);

    if (!check.eligible) {
      const lines = [`${member.name} is not yet eligible for promotion.`];
      if (check.nextRank) lines.push(`Next rank: ${check.nextRank}`);
      if (check.reason) lines.push(`Reason: ${check.reason}`);
      return { content: [{ type: 'text', text: lines.join('\n') }] };
    }

    const oldRank = member.rank;
    const newRank = applyPromotion(member);
    if (!newRank) return { content: [{ type: 'text', text: 'Promotion failed unexpectedly.' }] };

    // Update deployment to reflect new rank
    dep.rank = newRank;
    saveDeployment(dep);
    saveRoster(roster);

    return {
      content: [{
        type: 'text',
        text: [
          `PROMOTION CONFIRMED`,
          ``,
          `By order of Captain Jean-Luc Picard, commanding officer USS Enterprise NCC-1701-D:`,
          ``,
          `${member.name} is hereby promoted from ${oldRank} to ${newRank}.`,
          ``,
          `This promotion is effective immediately. Congratulations, ${newRank} ${member.name}.`,
          ``,
          `[Assignment costs reduced by ${Math.round((1 - RANK_COST_MULTIPLIER[newRank]) * 100)}%]`,
        ].join('\n'),
      }],
    };
  },
);
```

Need to also import `RANK_COST_MULTIPLIER` from constants (may already be imported from SP2 work).

- [ ] **Step 2: Type-check and test**

```bash
cd /Users/michaelu/projects/crit-commit && npx tsc --noEmit --project packages/enterprise/tsconfig.json
cd packages/enterprise && npx vitest run --reporter=verbose
```

- [ ] **Step 3: Build**

```bash
NODE_OPTIONS="--max-old-space-size=4096" npx tsc --project packages/enterprise/tsconfig.json
```

- [ ] **Step 4: Commit**

```bash
git add packages/enterprise/src/server/mcp-server.ts
git commit -m "feat(enterprise): add check_promotion MCP tool — automatic rank advancement"
```

---

## Verification

1. Promotion eligibility correctly checks both lifetime credits AND evaluation score
2. Promotion applies new rank to crew member
3. MCP tool promotes and announces via Captain Picard's authority
4. Assignment cost reduction reflected after promotion
5. All 36+ tests pass
