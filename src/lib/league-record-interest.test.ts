import { describe, expect, it, vi } from "vitest";
import { handleLeagueRecordInterest } from "./league-record-interest";

const valid = {
  email: "  Manager@Example.com ",
  provider: "sleeper",
  leagueId: "1269125082375008256",
  season: 2025,
  rosterId: "5",
};

describe("handleLeagueRecordInterest", () => {
  it("records a normalized email with the league it came from", async () => {
    const record = vi.fn().mockResolvedValue(undefined);
    const result = await handleLeagueRecordInterest(valid, { record });
    expect(result).toEqual({ ok: true });
    expect(record).toHaveBeenCalledWith({
      email: "manager@example.com",
      provider: "sleeper",
      leagueId: "1269125082375008256",
      season: 2025,
      rosterId: "5",
    });
  });

  it("rejects a malformed email without recording it", async () => {
    const record = vi.fn();
    const result = await handleLeagueRecordInterest(
      { ...valid, email: "not-an-email" },
      { record },
    );
    expect(result).toEqual({ ok: false, status: 400, error: "That email doesn't look right." });
    expect(record).not.toHaveBeenCalled();
  });

  it("rejects a body missing the league", async () => {
    const record = vi.fn();
    const { leagueId: _leagueId, ...rest } = valid;
    const result = await handleLeagueRecordInterest(rest, { record });
    expect(result.ok).toBe(false);
    expect(record).not.toHaveBeenCalled();
  });

  it("rejects a non-object body", async () => {
    const record = vi.fn();
    expect((await handleLeagueRecordInterest(null, { record })).ok).toBe(false);
    expect(record).not.toHaveBeenCalled();
  });

  it("answers a tripped honeypot like success but records nothing", async () => {
    const record = vi.fn();
    const result = await handleLeagueRecordInterest({ ...valid, website: "spam" }, { record });
    expect(result).toEqual({ ok: true });
    expect(record).not.toHaveBeenCalled();
  });

  it("reports a failed write instead of claiming success", async () => {
    const record = vi.fn().mockRejectedValue(new Error("network"));
    const result = await handleLeagueRecordInterest(valid, { record });
    expect(result).toEqual({
      ok: false,
      status: 502,
      error: "Couldn't save that just now. Try again in a minute.",
    });
  });
});
