import { describe, expect, it } from "vitest";
import type { CardScript, WrappedCard } from "@/engine";
import { allInsights } from "@/engine/insights";
import { FALLBACK_TITLES, fallbackCopy } from "./fallback";
import type { WrappedCopy } from "./schema";
import { OPTIONAL_FACT_KEYS, validateCardCopy } from "./validate";
import { buildPrompt, shouldCacheCopy, writeCopy } from "./writer";

const card = (facts: WrappedCard["facts"]): WrappedCard => ({
  insightId: "test-card",
  category: "regret",
  headline: "working headline",
  facts,
});

describe("validateCardCopy", () => {
  it("passes when all numbers appear verbatim", () => {
    const c = card({ totalBenchPoints: 504.6, perWeek: 36, leagueRank: 1 });
    const result = validateCardCopy(c, {
      title: "504.6 points, wasted",
      body: "That is 36 a week you left sitting there.",
    });
    expect(result.valid).toBe(true);
  });

  it("fails when a number is rounded or missing", () => {
    const c = card({ totalBenchPoints: 504.6 });
    const result = validateCardCopy(c, { title: "505 points wasted", body: "Roughly." });
    expect(result.valid).toBe(false);
    expect(result.missing).toEqual(["504.6"]);
  });

  it("does not accept a number embedded in a longer number", () => {
    const c = card({ margin: 24 });
    expect(validateCardCopy(c, { title: "Lost by 124", body: "" }).valid).toBe(false);
    expect(validateCardCopy(c, { title: "Lost by 24.5", body: "" }).valid).toBe(false);
    expect(validateCardCopy(c, { title: "Lost by 24", body: "" }).valid).toBe(true);
  });

  it("requires records verbatim and ignores flags and small numbers", () => {
    const c = card({ actualRecord: "4-10", costTheGame: true, week: 1 });
    expect(validateCardCopy(c, { title: "You went 4-10", body: "" }).valid).toBe(true);
    expect(validateCardCopy(c, { title: "You went 10-4", body: "" }).valid).toBe(false);
  });

  // Real Haiku output from production scripts that used to fail validation.
  it("accepts small whole numbers spelled out as cardinals or ordinals", () => {
    expect(
      validateCardCopy(card({ pointsForRank: 3 }), { title: "Third in points", body: "" }).valid,
    ).toBe(true);
    expect(
      validateCardCopy(card({ flippableLosses: 2 }), { title: "Two losses already won", body: "" })
        .valid,
    ).toBe(true);
    expect(
      validateCardCopy(card({ length: 4, fromWeek: 2, toWeek: 5 }), {
        title: "Weeks 2–5: four straight losses",
        body: "",
      }).valid,
    ).toBe(true);
    expect(
      validateCardCopy(card({ weeklyRank: 2 }), {
        title: "",
        body: "You scored the second-best week in the league.",
      }).valid,
    ).toBe(true);
  });

  it("rejects numbers the facts don't carry", () => {
    // Live copy, roster 9: a percentile written as a count larger than the pool.
    const luck = card({ percentile: 98, poolSize: 88 });
    expect(
      validateCardCopy(luck, {
        title: "Luckier than 98 percent of everyone",
        body: "88 team-seasons tracked. You beat 98 of them in schedule luck alone.",
      }).valid,
    ).toBe(true); // every number is in the facts; phrasing is the prompt's job
    // Live copy, roster 5: an invented count.
    const result = validateCardCopy(card({ percentile: 95, poolSize: 88 }), {
      title: "Worse bench management than 95% tracked",
      body: "Out of 88 comparable team-seasons, only 5 wasted more points on their bench than you did.",
    });
    expect(result).toMatchObject({ valid: false, unknown: ["5"] });
  });

  it("allows numbers inside names, ordinals of known numbers, and records from string facts", () => {
    expect(
      validateCardCopy(card({ record: "12-2", finalMargin: 12.6, champion: "2KSports" }), {
        title: "One game from the title. 2KSports took it.",
        body: "You went 12-2 and finished 2nd. You lost the final by 12.6.",
      }).valid,
    ).toBe(true);
    expect(
      validateCardCopy(card({ finalRank: 7 }), { title: "7th, somehow", body: "Week 7 too." })
        .valid,
    ).toBe(true);
    expect(
      validateCardCopy(card({ finalRank: 7 }), { title: "7th, somehow", body: "Week 9 too." }),
    ).toMatchObject({ valid: false, unknown: ["9"] });
  });

  it("still rejects the wrong word, words inside other words, and words for big or decimal numbers", () => {
    expect(validateCardCopy(card({ rank: 3 }), { title: "Fourth in points", body: "" }).valid).toBe(
      false,
    );
    // "four" must not match inside "fourteen".
    expect(validateCardCopy(card({ length: 4 }), { title: "Fourteen weeks", body: "" }).valid).toBe(
      false,
    );
    expect(
      validateCardCopy(card({ points: 21 }), { title: "Twenty-one points", body: "" }).valid,
    ).toBe(false);
    expect(validateCardCopy(card({ avg: 2.5 }), { title: "Two and a half", body: "" }).valid).toBe(
      false,
    );
  });

  it("does not require context-only facts the layout already shows", () => {
    const global = card({ poolSize: 88, direction: "brag", percentile: 81 });
    expect(
      validateCardCopy(global, { title: "Beats 81% of all tracked seasons", body: "" }).valid,
    ).toBe(true);
    expect(validateCardCopy(global, { title: "Beats most seasons", body: "" }).missing).toEqual([
      "81",
    ]);

    const summary = card({
      record: "8-6",
      pointsFor: 1929,
      pointsForRank: 3,
      finalRank: 6,
      standingsRank: 3,
      leagueSize: 10,
    });
    expect(
      validateCardCopy(summary, {
        title: "8-6, 1929 points, 6th place",
        body: "Third in points. Sixth when it counted.",
      }).valid,
    ).toBe(true);
  });
});

