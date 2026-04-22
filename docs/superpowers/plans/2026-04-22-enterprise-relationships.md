# Enterprise RPG Relationship System — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an NPC relationship system. Canon characters (Guinan, La Forge, Worf, etc.) and AI-generated fellow junior officers are tracked with respect/trust/friendship scores. Relationships affect scene generation prompts and unlock dialogue options. New MCP tool `check_relationships` shows the crew member's social standing.

**Architecture:** Relationship data stored in `crew.json` as part of the CrewMember record (no separate file needed). Canon NPC database with personality templates. Relationship scores feed into scene prompt context. One new MCP tool.

**Tech Stack:** TypeScript, existing MCP server, Vitest

---

## File Structure

```
packages/enterprise/src/
  types.ts                          # ADD: Relationship interface
  server/
    npc-database.ts                 # NEW: canon NPC registry with personality templates
    mcp-server.ts                   # MODIFY: add check_relationships tool, update scene prompts
    scene-prompts.ts                # MODIFY: include relationship context in duty assignment prompts
  __tests__/
    npc-database.test.ts            # NEW: NPC lookup tests
```

---

### Task 1: Relationship types and NPC database

**Files:**
- Modify: `packages/enterprise/src/types.ts` — add Relationship interface
- Create: `packages/enterprise/src/server/npc-database.ts` — canon NPC registry
- Create: `packages/enterprise/src/__tests__/npc-database.test.ts`

- [ ] **Step 1: Add Relationship type to types.ts**

Append after the NarrativeState types:

```typescript
// ── Relationship Types ───────────────────────────────

export interface Relationship {
  npcId: string;
  npcName: string;
  respect: number;    // Professional regard (-10 to 10)
  trust: number;      // Reliability/dependability (-10 to 10)
  friendship: number; // Personal connection (-10 to 10)
  lastInteraction: string; // Brief description of last scene together
}
```

Add `relationships: Relationship[]` field to the `CrewMember` interface (after `reprimands`).

Update `createCrewMember` to initialize `relationships: []`.

- [ ] **Step 2: Create NPC database**

