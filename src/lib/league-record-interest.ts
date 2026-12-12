import { z } from "zod";

/**
 * Demand test for a paid "league record" (a yearly, all-seasons history of
 * one league). The finale offers it at a stated price; this records who says
 * they'd pay. Nothing is sold and nobody is charged: the point is to learn
 * whether managers raise their hand at a real price before anything is built.
 *
 * Interest is stored as a PostHog event rather than a table on purpose:
 * preview deploys run migrations against the shared production database (see
 * STATUS.md), so a test this small shouldn't need a schema change.
 */
export const LEAGUE_RECORD_PRICE_USD = 10;

export const LEAGUE_RECORD_INTEREST_EVENT = "league_record_interest_submitted";

const schema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()).pipe(z.string().max(254)),
  provider: z.enum(["sleeper", "yahoo", "espn"]),
  leagueId: z.string().trim().min(1).max(64),
  season: z.coerce.number().int().min(2000).max(2100),
  rosterId: z.string().trim().min(1).max(64),
  /** Honeypot: a field real users never see. Anything in it is a bot. */
  website: z.string().max(0).optional(),
});

export type LeagueRecordInterest = Omit<z.infer<typeof schema>, "website">;

export type InterestResult = { ok: true } | { ok: false; status: number; error: string };

export async function handleLeagueRecordInterest(
  body: unknown,
  deps: { record: (interest: LeagueRecordInterest) => Promise<void> },
): Promise<InterestResult> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const honeypot = parsed.error.issues.some((i) => i.path[0] === "website");
    // A tripped honeypot gets the same answer as success, so a bot learns nothing.
    if (honeypot) return { ok: true };
    const badEmail = parsed.error.issues.some((i) => i.path[0] === "email");
    return {
      ok: false,
      status: 400,
      error: badEmail ? "That email doesn't look right." : "Something's missing from that request.",
    };
  }
  const { website: _website, ...interest } = parsed.data;
  try {
    await deps.record(interest);
  } catch {
    return { ok: false, status: 502, error: "Couldn't save that just now. Try again in a minute." };
  }
  return { ok: true };
}
