import { describe, expect, it } from "vitest";
import type { NormalizedLeagueBundle } from "@/providers/types";
import { standingsChanged, type StoredStanding } from "./standings-changed";

const stored: StoredStanding[] = [
  { providerRosterId: "1", wins: 10, losses: 4, ties: 0, pointsFor: 1700.5, finalRank: null },
  { providerRosterId: "2", wins: 4, losses: 10, ties: 0, pointsFor: 1400.25, finalRank: null },
];

function bundle(
  lastScoredWeek: number | null,
  teams: StoredStanding[] = stored,
): NormalizedLeagueBundle {
  // Only the fields the comparison reads; the rest of the bundle is irrelevant here.
  return { league: { lastScoredWeek }, teams } as unknown as NormalizedLeagueBundle;
}

describe("standingsChanged", () => {
  it("is false when a re-sync brings nothing new", () => {
    expect(standingsChanged(16, stored, bundle(16))).toBe(false);
  });

  it("is true when another week has been scored", () => {
    expect(standingsChanged(16, stored, bundle(17))).toBe(true);
  });

  it("is true when a playoff finish resolves in the same week", () => {
    const resolved = stored.map((t) => ({ ...t, finalRank: t.providerRosterId === "1" ? 1 : 2 }));
    expect(standingsChanged(17, stored, bundle(17, resolved))).toBe(true);
  });

  it("is true when a points total moves", () => {
    const corrected = stored.map((t, i) => (i === 0 ? { ...t, pointsFor: 1702.1 } : t));
    expect(standingsChanged(16, stored, bundle(16, corrected))).toBe(true);
  });

  it("is true when a team is new to the league", () => {
    const grown = [...stored, { ...stored[0], providerRosterId: "3" }];
    expect(standingsChanged(16, stored, bundle(16, grown))).toBe(true);
  });
});
