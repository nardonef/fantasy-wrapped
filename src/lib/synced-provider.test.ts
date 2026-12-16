import { describe, expect, it } from "vitest";
import { isSyncedProvider } from "./synced-provider";

describe("isSyncedProvider", () => {
  it("accepts the providers that sync", () => {
    expect(isSyncedProvider("sleeper")).toBe(true);
    expect(isSyncedProvider("yahoo")).toBe(true);
  });

  it("rejects ESPN (no adapter yet) and anything else", () => {
    expect(isSyncedProvider("espn")).toBe(false);
    expect(isSyncedProvider("Sleeper")).toBe(false);
    expect(isSyncedProvider("")).toBe(false);
  });
});
