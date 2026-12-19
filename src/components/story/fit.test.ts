import { describe, expect, it } from "vitest";
import { fitScale } from "./fit";

describe("fitScale", () => {
  it("leaves a card that fits at full size", () => {
    expect(fitScale(500, 400)).toBe(1);
    expect(fitScale(500, 500)).toBe(1);
  });

  it("shrinks an overflowing card to exactly fit", () => {
    expect(fitScale(400, 500)).toBeCloseTo(0.8);
  });

  it("never shrinks past the floor", () => {
    expect(fitScale(100, 500)).toBe(0.6);
    expect(fitScale(100, 500, 0.5)).toBe(0.5);
  });

  it("treats an unmeasured card as fitting", () => {
    expect(fitScale(400, 0)).toBe(1);
  });
});
