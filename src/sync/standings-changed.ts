import type { NormalizedLeagueBundle } from "@/providers/types";

/** What a previous sync stored for one team, as far as the story cares. */
export type StoredStanding = {
  providerRosterId: string;
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  finalRank: number | null;
};

/**
 * Whether a re-sync brought new results since the last one: another scored
 * week, a changed record or points total, or a playoff finish that resolved.
 *
 * Cached Wrapped scripts survive a re-sync on purpose (copy costs a model
 * call), but a script built mid-playoffs has to be rebuilt once the final is
 * played, or the manager who just won the title is told they're still alive.
 * A finished season re-synced with nothing new keeps its cache.
 */
export function standingsChanged(
  previousLastScoredWeek: number | null,
  previousTeams: StoredStanding[],
  bundle: NormalizedLeagueBundle,
): boolean {
  if (previousLastScoredWeek !== bundle.league.lastScoredWeek) return true;
  if (previousTeams.length !== bundle.teams.length) return true;
  const byRoster = new Map(previousTeams.map((t) => [t.providerRosterId, t]));
  return bundle.teams.some((t) => {
    const prev = byRoster.get(t.providerRosterId);
    return (
      !prev ||
      prev.wins !== t.wins ||
      prev.losses !== t.losses ||
      prev.ties !== t.ties ||
      prev.pointsFor !== t.pointsFor ||
      prev.finalRank !== t.finalRank
    );
  });
}
