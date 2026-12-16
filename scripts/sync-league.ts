/**
 * Sync a Sleeper league into Postgres from the live API or from fixtures.
 *
 * Usage:
 *   pnpm tsx scripts/sync-league.ts <leagueId>                     # live API
 *   pnpm tsx scripts/sync-league.ts --fixtures <leagueId>          # recorded fixtures
 *   pnpm tsx scripts/sync-league.ts --fixtures --yahoo <leagueKey> # recorded Yahoo fixtures
 */
import "dotenv/config";
import path from "node:path";
import { db } from "@/db";
import {
  createFixtureSleeperApi,
  createHttpSleeperApi,
  fetchSleeperLeagueBundle,
} from "@/providers/sleeper";
import { createFixtureYahooApi, fetchYahooLeagueBundle } from "@/providers/yahoo";
import { persistBundle } from "@/sync/persist";
import { writeTeamSeasonStats } from "@/sync/team-season-stats";

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const useFixtures = args.includes("--fixtures");
  const yahoo = args.includes("--yahoo");
  const leagueId = args.filter((a) => !a.startsWith("--"))[0];
  if (!leagueId) {
    console.error("Usage: pnpm tsx scripts/sync-league.ts [--fixtures] <leagueId>");
    process.exit(1);
  }

  if (yahoo && !useFixtures) {
    console.error("Yahoo needs a user's OAuth token; only --fixtures is supported here.");
    process.exit(1);
  }
  const bundle = yahoo
    ? await fetchYahooLeagueBundle(
        createFixtureYahooApi(path.join("fixtures", "yahoo", leagueId)),
        leagueId,
      )
    : await fetchSleeperLeagueBundle(
        useFixtures
          ? createFixtureSleeperApi(path.join("fixtures", "sleeper", leagueId))
          : createHttpSleeperApi(),
        leagueId,
      );
  const { leagueId: dbId, teamIdByRoster } = await persistBundle(db, bundle);
  await writeTeamSeasonStats(db, bundle, teamIdByRoster);
  console.log(
    `Synced ${bundle.league.name} (${bundle.league.season}) → leagues.id=${dbId}: ` +
      `${bundle.teams.length} teams, ${bundle.matchups.length} matchups, ` +
      `${bundle.playerWeeks.length} player-weeks, ${bundle.transactions.length} transactions`,
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