const script: CardScript = {
  engineVersion: "0.1.0",
  leagueName: "Test League",
  season: 2025,
  rosterId: "1",
  managerName: "TestManager",
  teamName: null,
  cards: [
    {
      insightId: "season-summary",
      category: "identity",
      headline: "4-10. 1394.4 points. 10th place.",
      facts: { record: "4-10", pointsFor: 1394.4 },
    },
    {
      insightId: "flippable-losses",
      category: "regret",
      headline: "6 of your losses were already wins",
      facts: { flippableLosses: 6, actualRecord: "4-10" },
    },
  ],
  archetype: {
    id: "the-saboteur",
    name: "The Saboteur",
    evidence: [
      { key: "benchPointsWasted", value: 504.6 },
      { key: "actualRecord", value: "4-10" },
    ],
  },
};

const goodCopy: WrappedCopy = {
  cards: [
    {
      insightId: "season-summary",
      title: "The season on paper",
      body: "4-10 with 1394.4 points. The paper was not kind.",
    },
    {
      insightId: "flippable-losses",
      title: "Six wins, still on your bench",
      body: "6 of your losses were wins with the right lineup. You went 4-10 anyway.",
    },
  ],
  archetype: { title: "The Saboteur", body: "504.6 points dead on the bench. 4-10." },
};

const usage = {
  inputTokens: 2000,
  outputTokens: 500,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
};

describe("writeCopy", () => {
  it("returns generated copy when validation passes", async () => {
    const result = await writeCopy(script, async () => ({ copy: goodCopy, usage }));
    expect(result.usedFallback).toBe(false);
    expect(result.copy.cards[1].title).toBe("Six wins, still on your bench");
  });

  it("retries with feedback, then salvages per-card with fallback", async () => {
    const badCopy: WrappedCopy = {
      ...goodCopy,
      cards: [
        goodCopy.cards[0],
        {
          insightId: "flippable-losses",
          title: "Some losses were winnable",
          body: "You went 4-10.", // missing the "6"
        },
      ],
    };
    const prompts: string[] = [];
    const result = await writeCopy(script, async (prompt) => {
      prompts.push(prompt);
      return { copy: badCopy, usage };
    });
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain("missing the exact numbers: 6");
    expect(result.usedFallback).toBe(true);
    // Valid card kept from generation; broken card fell back to the headline.
    expect(result.copy.cards[0].title).toBe("The season on paper");
    expect(result.copy.cards[1].body).toBe("6 of your losses were already wins");
  });

  it("falls back entirely when generation throws, and records why", async () => {
    const result = await writeCopy(script, async () => {
      throw new Error("api down");
    });
    expect(result.usedFallback).toBe(true);
    expect(result.model).toBe("fallback");
    expect(result.copy.cards).toHaveLength(2);
    // The reason used to be swallowed, which made a bad key look like no key.
    expect(result.telemetry.error).toBe("api down");
    expect(result.telemetry.fellBack).toEqual(["season-summary", "flippable-losses"]);
  });

  it("reports tokens, attempts and cost so a generation is accountable", async () => {
    const result = await writeCopy(script, async () => ({ copy: goodCopy, usage }));
    expect(result.telemetry.attempts).toBe(1);
    expect(result.telemetry.inputTokens).toBe(2000);
    expect(result.telemetry.outputTokens).toBe(500);
    expect(result.telemetry.error).toBeNull();
    expect(result.telemetry.fellBack).toEqual([]);
    expect(result.telemetry.durationMs).toBeGreaterThanOrEqual(0);
    // Haiku 4.5: $1/M in, $5/M out — 2000 in + 500 out.
    expect(result.telemetry.estimatedCostUsd).toBeCloseTo(0.002 + 0.0025, 6);
  });

  it("bills a retry too, rather than reporting only the last attempt", async () => {
    const badCopy: WrappedCopy = {
      ...goodCopy,
      cards: [goodCopy.cards[0], { insightId: "flippable-losses", title: "x", body: "y" }],
    };
    const result = await writeCopy(script, async () => ({ copy: badCopy, usage }));
    expect(result.telemetry.attempts).toBe(2);
    expect(result.telemetry.inputTokens).toBe(4000);
    expect(result.telemetry.outputTokens).toBe(1000);
  });

  it("builds a prompt embedding the tone guide and exact facts", () => {
    const prompt = buildPrompt(script);
    expect(prompt).toContain("Tone Guide");
    expect(prompt).toContain("504.6");
    expect(prompt).toContain("TestManager");
  });

  it("tells the model which facts are optional and what the summary ranks mean", () => {
    const prompt = buildPrompt(script);
    for (const key of OPTIONAL_FACT_KEYS) expect(prompt).toContain(key);
    expect(prompt).toContain("`standingsRank` is the regular-season standings position");
    expect(prompt).toContain("never as an entry in `cards`");
  });
});

