"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { PendingStoryOverlay } from "@/components/PendingStoryOverlay";
import { claimStory } from "@/lib/claimed-stories";

type League = { leagueId: string; name: string; season: number; status: string; teams: number };
type SyncedTeam = {
  rosterId: string;
  displayName: string;
  teamName: string | null;
  record: string;
};
type Synced = {
  leagueId: string;
  season: number;
  name: string;
  teams: SyncedTeam[];
  /** The syncing user's own roster, when Sleeper's owner id matched one. */
  yourRosterId: string | null;
};

type Phase =
  | { step: "user" }
  | { step: "leagues"; leagues: League[] }
  | { step: "syncing"; leagueName: string }
  | { step: "teams"; synced: Synced };

const EASE = [0.16, 1, 0.3, 1] as const;

/** Every list on this page is hairline-ruled rather than boxed. */
const LIST = "mt-3 divide-y divide-chalk/12 border-y border-chalk/12";

type Provider = "sleeper" | "yahoo";
const PROVIDER_STORAGE_KEY = "wrapped:lastProvider";

/**
 * `seasons` comes from the server, newest first, so the server-rendered markup
 * and the client's first render agree on which season is selected.
 */
export function LandingFlow({ seasons }: { seasons: number[] }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ step: "user" });
  const [provider, setProviderState] = useState<Provider>("sleeper");
  const [username, setUsername] = useState("");
  const [season, setSeason] = useState(seasons[0]);
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [yahooError, setYahooError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sleeperTabRef = useRef<HTMLButtonElement>(null);
  const yahooTabRef = useRef<HTMLButtonElement>(null);

  // Read the last-used provider after mount, not in the initializer, so the
  // server-rendered markup (which has no access to localStorage) matches the
  // client's first render and React doesn't flag a hydration mismatch.
  useEffect(() => {
    const stored = window.localStorage.getItem(PROVIDER_STORAGE_KEY);
    if (stored === "sleeper" || stored === "yahoo") setProviderState(stored);

    // The Yahoo OAuth callback sends a failed sign-in back here with this flag.
    // Show it once on the Yahoo tab, then drop it so a refresh starts clean.
    const url = new URL(window.location.href);
    if (url.searchParams.get("error") === "yahoo_auth_failed") {
      setProviderState("yahoo");
      setYahooError("Yahoo sign-in didn't go through. Try again.");
      url.searchParams.delete("error");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }, []);

  function setProvider(next: Provider) {
    setProviderState(next);
    window.localStorage.setItem(PROVIDER_STORAGE_KEY, next);
  }

  function handleTabKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next: Provider = provider === "sleeper" ? "yahoo" : "sleeper";
    setProvider(next);
    (next === "sleeper" ? sleeperTabRef : yahooTabRef).current?.focus();
  }

  async function findLeagues(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/sleeper/leagues?username=${encodeURIComponent(username.trim())}&season=${season}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      if (data.leagues.length === 0) {
        throw new Error(`No ${season} leagues found for “${username.trim()}”`);
      }
      setUserId(data.userId);
      setPhase({ step: "leagues", leagues: data.leagues });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function syncLeague(league: League) {
    setPhase({ step: "syncing", leagueName: league.name });
    setError(null);
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leagueId: league.leagueId, userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Sync failed");
      if (data.yourRosterId) {
        // Known team — skip the picker and go straight to the story. Stay on
        // the "syncing" phase (and its animation) until the new route takes
        // over, rather than flash the team list first.
        const story = `/w/sleeper/${data.leagueId}/${data.season}/${data.yourRosterId}`;
        claimStory(story);
        router.push(story);
        return;
      }
      setPhase({ step: "teams", synced: data });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
      setPhase({ step: "user" });
    }
  }

  return (
    <div data-testid="landing-form" className="mt-10 w-full">
      {/*
       * initial={false}: the first step renders at rest, not at opacity 0
       * waiting for hydration, so the form is there in the server HTML on a
       * slow phone. Later steps still animate in.
       */}
      <AnimatePresence mode="wait" initial={false}>
        {phase.step === "user" && (
          <motion.div
            key="user"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="flex w-full flex-col items-stretch gap-6"
          >
            <div className="flex flex-col gap-2">
              <span id="provider-label" className="label text-chalk-faint">
                Where do you play?
              </span>
              <div
                role="tablist"
                aria-labelledby="provider-label"
                onKeyDown={handleTabKeyDown}
                className="flex gap-1 rounded-[12px] border border-chalk/10 bg-field p-1"
              >
                <button
                  ref={sleeperTabRef}
                  type="button"
                  role="tab"
                  id="provider-tab-sleeper"
                  aria-selected={provider === "sleeper"}
                  aria-controls="provider-panel-sleeper"
                  tabIndex={provider === "sleeper" ? 0 : -1}
                  onClick={() => setProvider("sleeper")}
                  className={`flex h-10 flex-1 items-center justify-center rounded-[8px] border text-[15px] font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flag ${
                    provider === "sleeper"
                      ? "border-chalk/12 bg-field-raised-2 text-chalk shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
                      : "border-transparent text-chalk-faint hover:text-chalk-dim"
                  }`}
                >
                  Sleeper
                </button>
                <button
                  ref={yahooTabRef}
                  type="button"
                  role="tab"
                  id="provider-tab-yahoo"
                  aria-selected={provider === "yahoo"}
                  aria-controls="provider-panel-yahoo"
                  tabIndex={provider === "yahoo" ? 0 : -1}
                  onClick={() => setProvider("yahoo")}
                  className={`flex h-10 flex-1 items-center justify-center rounded-[8px] border text-[15px] font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flag ${
                    provider === "yahoo"
                      ? "border-chalk/12 bg-field-raised-2 text-chalk shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
                      : "border-transparent text-chalk-faint hover:text-chalk-dim"
                  }`}
                >
                  Yahoo
                </button>
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {provider === "sleeper" && (
                <motion.form
                  key="sleeper"
                  id="provider-panel-sleeper"
                  role="tabpanel"
                  aria-labelledby="provider-tab-sleeper"
                  onSubmit={findLeagues}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.12 }}
                  className="flex flex-col gap-4"
                >
                  <div className="flex flex-col gap-2">
                    <label htmlFor="username" className="label text-chalk-faint">
                      Sleeper username
                    </label>
                    <div className="flex h-12">
                      <input
                        id="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="frothydogs"
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        disabled={busy}
                        aria-invalid={error ? true : undefined}
                        aria-describedby="username-help"
                        className={`min-w-0 flex-1 rounded-l-[10px] border border-r-0 bg-field px-4 font-mono text-[15px] text-chalk transition-colors duration-150 ease-out placeholder:text-chalk-faint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flag disabled:opacity-60 ${
                          error ? "border-card-red" : "border-chalk/12 focus:border-flag"
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex w-24 shrink-0 items-center justify-center rounded-r-[10px] bg-flag text-[15px] font-medium text-field transition-colors duration-150 ease-out hover:bg-flag/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flag disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        {busy ? "…" : "Go"}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="label text-chalk-faint">Season</span>
                    <div role="radiogroup" aria-label="Season" className="flex flex-wrap gap-2">
                      {seasons.map((s) => {
                        const selected = s === season;
                        return (
                          <label
                            key={s}
                            className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-[8px] border px-3 font-mono text-[13px] leading-none tabular-nums transition-colors duration-150 ease-out has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-flag [@media(pointer:coarse)]:h-11 ${
                              selected
                                ? "border-flag bg-field-raised text-chalk"
                                : "border-chalk/12 text-chalk-faint hover:text-chalk-dim"
                            }`}
                          >
                            <input
                              type="radio"
                              name="season"
                              value={s}
                              checked={selected}
                              onChange={() => setSeason(s)}
                              className="sr-only"
                            />
                            {s}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Always mounted and polite: a live region added at the same moment as its text is often missed. */}
                  <p
                    id="username-help"
                    aria-live="polite"
                    className={`m-0 text-[13px] leading-[1.5] ${error ? "text-card-red" : "text-chalk-faint"}`}
                  >
                    {error ??
                      "Public leagues only. Username is all we need, we never ask for a password."}
                  </p>
                </motion.form>
              )}

              {provider === "yahoo" && (
                <motion.div
                  key="yahoo"
                  id="provider-panel-yahoo"
                  role="tabpanel"
                  aria-labelledby="provider-tab-yahoo"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.12 }}
                  className="flex flex-col gap-4"
                >
                  <div className="flex flex-col gap-2">
                    <span className="label text-chalk-faint">Yahoo fantasy account</span>
                    {/* A plain link: the start route is a GET that redirects to Yahoo's consent screen. */}
                    <a
                      href="/api/auth/yahoo/start"
                      className="flex h-12 items-center justify-center rounded-[10px] bg-flag text-[15px] font-medium text-field transition-colors duration-150 ease-out hover:bg-flag/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flag"
                    >
                      Continue with Yahoo
                    </a>
                  </div>

                  <p
                    role={yahooError ? "alert" : undefined}
                    className={`m-0 text-[13px] leading-[1.5] ${yahooError ? "text-card-red" : "text-chalk-faint"}`}
                  >
                    {yahooError ??
                      "Sign in with Yahoo, then pick a league from any season. We only read league data."}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {phase.step === "leagues" && (
          <motion.div
            key="leagues"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            <p className="label text-chalk-faint">Pick your league</p>
            <ul className={LIST}>
              {phase.leagues.map((league, i) => (
                <motion.li
                  key={league.leagueId}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05, duration: 0.4, ease: EASE }}
                >
                  <button
                    type="button"
                    onClick={() => syncLeague(league)}
                    className="group flex w-full items-center justify-between gap-4 py-4 text-left"
                  >
                    <span className="min-w-0">
                      <span className="display block truncate text-xl group-hover:text-flag">
                        {league.name}
                      </span>
                      <span className="label mt-1.5 block text-chalk-faint">
                        {league.teams} teams · {league.season}
                      </span>
                    </span>
                    <span className="display shrink-0 text-xl text-chalk-faint group-hover:text-flag">
                      →
                    </span>
                  </button>
                </motion.li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setPhase({ step: "user" })}
              className="label mt-2 inline-flex min-h-11 items-center text-chalk-faint underline underline-offset-4"
            >
              different username
            </button>
          </motion.div>
        )}

        {phase.step === "syncing" && (
          <motion.div
            key="syncing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="py-6"
          >
            <LoadingScreen
              title="Pulling the tape…"
              description={`Reading every week of ${phase.leagueName}. Nothing will be forgotten.`}
            />
          </motion.div>
        )}

        {phase.step === "teams" && (
          <motion.div
            key="teams"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            <p className="label text-chalk-faint">{phase.synced.name} · who are you?</p>
            <ul className={LIST}>
              {phase.synced.teams.map((team, i) => (
                <motion.li
                  key={team.rosterId}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04, duration: 0.4, ease: EASE }}
                >
                  <Link
                    href={`/w/sleeper/${phase.synced.leagueId}/${phase.synced.season}/${team.rosterId}`}
                    onClick={() =>
                      claimStory(
                        `/w/sleeper/${phase.synced.leagueId}/${phase.synced.season}/${team.rosterId}`,
                      )
                    }
                    className="group flex w-full items-baseline justify-between gap-4 py-3.5"
                  >
                    <span className="min-w-0">
                      <span className="display block truncate text-lg group-hover:text-flag">
                        {team.displayName}
                      </span>
                      {team.teamName && (
                        <span className="label mt-1.5 block text-chalk-faint">{team.teamName}</span>
                      )}
                    </span>
                    <span className="label shrink-0 text-chalk-faint">{team.record}</span>
                    <PendingStoryOverlay />
                  </Link>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