```typescript
/**
 * Canon NPC registry for the Enterprise RPG.
 * Characters the player can interact with, each with personality notes
 * that guide Claude's portrayal during scenes.
 */

export interface CanonNPC {
  id: string;
  name: string;
  rank: string;
  role: string;
  department: string;
  personality: string;
  typicalLocations: string[];
  /** Which departments interact with this NPC most */
  primaryDepartments: string[];
}

export const CANON_NPCS: CanonNPC[] = [
  {
    id: 'guinan',
    name: 'Guinan',
    rank: 'Civilian',
    role: 'Bartender, Ten Forward',
    department: 'Civilian',
    personality: 'Wise, enigmatic, perceptive. Listens more than she speaks. Offers advice through questions and parables. Has lived for centuries. Sees through pretense.',
    typicalLocations: ['Ten Forward'],
    primaryDepartments: ['all'],
  },
  {
    id: 'laforge',
    name: 'Commander La Forge',
    rank: 'Commander',
    role: 'Chief Engineer',
    department: 'Engineering',
    personality: 'Warm, encouraging, brilliant engineer. Mentors junior staff patiently. Gets excited about technical challenges. Loyal friend.',
    typicalLocations: ['Main Engineering', 'Engineering Lab'],
    primaryDepartments: ['Engineering'],
  },
  {
    id: 'worf',
    name: 'Lt. Commander Worf',
    rank: 'Lt. Commander',
    role: 'Chief of Security',
    department: 'Security',
    personality: 'Honor-driven, stoic, fierce warrior. Values duty and discipline. Blunt and direct. Secretly appreciates when others match his standards.',
    typicalLocations: ['Security Office', 'Bridge', 'Holodeck'],
    primaryDepartments: ['Security'],
  },
  {
    id: 'data',
    name: 'Commander Data',
    rank: 'Commander',
    role: 'Second Officer / Science Officer',
    department: 'Science',
    personality: 'Curious, literal, endlessly fascinated by humanity. Precise in language. Occasionally attempts humor (usually misses). Genuinely values his crewmates.',
    typicalLocations: ['Bridge', 'Science Lab', 'His quarters with Spot'],
    primaryDepartments: ['Science'],
  },
  {
    id: 'crusher',
    name: 'Doctor Crusher',
    rank: 'Commander',
    role: 'Chief Medical Officer',
    department: 'Medical',
    personality: 'Compassionate, principled, strong-willed. Fights for her patients. Not afraid to challenge authority on ethical grounds. Warm mentor to medical staff.',
    typicalLocations: ['Sickbay', 'Medical Lab'],
    primaryDepartments: ['Medical'],
  },
  {
    id: 'riker',
    name: 'Commander Riker',
    rank: 'Commander',
    role: 'First Officer',
    department: 'Command',
    personality: 'Charismatic, confident, strategic thinker. Informal with junior officers. Loves jazz and poker. Tests people by giving them responsibility.',
    typicalLocations: ['Bridge', 'Ready Room', 'Ten Forward'],
    primaryDepartments: ['Operations', 'Flight Control'],
  },
  {
    id: 'obrien',
    name: 'Chief O\'Brien',
    rank: 'Senior Chief Petty Officer',
    role: 'Transporter Chief',
    department: 'Operations',
    personality: 'Practical, gruff but kind, working-class sensibility. Expert at keeping things running. Complains but always delivers. Good with a pint.',
    typicalLocations: ['Transporter Room', 'Ten Forward'],
    primaryDepartments: ['Operations', 'Engineering'],
  },
  {
    id: 'barclay',
    name: 'Lt. Barclay',
    rank: 'Lieutenant',
    role: 'Diagnostic Engineer',
    department: 'Engineering',
    personality: 'Anxious, brilliant, socially awkward. Struggles with confidence but has flashes of genius. Overcomes fear when it counts. Relatable underdog.',
    typicalLocations: ['Engineering', 'Holodeck'],
    primaryDepartments: ['Engineering', 'Science'],
  },
  {
    id: 'ro',
    name: 'Ensign Ro',
    rank: 'Ensign',
    role: 'Conn Officer',
    department: 'Flight Control',
    personality: 'Independent, rebellious, principled. Bajoran with a troubled past. Doesn\'t suffer fools. Earned her place through skill despite controversy.',
    typicalLocations: ['Bridge', 'Ten Forward'],
    primaryDepartments: ['Flight Control', 'Security'],
  },
  {
    id: 'ogawa',
    name: 'Nurse Ogawa',
    rank: 'Lieutenant',
    role: 'Head Nurse',
    department: 'Medical',
    personality: 'Quiet, competent, steady under pressure. Dr. Crusher\'s right hand. Kind to patients. More confident than she appears.',
    typicalLocations: ['Sickbay'],
    primaryDepartments: ['Medical'],
  },
];

/**
 * Get NPCs relevant to a specific department.
 * Returns department-specific NPCs first, then universal ones (Guinan).
 */
export function getNPCsForDepartment(department: string): CanonNPC[] {
  return CANON_NPCS.filter(npc =>
    npc.primaryDepartments.includes(department) || npc.primaryDepartments.includes('all')
  );
}

/**
 * Get a specific NPC by ID.
 */
export function getNPCById(id: string): CanonNPC | undefined {
  return CANON_NPCS.find(npc => npc.id === id);
}
```

- [ ] **Step 3: Write tests**

