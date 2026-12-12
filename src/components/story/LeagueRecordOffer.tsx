"use client";

/**
 * The league-record demand test on the finale: a stated price, a raised hand,
 * an email. Nothing is sold here; see src/lib/league-record-interest.ts.
 */
import posthog from "posthog-js";
import { type FormEvent, useState } from "react";
import type { Provider } from "@/db/schema";
import { LEAGUE_RECORD_PRICE_USD } from "@/lib/league-record-interest";
import type { Tone } from "./model";

type Props = {
  provider: Provider;
  leagueId: string;
  season: number;
  rosterId: string;
  tone: Tone;
};

type State = "idle" | "open" | "sending" | "done";

export function LeagueRecordOffer({ provider, leagueId, season, rosterId, tone }: Props) {
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const light = tone === "light";
  const dim = light ? "text-paper-ink-dim" : "text-chalk-dim";
  const border = light ? "border-paper-ink/25" : "border-chalk/25";

  function open() {
    setState("open");
    if (posthog.__loaded) {
      posthog.capture("league_record_interest_clicked", {
        league_id: leagueId,
        roster_id: rosterId,
        season,
        price_usd: LEAGUE_RECORD_PRICE_USD,
      });
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState("sending");
    setError(null);
    const res = await fetch("/api/league-record-interest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: form.get("email"),
        website: form.get("website") || undefined,
        provider,
        leagueId,
        season,
        rosterId,
      }),
    }).catch(() => null);
    if (res?.ok) {
      setState("done");
      return;
    }
    const body = (await res?.json().catch(() => null)) as { error?: string } | null;
    setError(body?.error ?? "Couldn't save that just now. Try again in a minute.");
    setState("open");
  }

  if (state === "done") {
    return (
      <p className={`relative z-20 mt-5 text-sm ${dim}`} data-testid="league-record-done">
        You're on the list. Nobody gets charged until it exists and you say yes.
      </p>
    );
  }

  if (state === "idle") {
    return (
      <button
        type="button"
        onClick={open}
        className={`label relative z-20 mt-5 min-h-11 text-left underline underline-offset-4 ${dim}`}
      >
        Your league's whole history in one record: ${LEAGUE_RECORD_PRICE_USD} →
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="relative z-20 mt-5" data-testid="league-record-form">
      <p className={`text-sm ${dim}`}>
        Every season, every champion, every rivalry, for ${LEAGUE_RECORD_PRICE_USD} a league.
        It isn't built yet. Leave an email and you'll hear first. No charge today.
      </p>
      <div className={`mt-3 flex border ${border}`}>
        <label htmlFor="league-record-email" className="sr-only">
          Email
        </label>
        <input
          id="league-record-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@email.com"
          className="min-h-11 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none"
        />
        {/* Honeypot: hidden from people, tempting to bots. */}
        <input
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
        />
        <button
          type="submit"
          disabled={state === "sending"}
          className={`label min-h-11 px-4 ${light ? "bg-paper-ink text-paper" : "bg-chalk text-field"} disabled:opacity-60`}
        >
          I'd pay ${LEAGUE_RECORD_PRICE_USD}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-card-red">
          {error}
        </p>
      )}
    </form>
  );
}
