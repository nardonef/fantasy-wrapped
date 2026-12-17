import path from "node:path";
import { describe, expect, it } from "vitest";
import { fallbackCopy } from "@/copy/fallback";
import { computeSeasonFacts, generateCardScript } from "@/engine";
import { createFixtureSleeperApi, fetchSleeperLeagueBundle } from "@/providers/sleeper";
import { createFixtureYahooApi, fetchYahooLeagueBundle } from "@/providers/yahoo";
import { buildStoryCards } from "./model";

/**
 * The UI-layer equivalent of the engine's golden files. Any change to the
 * layout mapping, the tone rules or what a layout chooses to show turns up
 * here as a reviewable diff across every manager in both fixture leagues.
 *
 * Copy (title/body) is deliberately excluded — it belongs to the copy layer's
 * own tests, and including it would bury layout changes in prose churn.
 */

const LEAGUES = ["1269125082375008256", "1257059475584471040"];

describe.each(LEAGUES)("story cards for league %s", (leagueId) => {
  it("matches the golden snapshot", async () => {
    const bundle = await fetchSleeperLeagueBundle(
      createFixtureSleeperApi(path.join(__dirname, "../../../fixtures/sleeper", leagueId)),
      leagueId,
    );
    const facts = computeSeasonFacts(bundle);

    const rendered = Object.keys(facts.teams)
      .sort((a, b) => Number(a) - Number(b))
      .map((rosterId) => {
        const script = generateCardScript(facts, rosterId, {});
        const cards = buildStoryCards(script, fallbackCopy(script), facts.teams[rosterId], facts);
        return {
          manager: script.managerName,
          archetype: script.archetype.name,
          cards: cards.map((c) => ({
            key: c.key,
            kicker: c.kicker,
            layout: c.layout,
            tone: c.tone,
            ghost: c.ghost,
            view: c.view,
          })),
        };
      });

    await expect(JSON.stringify(rendered, null, 2)).toMatchFileSnapshot(
      `__golden__/${leagueId}.json`,
    );
  });
});

// Blake's Shoes 2025 (Yahoo): team 9 was 4th in the regular season but finished 5th after
// the playoffs. The card's subtitle says "5th place", so the Finish row must agree.
describe("season-summary Finish row", () => {
  it("shows the final finish, not the regular-season standing", async () => {
    const leagueKey = "461.l.543958";
    const bundle = await fetchYahooLeagueBundle(
      createFixtureYahooApi(path.join(__dirname, "../../../fixtures/yahoo", leagueKey)),
      leagueKey,
    );
    const facts = computeSeasonFacts(bundle);
    expect(facts.teams["9"]).toMatchObject({ standingsRank: 4, finalRank: 5 });

    const script = generateCardScript(facts, "9", {});
    const cards = buildStoryCards(script, fallbackCopy(script), facts.teams["9"], facts);
    const summary = cards.find((c) => c.key.endsWith("-season-summary"));
    expect(summary?.view.rows).toContainEqual(
      expect.objectContaining({ label: "Finish", value: "5th of 12" }),
    );
  });
});

// Lonely Fans 2025 (Sleeper): roster 5 was last (10th) in the regular season but
// won the consolation bracket for 7th. The summary card says 7th; the finish
// card must label its 10th as the regular season and show the same final 7th.
describe("playoff-story finish card", () => {
  it("labels a regular-season last place and agrees with the summary's final finish", async () => {
    const leagueId = "1269125082375008256";
    const bundle = await fetchSleeperLeagueBundle(
      createFixtureSleeperApi(path.join(__dirname, "../../../fixtures/sleeper", leagueId)),
      leagueId,
    );
    const facts = computeSeasonFacts(bundle);
    expect(facts.teams["5"]).toMatchObject({ standingsRank: 10, finalRank: 7 });

    const script = generateCardScript(facts, "5", {});
    const finish = script.cards.find((c) => c.insightId === "playoff-story");
    expect(finish?.headline).toBe("Last in the regular season. 4-10.");

    const cards = buildStoryCards(script, fallbackCopy(script), facts.teams["5"], facts);
    const card = cards.find((c) => c.key.endsWith("-playoff-story"));
    expect(card?.view).toMatchObject({ hero: "10th", heroLabel: "Regular-season finish" });
    expect(card?.view.pair).toContainEqual(
      expect.objectContaining({ label: "Final finish", value: "7th" }),
    );
    const summary = cards.find((c) => c.key.endsWith("-season-summary"));
    expect(summary?.view.rows).toContainEqual(
      expect.objectContaining({ label: "Finish", value: "7th of 10" }),
    );
  });
});