```typescript
import { describe, it, expect } from 'vitest';
import { getNPCsForDepartment, getNPCById, CANON_NPCS } from '../server/npc-database.js';

describe('NPC Database', () => {
  it('has at least 10 canon NPCs', () => {
    expect(CANON_NPCS.length).toBeGreaterThanOrEqual(10);
  });

  it('returns department-specific NPCs plus Guinan', () => {
    const engNPCs = getNPCsForDepartment('Engineering');
    const names = engNPCs.map(n => n.name);
    expect(names).toContain('Commander La Forge');
    expect(names).toContain('Guinan');
  });

  it('returns Guinan for all departments', () => {
    for (const dept of ['Engineering', 'Security', 'Science', 'Medical', 'Operations', 'Flight Control']) {
      const npcs = getNPCsForDepartment(dept);
      expect(npcs.some(n => n.id === 'guinan')).toBe(true);
    }
  });

  it('finds NPC by ID', () => {
    const guinan = getNPCById('guinan');
    expect(guinan).toBeDefined();
    expect(guinan!.name).toBe('Guinan');
  });

  it('returns undefined for unknown NPC', () => {
    expect(getNPCById('unknown')).toBeUndefined();
  });
});
```

- [ ] **Step 4: Run tests, commit**

```bash
cd packages/enterprise && npx vitest run --reporter=verbose
git add packages/enterprise/src/types.ts packages/enterprise/src/server/npc-database.ts packages/enterprise/src/__tests__/npc-database.test.ts
git commit -m "feat(enterprise): NPC database and relationship types — 10 canon NPCs with personality templates"
```

---

### Task 2: Update scene prompts with relationship context

**Files:**
- Modify: `packages/enterprise/src/server/scene-prompts.ts`

- [ ] **Step 1: Update buildDutyAssignmentPrompt to include relationships**

Import the NPC database and Relationship type. Update the prompt to include:
- The crew member's current relationships (if any)
- Available NPCs for their department
- Instruction to Claude to reference NPCs in scenes

Add this section to the prompt after the Context section:

```
### Relationships
[List of known NPCs with current scores, or "No established relationships yet"]

### Available NPCs for scenes
[List of department-relevant NPCs with personality notes]
Guinan is always available in Ten Forward for personal moments.
```

- [ ] **Step 2: Commit**

```bash
git add packages/enterprise/src/server/scene-prompts.ts
git commit -m "feat(enterprise): include relationship context in scene prompts"
```

---

### Task 3: Add check_relationships MCP tool and relationship updates in make_choice

**Files:**
- Modify: `packages/enterprise/src/server/mcp-server.ts`

- [ ] **Step 1: Add check_relationships tool**

New tool that shows the deployed crewmember's relationships with all known NPCs, grouped by score level:

```
Relationships for Lt. JG Korath:

Strong:
  Commander La Forge — Respect: 6, Trust: 4, Friendship: 3
  (Last: "Solved plasma relay together")

Developing:
  Guinan — Respect: 2, Trust: 3, Friendship: 2
  (Last: "Shared a drink in Ten Forward")

No relationship yet:
  Lt. Commander Worf, Commander Data, Chief O'Brien...
```

- [ ] **Step 2: Update make_choice to handle relationship consequences**

Add support for relationship consequence format in the existing `applyConsequences` function in `narrative-state.ts`:

Format: `rel_npcId_field+N` (e.g., `rel_laforge_respect+1`, `rel_guinan_trust+2`)

When a relationship consequence is applied:
- Find or create the relationship entry in crew.relationships
- Update the specified field
- Look up the NPC name from the database

- [ ] **Step 3: Run tests, type-check, build, commit**

```bash
cd packages/enterprise && npx vitest run --reporter=verbose
npx tsc --noEmit --project packages/enterprise/tsconfig.json
git add packages/enterprise/src/server/mcp-server.ts packages/enterprise/src/server/narrative-state.ts
git commit -m "feat(enterprise): check_relationships MCP tool and relationship consequence handling"
```

---

## Verification

1. NPC database has 10 canon characters with personality templates
2. Each department gets relevant NPCs plus Guinan
3. Scene prompts include relationship context
4. make_choice handles `rel_npcId_field+N` consequences
5. check_relationships shows formatted relationship summary
6. All tests pass (36 existing + 5 new = 41+)
