/**
 * The NFL season a date belongs to. A season is named for the year it kicks
 * off and runs through the January playoffs, so until August a date still
 * belongs to the previous year's season. Read in UTC so the server and the
 * browser agree on the boundary.
 */
export function currentNflSeason(now: Date = new Date()): number {
  const year = now.getUTCFullYear();
  return now.getUTCMonth() >= 7 ? year : year - 1;
}

/** The seasons the landing page offers, newest (the current one) first. */
export function selectableSeasons(now: Date = new Date(), count = 3): number[] {
  const current = currentNflSeason(now);
  return Array.from({ length: count }, (_, i) => current - i);
}
