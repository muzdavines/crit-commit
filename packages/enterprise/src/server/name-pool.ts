/**
 * Name pool for scenario guest characters. Split by species/culture so callers
 * can sample an appropriately flavored mix. The AI gets a shuffled handful per
 * prompt with instructions to pick from them — this drives variety without
 * tracking per-session history.
 *
 * Sources: a mix of canon-adjacent given names / surnames (never full canon
 * character names that would collide with the player's identity) and plausible
 * Trek-culture constructions.
 */

export interface NamePool {
  human: string[];
  vulcan: string[];
  bajoran: string[];
  klingon: string[];
  romulan: string[];
  cardassian: string[];
  betazoid: string[];
  trill: string[];
  andorian: string[];
  ferengi: string[];
  neutral: string[];
}

export const NAME_POOL: NamePool = {
  // Earth-origin human names — varied cultures, full "rank first+last" friendly
  human: [
    'Lt. Marcus Chen', 'Ensign Aditi Patel', 'Lt. Nikolai Voss', 'Crewman Jenna Okafor',
    'Lt. Cmdr. Sarah Whitfield', 'Ensign Diego Alvarez', 'Lt. Priya Ramaswamy',
    'Chief Petty Officer Hannigan', 'Lt. Tomas Novak', 'Ensign Mei-Lin Zhao',
    'Lt. Cmdr. Elena Reyes', 'Crewman Jacob Holt', 'Lt. Amira Haddad',
    'Ensign Ben Carmichael', 'Lt. Anders Lindqvist', 'Crewman Lena Varga',
    'Lt. Omar Al-Rashid', 'Ensign Fiona Callaghan', 'Lt. Cmdr. Wei-Ming Tang',
    'Crewman Ravi Gupta', 'Lt. Clara Beaumont', 'Ensign Samuel Okonkwo',
    'Lt. Dmitri Sokolov', 'Crewman Miriam Katz', 'Lt. Takeshi Yamamoto',
  ],

  // Vulcan — T'... for women, variable patterns for men, no apostrophe-heavy
  vulcan: [
    "T'Lara", "T'Vek", "T'Riana", "Sovak", 'Stavon', "T'Penna", 'Velak',
    'Sirok', "T'Mira", 'Varek', "T'Siana", 'Tuvar', "T'Shira", 'Selvok',
    "T'Reshan", 'Stonn-Pel', "T'Kai", 'Sorvas', "T'Elai", 'Vokel',
  ],

  // Bajoran — Family-first naming (Surname Given), terse
  bajoran: [
    'Rysa Noren', 'Dannic Pira', 'Telara Joss', 'Esal Varn',
    'Keval Tira', 'Prenar Jos', 'Mavek Leen', 'Sira Tal',
    'Naden Var', 'Ropal Neth', 'Lorak Tev', 'Jarol Sen',
  ],

  // Klingon — hard consonants, warrior cadence
  klingon: [
    'K\'Varek', 'Krelt, son of Torgh', 'B\'Korra', 'Maltok', 'Gorath',
    'Vorlat', 'K\'Mira', 'Drenol', 'Targok', 'L\'Than', 'Morakh',
    'Kazhek', 'B\'Tesh',
  ],

  // Romulan — patrician single names, often with apostrophes
  romulan: [
    "Subcommander N'Vek", 'Commander Teral', 'Centurion Rekar',
    "Lt. T'Peva", 'Commander Selik', 'Centurion Volan',
    "Major L'Rell", 'Commander Narissa', 'Subcommander Turek',
  ],

  // Cardassian — guttural, two-syllable surnames
  cardassian: [
    'Glinn Marak', 'Gul Davek', 'Legate Okan', 'Glinn Tersa',
    'Gul Rovan', 'Dalin Verik', 'Glinn Parok', 'Gul Mirek',
  ],

  // Betazoid — flowing, vowel-heavy
  betazoid: [
    'Lwaxan Nell', 'Daro Enarai', 'Tessen Ioa', 'Vara Eloi',
    'Senn Aronal', 'Melarra Eyna', 'Jonan Aleos',
  ],

  // Trill — compound joined names often (Host Symbiont)
  trill: [
    'Jadar Tenn', 'Korel Yal', 'Nevan Rasi', 'Daran Xai',
    'Solor Venn', 'Mirik Tal', 'Rela Venn',
  ],

  // Andorian — compound with "th"/"zh" prefixes
  andorian: [
    'Thalen Zh\'rana', 'Keval Sh\'thira', 'Enishi Ch\'vel',
    'Anik Th\'riol', 'Varanis Zh\'tesh',
  ],

  // Ferengi — sharp consonants, comic texture
  ferengi: [
    'DaiMon Blek', 'Nog-Rel', 'Brunt-Ta', 'DaiMon Kraz',
    'Lurk', 'Nilva-Pel', 'DaiMon Vorn',
  ],

  // Neutral / other (Benzite, Trill, unnamed-species diplomats, etc.)
  neutral: [
    'Ambassador Vorel', 'Dr. Iniya Raal', 'Ambassador Sennal',
    'Envoy Derin-Kav', 'Researcher Pelth', 'Trader Onok',
    'Captain Hemet of the Liberty', 'Dr. Marcus Yang',
    'Prof. Tavi Renald', 'Ambassador Jalen',
  ],
};

/**
 * Deterministic Fisher–Yates shuffle using a seeded RNG. When no RNG is given,
 * uses Math.random (non-deterministic) which is fine for production prompt generation.
 */
function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const result = arr.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Pick `count` randomized names from the pool, optionally biasing toward a
 * featured species. Returns a flat array of names. Always includes at least a
 * few humans so generic human guests (engineers, medics, bridge officers)
 * feel plausible.
 */
export function pickNames(count: number, featuredSpecies?: string | null, rng: () => number = Math.random): string[] {
  const key = featuredSpecies ? speciesToKey(featuredSpecies) : null;

  // Build a mixed pool weighted toward human + the featured species (if any).
  const mix: string[] = [];
  if (key && NAME_POOL[key]) mix.push(...NAME_POOL[key]);
  mix.push(...NAME_POOL.human);
  mix.push(...NAME_POOL.neutral);
  // Sprinkle a couple others so scenes don't feel mono-cultural.
  const otherKeys = (Object.keys(NAME_POOL) as (keyof NamePool)[]).filter(
    k => k !== 'human' && k !== 'neutral' && k !== key,
  );
  for (const k of shuffle(otherKeys, rng).slice(0, 2)) {
    mix.push(...NAME_POOL[k]);
  }

  const unique = Array.from(new Set(mix));
  return shuffle(unique, rng).slice(0, count);
}

function speciesToKey(species: string): keyof NamePool | null {
  const lower = species.toLowerCase();
  if (lower.includes('vulcan')) return 'vulcan';
  if (lower.includes('bajoran')) return 'bajoran';
  if (lower.includes('klingon')) return 'klingon';
  if (lower.includes('romulan')) return 'romulan';
  if (lower.includes('cardassian')) return 'cardassian';
  if (lower.includes('betazoid')) return 'betazoid';
  if (lower.includes('trill')) return 'trill';
  if (lower.includes('andorian')) return 'andorian';
  if (lower.includes('ferengi')) return 'ferengi';
  return null;
}
