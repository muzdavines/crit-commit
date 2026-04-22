import { NarrativeState, SeasonArc, Episode } from '../types.js';

/** Pre-defined season arc templates that Claude can pick from or use as inspiration */
export const SEASON_TEMPLATES = [
  {
    title: 'Shadow Protocol',
    description: 'A Romulan espionage ring is operating aboard the Enterprise. Crew members are being recruited — or replaced. Trust no one.',
  },
  {
    title: 'The Fold',
    description: 'A spatial anomaly is causing crew members to experience memories from alternate timelines. Are the visions real warnings, or dangerous distractions?',
  },
  {
    title: 'First Light',
    description: 'The Enterprise makes first contact with the Thalari — a powerful isolationist species. One wrong move could start a war. One right move could gain a powerful ally.',
  },
  {
    title: 'Section 31',
    description: 'Someone aboard the Enterprise is working for Section 31, Starfleet\'s shadow intelligence division. They want to recruit you — or silence you.',
  },
  {
    title: 'The Long Watch',
    description: 'A dormant alien artifact awakens in the cargo bay. It\'s learning. It\'s growing. And it seems to have chosen you to communicate with.',
  },
];

export function startNewSeason(narrative: NarrativeState, title: string, description: string): SeasonArc {
  const season: SeasonArc = {
    id: `season-${Date.now()}`,
    title,
    description,
    totalEpisodes: 12,
    completedEpisodes: 0,
    currentEpisode: null,
    keyFacts: [],
    startedAt: Date.now(),
    completedAt: null,
  };
  narrative.currentSeason = season;
  return season;
}

export function startNewEpisode(season: SeasonArc, title: string, description: string): Episode {
  const episode: Episode = {
    id: `episode-${Date.now()}`,
    title,
    description,
    seasonId: season.id,
    episodeNumber: season.completedEpisodes + 1,
    totalBeats: 4,
    completedBeats: 0,
    keyEvents: [],
    startedAt: Date.now(),
    completedAt: null,
  };
  season.currentEpisode = episode;
  return episode;
}

export function advanceEpisodeBeat(season: SeasonArc, eventSummary: string): boolean {
  if (!season.currentEpisode) return false;
  season.currentEpisode.completedBeats++;
  season.currentEpisode.keyEvents.push(eventSummary);

  if (season.currentEpisode.completedBeats >= season.currentEpisode.totalBeats) {
    season.currentEpisode.completedAt = Date.now();
    season.completedEpisodes++;
    season.currentEpisode = null;
    return true; // episode complete
  }
  return false;
}

export function completeSeason(narrative: NarrativeState): void {
  if (!narrative.currentSeason) return;
  narrative.currentSeason.completedAt = Date.now();
  narrative.completedSeasons.push(narrative.currentSeason);
  narrative.currentSeason = null;
}

export function buildSeasonContext(narrative: NarrativeState): string {
  if (!narrative.currentSeason) {
    return 'No active season arc. Consider starting a new season with `start_season`.';
  }

  const season = narrative.currentSeason;
  const lines = [
    `## Active Season: "${season.title}"`,
    season.description,
    `Progress: ${season.completedEpisodes}/${season.totalEpisodes} episodes`,
    '',
  ];

  if (season.keyFacts.length > 0) {
    lines.push('Key facts established:');
    for (const fact of season.keyFacts) {
      lines.push(`  - ${fact}`);
    }
    lines.push('');
  }

  if (season.currentEpisode) {
    const ep = season.currentEpisode;
    lines.push(`Current Episode ${ep.episodeNumber}: "${ep.title}"`);
    lines.push(ep.description);
    lines.push(`Beat ${ep.completedBeats + 1} of ${ep.totalBeats}`);
    if (ep.keyEvents.length > 0) {
      lines.push('Events so far:');
      for (const event of ep.keyEvents) {
        lines.push(`  - ${event}`);
      }
    }
  } else {
    lines.push('No active episode — ready to start the next one.');
  }

  if (narrative.personalArc) {
    lines.push('');
    lines.push(`Personal Arc: ${narrative.personalArc}`);
    if (narrative.personalArcProgress.length > 0) {
      lines.push('Progress:');
      for (const p of narrative.personalArcProgress.slice(-3)) {
        lines.push(`  - ${p}`);
      }
    }
  }

  return lines.join('\n');
}
