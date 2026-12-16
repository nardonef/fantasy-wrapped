import { describe, expect, it } from "vitest";
import { currentNflSeason, selectableSeasons } from "./season";

describe("currentNflSeason", () => {
  it("is the calendar year from August through December", () => {
    expect(currentNflSeason(new Date("2026-08-01T00:00:00Z"))).toBe(2026);
    expect(currentNflSeason(new Date("2026-12-13T03:00:00Z"))).toBe(2026);
  });

  it("is the previous year through the January playoffs and the offseason", () => {
    expect(currentNflSeason(new Date("2027-01-10T00:00:00Z"))).toBe(2026);
    expect(currentNflSeason(new Date("2027-07-31T23:59:59Z"))).toBe(2026);
  });
});

describe("selectableSeasons", () => {
  it("offers the current season first, then the two before it", () => {
    expect(selectableSeasons(new Date("2026-12-13T03:00:00Z"))).toEqual([2026, 2025, 2024]);
  });
});