describe("shouldCacheCopy", () => {
  const badSecondCard: WrappedCopy = {
    ...goodCopy,
    cards: [goodCopy.cards[0], { insightId: "flippable-losses", title: "x", body: "y" }],
  };

  it("caches clean generated copy", async () => {
    const result = await writeCopy(script, async () => ({ copy: goodCopy, usage }));
    expect(shouldCacheCopy(result, script)).toBe(true);
  });

  // Not caching a partial salvage made every later view pay for another
  // generation that usually failed the same way.
  it("caches a partial salvage where only some cards fell back", async () => {
    const result = await writeCopy(script, async () => ({ copy: badSecondCard, usage }));
    expect(result.usedFallback).toBe(true);
    expect(shouldCacheCopy(result, script)).toBe(true);
  });

  it("does not cache when generation threw, so a fixed key gets another try", async () => {
    const result = await writeCopy(script, async () => {
      throw new Error("invalid x-api-key");
    });
    expect(shouldCacheCopy(result, script)).toBe(false);
  });

  it("does not cache when every card fell back", async () => {
    const allBad: WrappedCopy = {
      ...goodCopy,
      cards: script.cards.map((c) => ({ insightId: c.insightId, title: "x", body: "y" })),
    };
    const result = await writeCopy(script, async () => ({ copy: allBad, usage }));
    expect(result.telemetry.fellBack).toHaveLength(script.cards.length);
    expect(shouldCacheCopy(result, script)).toBe(false);
  });
});

describe("fallbackCopy", () => {
  it("ships headlines as bodies with archetype evidence", () => {
    const fb = fallbackCopy(script);
    expect(fb.cards[1].body).toBe("6 of your losses were already wins");
    expect(fb.archetype.title).toBe("The Saboteur");
    expect(fb.archetype.body).toContain("504.6");
  });
});

describe("FALLBACK_TITLES", () => {
  // "season-summary" is deliberately excluded: fallbackCopy() special-cases
  // it to "The season on paper" before ever consulting this map.
  const shippable = allInsights.map((m) => m.id);

  it("titles every insight the engine can ship", () => {
    const mapped = new Set(Object.keys(FALLBACK_TITLES));
    // Two cards sharing a title is invisible in a diff but not in the app —
    // the global category ships 2 cards back-to-back every time, so a
    // missing entry here silently duplicates "For the record".
    expect(shippable.filter((id) => !mapped.has(id))).toEqual([]);
  });

  it("titles nothing the engine cannot produce", () => {
    const shippableSet = new Set(shippable);
    expect(Object.keys(FALLBACK_TITLES).filter((id) => !shippableSet.has(id))).toEqual([]);
  });

  it("gives the two global cards that always ship together distinct titles", () => {
    const globalIds = allInsights.filter((m) => m.category === "global").map((m) => m.id);
    const titles = globalIds.map((id) => FALLBACK_TITLES[id]);
    expect(new Set(titles).size).toBe(titles.length);
  });
});
