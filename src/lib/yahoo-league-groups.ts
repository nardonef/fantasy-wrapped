/** One league-season from /api/yahoo/leagues. Yahoo gives every season its own league key. */
export type YahooLeagueOption = {
  leagueKey: string;
  name: string;
  season: number;
  teams: number;
  /** Last season's league key, from Yahoo's `renew` field, when the league was renewed. */
  previousLeagueKey: string | null;
};

export type YahooLeagueGroup = { title: string; leagues: YahooLeagueOption[] };

/**
 * Sections a user's league-seasons by league, following Yahoo's renew chain rather than
 * the name, so a league renamed between seasons stays one section and two different
 * leagues that share a name stay apart. Seasons run newest first; sections are ordered by
 * their newest season and titled with that season's name.
 */
export function groupYahooLeagues(leagues: YahooLeagueOption[]): YahooLeagueGroup[] {
  const byKey = new Map(leagues.map((l) => [l.leagueKey, l]));

  function oldestSeasonKey(league: YahooLeagueOption): string {
    let current = league;
    const seen = new Set<string>();
    while (current.previousLeagueKey && !seen.has(current.leagueKey)) {
      seen.add(current.leagueKey);
      const previous = byKey.get(current.previousLeagueKey);
      if (!previous) break;
      current = previous;
    }
    return current.leagueKey;
  }

  const chains = new Map<string, YahooLeagueOption[]>();
  for (const league of leagues) {
    const root = oldestSeasonKey(league);
    chains.set(root, [...(chains.get(root) ?? []), league]);
  }

  return [...chains.values()]
    .map((chain) => {
      const sorted = [...chain].sort((a, b) => b.season - a.season);
      return { title: sorted[0].name, leagues: sorted };
    })
    .sort((a, b) => b.leagues[0].season - a.leagues[0].season || a.title.localeCompare(b.title));
}
