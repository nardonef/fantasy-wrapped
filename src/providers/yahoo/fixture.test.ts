import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { NormalizedLeagueBundle } from "@/providers/types";
import { createFixtureYahooApi, fetchYahooLeagueBundle, findOwnedRosterId } from ".";

// Blake's Shoes 2025, recorded from the live Yahoo API with scripts/record-yahoo-fixture.ts.
// The hand-built payloads in the other tests missed live-only quirks; this one is the truth.
const LEAGUE_KEY = "461.l.543958";
const FIXTURE_DIR = path.join(__dirname, "../../../fixtures/yahoo", LEAGUE_KEY);

describe("Yahoo adapter on a recorded real league", () => {
  let bundle: NormalizedLeagueBundle;
  beforeAll(async () => {
    bundle = await fetchYahooLeagueBundle(createFixtureYahooApi(FIXTURE_DIR), LEAGUE_KEY);
  });

  it("reads every team's key and standings despite Yahoo's [] padding", () => {
    expect(bundle.teams).toHaveLength(12);
    expect(bundle.teams.find((t) => t.providerRosterId === "9")).toMatchObject({
      displayName: "Peter is Corrupt",
      wins: 9,
      losses: 5,
      pointsFor: 1481.28,
    });
  });

  it("reads every week's scoreboard, including playoff and consolation games", () => {
    expect(bundle.matchups).toHaveLength(98);
    expect(bundle.matchups.filter((m) => m.isPlayoff)).toHaveLength(14);
    expect(bundle.matchups.find((m) => m.week === 1 && m.teamB === "9")).toMatchObject({
      teamA: "6",
      teamAScore: 82.08,
      teamBScore: 97.58,
    });
  });

  it("player weeks add up to the matchup score", () => {
    const starters = bundle.playerWeeks.filter(
      (p) => p.providerRosterId === "9" && p.week === 1 && p.started,
    );
    expect(starters.reduce((sum, p) => sum + p.points, 0)).toBeCloseTo(97.58, 2);
  });

  it("splits add/drop pickups into waiver and free-agent moves", () => {
    const counts: Record<string, number> = {};
    for (const tx of bundle.transactions) counts[tx.type] = (counts[tx.type] ?? 0) + 1;
    expect(counts).toEqual({ waiver: 140, free_agent: 226, trade: 10, commissioner: 1 });
  });

  it("finds the signed-in user's team even though Yahoo hides every guid", () => {
    expect(bundle.teams.every((t) => t.providerUserId === null)).toBe(true);
    expect(findOwnedRosterId(bundle.teams)).toBe("9");
  });

  it("reads the draft", () => {
    expect(bundle.draftPicks).toHaveLength(192);
  });
});
