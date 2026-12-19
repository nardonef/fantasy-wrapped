import { describe, expect, it } from "vitest";
import { groupYahooLeagues, type YahooLeagueOption } from "./yahoo-league-groups";

function league(
  leagueKey: string,
  name: string,
  season: number,
  previousLeagueKey: string | null = null,
): YahooLeagueOption {
  return { leagueKey, name, season, teams: 12, previousLeagueKey };
}

describe("groupYahooLeagues", () => {
  it("sections seasons by Yahoo's renew chain, newest season first", () => {
    const groups = groupYahooLeagues([
      league("449.l.1", "Blake's Shoes", 2024, "423.l.1"),
      league("423.l.1", "Blake's Shoes", 2023),
      league("461.l.1", "Blake's Shoes", 2025, "449.l.1"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].title).toBe("Blake's Shoes");
    expect(groups[0].leagues.map((l) => l.season)).toEqual([2025, 2024, 2023]);
  });

  it("keeps a renamed league together and titles it with the newest name", () => {
    const groups = groupYahooLeagues([
      league("423.l.1", "Old Name", 2023),
      league("449.l.1", "New Name", 2024, "423.l.1"),
    ]);
    expect(groups).toEqual([
      {
        title: "New Name",
        leagues: [
          expect.objectContaining({ season: 2024 }),
          expect.objectContaining({ season: 2023 }),
        ],
      },
    ]);
  });

  it("keeps different leagues apart even when they share a name", () => {
    const groups = groupYahooLeagues([
      league("449.l.1", "Work League", 2024),
      league("449.l.2", "Work League", 2024),
    ]);
    expect(groups).toHaveLength(2);
  });

  it("orders sections by their newest season, then by title", () => {
    const groups = groupYahooLeagues([
      league("423.l.5", "Retired League", 2023),
      league("461.l.2", "Zebra League", 2025),
      league("461.l.1", "Alpha League", 2025),
    ]);
    expect(groups.map((g) => g.title)).toEqual(["Alpha League", "Zebra League", "Retired League"]);
  });

  it("ignores renew links to seasons that aren't in the list", () => {
    const groups = groupYahooLeagues([league("461.l.1", "Solo", 2025, "449.l.404")]);
    expect(groups).toEqual([
      { title: "Solo", leagues: [expect.objectContaining({ season: 2025 })] },
    ]);
  });
});
