import { NextResponse } from "next/server";
import {
  handleLeagueRecordInterest,
  LEAGUE_RECORD_INTEREST_EVENT,
  LEAGUE_RECORD_PRICE_USD,
} from "@/lib/league-record-interest";
import { captureServerEvent, wrappedDistinctId } from "@/lib/posthog-server";
import { pruneRateLimitWindows, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const SUBMISSIONS_PER_WINDOW = 5;
const WINDOW_MS = 10 * 60 * 1000;

/**
 * Records a manager's email against the league-record offer on the finale.
 * Charges nothing. See src/lib/league-record-interest.ts for why this is a
 * PostHog event and not a table.
 */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  pruneRateLimitWindows();
  const limit = rateLimit(`league-record-interest:${ip}`, SUBMISSIONS_PER_WINDOW, WINDOW_MS);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many tries. Give it a few minutes." },
      { status: 429, headers: { "retry-after": String(limit.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const result = await handleLeagueRecordInterest(body, {
    record: async (i) => {
      // captureServerEvent silently skips when PostHog isn't configured;
      // here that would drop an email the manager thinks we kept.
      if (!process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN) {
        throw new Error("PostHog is not configured");
      }
      await captureServerEvent(
        LEAGUE_RECORD_INTEREST_EVENT,
        wrappedDistinctId(i.provider, i.leagueId, i.season, i.rosterId),
        {
          email: i.email,
          provider: i.provider,
          league_id: i.leagueId,
          season: i.season,
          roster_id: i.rosterId,
          price_usd: LEAGUE_RECORD_PRICE_USD,
        },
        { league: i.leagueId },
      );
    },
  });
  if (result.ok) return NextResponse.json({ ok: true });
  return NextResponse.json({ error: result.error }, { status: result.status });
}
