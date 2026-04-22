import { describe, it, expect } from 'vitest';
import { applyConsequences } from '../server/narrative-state.js';
import { createCrewMember, Department } from '../types.js';

describe('Narrative State — applyConsequences', () => {
  it('applies reputation consequences', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.ENGINEERING);
    applyConsequences(crew, ['cautious+2', 'bold-1']);
    expect(crew.reputation.cautious).toBe(2);
    expect(crew.reputation.bold).toBe(-1);
  });

  it('applies commendation consequences', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.SCIENCE);
    applyConsequences(crew, ['commendation']);
    expect(crew.commendations).toBe(1);
    expect(crew.evaluationScore).toBe(53);
  });

  it('applies reprimand consequences', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.SECURITY);
    applyConsequences(crew, ['reprimand']);
    expect(crew.reprimands).toBe(1);
    expect(crew.evaluationScore).toBe(45);
  });

  it('applies skill boost consequences', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.MEDICAL);
    applyConsequences(crew, ['skill_Trauma+1']);
    expect(crew.skills['Trauma']).toBe(2);
  });

  it('clamps evaluation score between 0 and 100', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.ENGINEERING);
    crew.evaluationScore = 98;
    applyConsequences(crew, ['commendation', 'commendation']);
    expect(crew.evaluationScore).toBe(100);
  });

  it('ignores unknown consequence formats gracefully', () => {
    const crew = createCrewMember('crew-01', 'Test', Department.OPERATIONS);
    const before = { ...crew.reputation };
    applyConsequences(crew, ['unknown_thing', 'delay_1_beat']);
    expect(crew.reputation).toEqual(before);
  });
});
