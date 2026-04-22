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
