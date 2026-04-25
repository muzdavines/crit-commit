import { describe, it, expect } from 'vitest';
import { parseSceneResponse } from '../server/vite-api-plugin.js';

describe('parseSceneResponse — Feature 4 minimal format', () => {
  const plainBeat = `NARRATIVE:
Ensign Goose walks onto the bridge. The viewscreen shows a debris field.

CHOICE A: Scan the debris for survivors.
TAGS: cautious, methodical
DC: medium
SKILL: Analysis
LEANS: cautious
INVOLVES_NPC: none

CHOICE B: Hail any vessel in range.
TAGS: diplomatic
DC: easy
SKILL: Sensors
LEANS: diplomatic
INVOLVES_NPC: none

CHOICE C: Push through to the far side and keep sensors passive.
TAGS: bold
DC: hard
SKILL: Helm
LEANS: bold
INVOLVES_NPC: none`;

  it('parses a clean beat response', () => {
    const r = parseSceneResponse(plainBeat);
    expect(r).not.toBeNull();
    expect(r!.narrative).toContain('Ensign Goose walks onto the bridge');
    expect(r!.choices).toHaveLength(3);
    expect(r!.choices[0].text).toBe('Scan the debris for survivors.');
    expect(r!.choices[0].dc).toBe('medium');
    expect(r!.choices[0].skill).toBe('Analysis');
    expect(r!.choices[1].text).toBe('Hail any vessel in range.');
    expect(r!.choices[2].skill).toBe('Helm');
  });

  it('tolerates a # markdown header before NARRATIVE', () => {
    const input = `# DUTY ASSIGNMENT — BEAT 1 of 3\n\n${plainBeat}`;
    const r = parseSceneResponse(input);
    expect(r).not.toBeNull();
    expect(r!.choices).toHaveLength(3);
  });

  it('tolerates **bold** wrappers on CHOICE labels', () => {
    const bolded = plainBeat
      .replace('CHOICE A:', '**CHOICE A:**')
      .replace('CHOICE B:', '**CHOICE B:**')
      .replace('CHOICE C:', '**CHOICE C:**');
    const r = parseSceneResponse(bolded);
    expect(r).not.toBeNull();
    expect(r!.choices).toHaveLength(3);
    expect(r!.choices[0].text).toBe('Scan the debris for survivors.');
  });

  it('tolerates ### CHOICE A: markdown prefix', () => {
    const prefixed = plainBeat
      .replace(/^CHOICE A:/m, '### CHOICE A:')
      .replace(/^CHOICE B:/m, '### CHOICE B:')
      .replace(/^CHOICE C:/m, '### CHOICE C:');
    const r = parseSceneResponse(prefixed);
    expect(r).not.toBeNull();
    expect(r!.choices).toHaveLength(3);
  });

  it('tolerates **NARRATIVE:** wrapper', () => {
    const wrapped = plainBeat.replace('NARRATIVE:', '**NARRATIVE:**');
    const r = parseSceneResponse(wrapped);
    expect(r).not.toBeNull();
    expect(r!.narrative).toContain('Ensign Goose');
  });

  it('returns null when NARRATIVE section is missing entirely', () => {
    const input = `# DUTY ASSIGNMENT\n\nCHOICE A: do a thing\n\nCHOICE B: other\n\nCHOICE C: creative`;
    const r = parseSceneResponse(input);
    expect(r).toBeNull();
  });

  it('returns null when fewer than 3 choices parse', () => {
    const input = `NARRATIVE:\nScene.\n\nCHOICE A: x\nTAGS: y\nDC: easy\nSKILL: none\nLEANS: none\nINVOLVES_NPC: none`;
    const r = parseSceneResponse(input);
    expect(r).toBeNull();
  });

  it('still parses the legacy full-band format (back-compat)', () => {
    const legacy = `NARRATIVE:
Opening scene.

CHOICE A: Do the thing
TAGS: bold
DC: medium
SKILL: Tactical
LEANS: bold
INVOLVES_NPC: none
SUCCESS: It worked
SUCCESS_CONSEQUENCES: bold+1, skill_Tactical+1
PARTIAL: Partial
PARTIAL_CONSEQUENCES: bold+1
SILVER_LINING: Missed
SILVER_LINING_CONSEQUENCES: skill_Tactical+1
FAILURE: Failed
FAILURE_CONSEQUENCES: bold-1

CHOICE B: Alt
TAGS: cautious
DC: easy
SKILL: Tactical
LEANS: cautious
INVOLVES_NPC: none

CHOICE C: Other
TAGS: creative
DC: hard
SKILL: Analysis
LEANS: creative
INVOLVES_NPC: none`;
    const r = parseSceneResponse(legacy);
    expect(r).not.toBeNull();
    expect(r!.choices[0].successText).toBe('It worked');
    expect(r!.choices[0].partialConsequences).toEqual(['bold+1']);
  });
});
