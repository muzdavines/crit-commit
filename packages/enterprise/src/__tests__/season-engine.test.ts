import { describe, it, expect } from 'vitest';
import { startNewSeason, startNewEpisode, advanceEpisodeBeat, completeSeason, buildSeasonContext, SEASON_TEMPLATES } from '../server/season-engine.js';
import { createDefaultNarrativeState } from '../types.js';

describe('Season Engine', () => {
  it('has at least 5 season templates', () => {
    expect(SEASON_TEMPLATES.length).toBeGreaterThanOrEqual(5);
  });

  it('starts a new season', () => {
    const narrative = createDefaultNarrativeState();
    const season = startNewSeason(narrative, 'Test Arc', 'A test season');
    expect(narrative.currentSeason).toBe(season);
    expect(season.totalEpisodes).toBe(12);
    expect(season.completedEpisodes).toBe(0);
  });

  it('starts an episode within a season', () => {
    const narrative = createDefaultNarrativeState();
    const season = startNewSeason(narrative, 'Test', 'desc');
    const episode = startNewEpisode(season, 'Ep 1', 'First episode');
    expect(season.currentEpisode).toBe(episode);
    expect(episode.episodeNumber).toBe(1);
    expect(episode.totalBeats).toBe(4);
  });

  it('advances episode beats and completes episode', () => {
    const narrative = createDefaultNarrativeState();
    const season = startNewSeason(narrative, 'Test', 'desc');
    startNewEpisode(season, 'Ep 1', 'desc');

    expect(advanceEpisodeBeat(season, 'Event 1')).toBe(false);
    expect(advanceEpisodeBeat(season, 'Event 2')).toBe(false);
    expect(advanceEpisodeBeat(season, 'Event 3')).toBe(false);
    expect(advanceEpisodeBeat(season, 'Event 4')).toBe(true); // episode complete
    expect(season.completedEpisodes).toBe(1);
    expect(season.currentEpisode).toBeNull();
  });

  it('completes a season', () => {
    const narrative = createDefaultNarrativeState();
    startNewSeason(narrative, 'Test', 'desc');
    completeSeason(narrative);
    expect(narrative.currentSeason).toBeNull();
    expect(narrative.completedSeasons).toHaveLength(1);
  });

  it('builds season context string', () => {
    const narrative = createDefaultNarrativeState();
    startNewSeason(narrative, 'Shadow Protocol', 'Romulan spies');
    narrative.currentSeason!.keyFacts.push('Agent identified');
    const context = buildSeasonContext(narrative);
    expect(context).toContain('Shadow Protocol');
    expect(context).toContain('Romulan spies');
    expect(context).toContain('Agent identified');
  });
});
