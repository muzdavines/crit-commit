import { describe, it, expect } from 'vitest';
import { buildAssignmentPrompt } from '../server/scene-prompts.js';
import { createCrewMember, createDefaultNarrativeState, Department, AssignmentType } from '../types.js';

describe('Scene Prompts', () => {
  const crew = createCrewMember('crew-01', 'Korath', Department.ENGINEERING);
  const narrative = createDefaultNarrativeState();

  it('builds duty assignment prompt', () => {
    const prompt = buildAssignmentPrompt(crew, narrative, AssignmentType.DUTY);
    expect(prompt).toContain('DUTY ASSIGNMENT');
    expect(prompt).toContain('Korath');
    expect(prompt).toContain('CHOICE A');
  });

  it('builds ship crisis prompt', () => {
    const prompt = buildAssignmentPrompt(crew, narrative, AssignmentType.SHIP_CRISIS);
    expect(prompt).toContain('SHIP CRISIS');
    expect(prompt).toContain('Engineering');
  });

  it('builds away mission prompt with combat notes', () => {
    const prompt = buildAssignmentPrompt(crew, narrative, AssignmentType.AWAY_MISSION);
    expect(prompt).toContain('AWAY');
    expect(prompt).toContain('stun');
  });

  it('builds diplomatic prompt', () => {
    const prompt = buildAssignmentPrompt(crew, narrative, AssignmentType.DIPLOMATIC);
    expect(prompt).toContain('DIPLOMATIC');
  });

  it('builds space battle prompt with department role', () => {
    const prompt = buildAssignmentPrompt(crew, narrative, AssignmentType.SPACE_BATTLE);
    expect(prompt).toContain('SPACE BATTLE');
    expect(prompt).toContain('Engineering');
  });

  it('builds holodeck prompt', () => {
    const prompt = buildAssignmentPrompt(crew, narrative, AssignmentType.HOLODECK);
    expect(prompt).toContain('HOLODECK');
  });

  it('includes character details in all prompts', () => {
    for (const type of Object.values(AssignmentType)) {
      const prompt = buildAssignmentPrompt(crew, narrative, type as AssignmentType);
      expect(prompt).toContain('Korath');
      expect(prompt).toContain('Ensign');
      expect(prompt).toContain('CHOICE A');
      expect(prompt).toContain('CHOICE B');
      expect(prompt).toContain('CHOICE C');
    }
  });
});
