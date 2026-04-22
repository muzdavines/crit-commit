import { describe, it, expect } from 'vitest';
import { validateCrewName } from '../server/name-validator.js';

describe('validateCrewName', () => {
  describe('rejects exact canon names case-insensitively', () => {
    it.each(['Picard', 'picard', 'WORF', 'Data', 'Guinan', 'Barclay'])(
      'rejects "%s"',
      (name) => {
        const result = validateCrewName(name);
        expect(result.valid).toBe(false);
        expect(result.reason).toContain('crew manifest');
      },
    );
  });

  describe('rejects phonetically similar names', () => {
    it.each(['Pikard', 'Jordi', 'Dianna', 'Woorf'])(
      'rejects "%s"',
      (name) => {
        const result = validateCrewName(name);
        expect(result.valid).toBe(false);
        expect(result.reason).toContain('crew manifest');
      },
    );
  });

  describe('rejects first names of bridge crew', () => {
    it.each(['Jean-Luc', 'Geordi', 'Deanna', 'Beverly', 'Wesley'])(
      'rejects "%s"',
      (name) => {
        const result = validateCrewName(name);
        expect(result.valid).toBe(false);
        expect(result.reason).toContain('crew manifest');
      },
    );
  });

  describe('accepts original names', () => {
    it.each(['Korath', 'Sarah Chen', 'Vex Tarrin', 'Martinez'])(
      'accepts "%s"',
      (name) => {
        const result = validateCrewName(name);
        expect(result.valid).toBe(true);
        expect(result.reason).toBeUndefined();
      },
    );
  });

  describe('rejects empty and short names', () => {
    it('rejects empty string', () => {
      const result = validateCrewName('');
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('at least 2 characters');
    });

    it('rejects single character', () => {
      const result = validateCrewName('A');
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('at least 2 characters');
    });
  });
});
