import { NAME_FUZZY_THRESHOLD } from '../constants.js';

// ~80+ canon Star Trek names (first and last names separately)
const CANON_NAMES: string[] = [
  // TNG bridge crew - last names
  'Picard', 'Riker', 'Data', 'Worf', 'Troi', 'Crusher', 'Yar',
  // TNG bridge crew - first names (including common phonetic variants)
  'Jean-Luc', 'William', 'Geordi', 'Jordi', 'Deanna', 'Beverly', 'Wesley', 'Tasha',
  // TNG engineering / operations
  'La Forge', 'LaForge',
  // TNG recurring
  'Pulaski', 'Guinan', 'Barclay', 'Reginald', 'Lwaxana', 'Q',
  'Shelby', 'Jellico', 'Sito', 'Ogawa', 'Gomez', 'Ro', 'Laren',
  'Alexander', 'Keiko',
  // TNG antagonists
  'Lore', 'Sela', 'Duras', 'Tomalak', 'Madred', 'Moriarty',
  // O'Brien variants
  "O'Brien", 'OBrien', 'Miles',
  // TOS
  'Kirk', 'Spock', 'McCoy', 'Uhura', 'Scotty', 'Scott', 'Sulu', 'Chekov',
  'Chapel', 'Leonard', 'James', 'Nyota', 'Hikaru', 'Pavel', 'Montgomery',
  // DS9
  'Sisko', 'Benjamin', 'Kira', 'Nerys', 'Odo', 'Dax', 'Jadzia', 'Ezri',
  'Bashir', 'Julian', 'Nog', 'Rom', 'Quark', 'Weyoun', 'Dukat', 'Garak',
  // VOY
  'Janeway', 'Kathryn', 'Chakotay', 'Tuvok', 'Torres', 'Belanna',
  'Paris', 'Tom', 'Kim', 'Harry', 'Neelix', 'Kes', 'Seven',
  'Doctor', 'Seska',
  // ENT
  'Archer', 'Jonathan', "T'Pol", 'TPol', 'Tucker', 'Trip', 'Reed', 'Malcolm',
  'Hoshi', 'Sato', 'Mayweather', 'Travis', 'Phlox',
  // Other notable
  'Sarek', 'Amanda', 'Kahless', 'Martok', 'Gowron',
];

// Precompute lowercase blocklist
const BLOCKLIST = new Set(CANON_NAMES.map((n) => n.toLowerCase()));

// Canon names with 4+ chars for Levenshtein checks
const CANON_LONG = CANON_NAMES.filter((n) => n.length >= 4).map((n) => n.toLowerCase());

// Canon names with 3+ chars for Soundex checks, with precomputed codes
const CANON_SOUNDEX: Array<{ name: string; code: string; len: number }> = CANON_NAMES
  .filter((n) => n.length >= 3)
  .map((n) => ({ name: n.toLowerCase(), code: soundex(n), len: n.length }));

/**
 * Compute Soundex code for a string.
 */
function soundex(s: string): string {
  const clean = s.toUpperCase().replace(/[^A-Z]/g, '');
  if (clean.length === 0) return '0000';

  const map: Record<string, string> = {
    B: '1', F: '1', P: '1', V: '1',
    C: '2', G: '2', J: '2', K: '2', Q: '2', S: '2', X: '2', Z: '2',
    D: '3', T: '3',
    L: '4',
    M: '5', N: '5',
    R: '6',
  };

  let result = clean[0];
  let prev = map[clean[0]] ?? '0';

  for (let i = 1; i < clean.length && result.length < 4; i++) {
    const code = map[clean[i]] ?? '0';
    if (code !== '0' && code !== prev) {
      result += code;
    }
    prev = code;
  }

  return result.padEnd(4, '0');
}

/**
 * Compute Levenshtein edit distance between two strings.
 */
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }

  return dp[m][n];
}

const REJECT_MSG = 'That name is already assigned to a crew manifest entry. Starfleet regulations require unique identifiers.';
const SHORT_MSG = 'Name must be at least 2 characters.';

/**
 * Validate a crew name against Star Trek canon characters.
 * Checks exact blocklist, Levenshtein distance, and Soundex phonetic matching.
 */
export function validateCrewName(name: string): { valid: boolean; reason?: string } {
  const trimmed = name.trim();

  if (trimmed.length < 2) {
    return { valid: false, reason: SHORT_MSG };
  }

  // Check the full name against the blocklist (catches compound names like "Jean-Luc")
  if (BLOCKLIST.has(trimmed.toLowerCase())) {
    return { valid: false, reason: REJECT_MSG };
  }

  // Also check space-separated segments (catches "La Forge" and hyphenated like "Jean-Luc")
  const segments = trimmed.split(/\s+/);
  for (const seg of segments) {
    if (BLOCKLIST.has(seg.toLowerCase())) {
      return { valid: false, reason: REJECT_MSG };
    }
  }

  // Split on spaces and hyphens, check each word independently
  const words = trimmed.split(/[\s-]+/).filter((w) => w.length > 0);

  for (const word of words) {
    const lower = word.toLowerCase();

    // Layer 1: Exact blocklist match (case-insensitive)
    if (BLOCKLIST.has(lower)) {
      return { valid: false, reason: REJECT_MSG };
    }

    // Layer 2: Levenshtein distance for words 4+ chars
    // Use strict threshold (distance < NAME_FUZZY_THRESHOLD) to avoid false positives
    // on short common names (e.g., "Sarah" vs "Garak"). Known phonetic variants are
    // covered by the blocklist and Soundex layers.
    if (word.length >= 4) {
      for (const canon of CANON_LONG) {
        if (levenshtein(lower, canon) < NAME_FUZZY_THRESHOLD) {
          return { valid: false, reason: REJECT_MSG };
        }
      }
    }

    // Layer 3: Soundex phonetic matching for words 3+ chars
    if (word.length >= 3) {
      const wordSoundex = soundex(word);
      for (const entry of CANON_SOUNDEX) {
        if (wordSoundex === entry.code && Math.abs(word.length - entry.len) <= 2) {
          return { valid: false, reason: REJECT_MSG };
        }
      }
    }
  }

  return { valid: true };
}
