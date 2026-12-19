import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BallotLink } from "@/components/ballot/BallotLink";
import { PendingStoryOverlay } from "@/components/PendingStoryOverlay";
import { db } from "@/db";
import type { Provider } from "@/db/schema";
import { leagues } from "@/db/schema";
import { classifyLeagueArchetypes, computeSeasonFacts } from "@/engine";
import { computeSuperlatives } from "@/engine/superlatives";
import { ballotDistinctId, captureServerEvent } from "@/lib/posthog-server";
import { isSyncedProvider } from "@/lib/synced-provider";
import { loadBundle } from "@/sync/load";

export const dynamic = "force-dynamic";

type Params = { provider: string; leagueId: string; season: string };

async function loadLeaguePage(params: Params) {
  const season = Number.parseInt(params.season, 10);
  if (!isSyncedProvider(params.provider) || Number.isNaN(season)) return null;
  const [league] = await db
    .select()
    .from(leagues)
    .where(
      and(
        eq(leagues.provider, params.provider as Provider),
        eq(leagues.providerLeagueId, params.leagueId),
        eq(leagues.season, season),
      ),
    );
  if (league?.syncStatus !== "synced") return null;
  const bundle = await loadBundle(league.id);
  if (!bundle) return null;
  const facts = computeSeasonFacts(bundle);
  return { league, facts };
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const data = await loadLeaguePage(await params);
  if (!data) return {};
  return {
    title: `${data.facts.league.name} · ${data.facts.league.season} Superlatives`,
    description: "The awards nobody asked for. Argue amongst yourselves.",
  };
}

export default async function LeaguePage({ params }: { params: Promise<Params> }) {
  const p = await params;
  const data = await loadLeaguePage(p);
  if (!data) notFound();
  const { facts } = data;

  const superlatives = computeSuperlatives(facts);
  const archetypes = classifyLeagueArchetypes(facts);
  const teams = Object.values(facts.teams).sort((a, b) => a.standingsRank - b.standingsRank);
  const wrappedHref = (rosterId: string) =>
    `/w/${p.provider}/${p.leagueId}/${facts.league.season}/${rosterId}`;

  await captureServerEvent(
    "league_ballot_viewed",
    ballotDistinctId(p.provider, p.leagueId, facts.league.season),
    {
      team_count: teams.length,
      superlative_count: superlatives.length,
      season: facts.league.season,
    },
    { league: p.leagueId },
  );

  return (
    <main className="min-h-dvh px-7 py-16 sm:mx-auto sm:max-w-xl lg:mx-0 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-16 lg:px-16 lg:py-0">
      <div className="lg:flex lg:h-dvh lg:flex-col lg:justify-center">
        <p className="label text-chalk-faint">
          {facts.league.name} · {facts.league.season}
        </p>
        <h1 className="display mt-5 text-[clamp(2.75rem,14vw,3.75rem)]">
          The <span className="text-flag">ballot.</span>
        </h1>
        <p className="mt-4 text-[15px] leading-[1.55] text-chalk-dim">
          The awards nobody asked for. Argue amongst yourselves.
        </p>
        <a
          href="/"
          className="label mt-8 inline-block text-flag underline underline-offset-4 hover:text-chalk"
        >
          Make yours →
        </a>
      </div>

      <div data-testid="ballot-scroll" className="lg:h-dvh lg:overflow-y-auto lg:py-16">
        <section className="mt-12 lg:mt-0">
          <ul className="divide-y divide-chalk/12 border-y border-chalk/12">
            {superlatives.map((award) => (
              <li key={award.id} className="py-6">
                <p className="label text-flag">{award.label}</p>
                <BallotLink
                  href={wrappedHref(award.rosterId)}
                  leagueId={p.leagueId}
                  rosterId={award.rosterId}
                  linkType="award"
                  awardId={award.id}
                  className="display mt-2.5 block text-3xl hover:text-flag"
                >
                  {award.winner}
                  <PendingStoryOverlay />
                </BallotLink>
                <p className="mt-2 text-[14px] leading-[1.5] text-pretty text-chalk-dim">
                  {award.detail}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16">
          <h2 className="label text-chalk-faint">Final verdicts · pick yours</h2>
          <ul className="mt-3 divide-y divide-chalk/12 border-y border-chalk/12">
            {teams.map((team) => (
              <li key={team.rosterId}>
                <BallotLink
                  href={wrappedHref(team.rosterId)}
                  leagueId={p.leagueId}
                  rosterId={team.rosterId}
                  linkType="team"
                  className="group flex items-baseline justify-between gap-4 py-4"
                >
                  <span className="display min-w-0 truncate text-lg group-hover:text-flag">
                    {team.displayName}
                  </span>
                  <span className="shrink-0 text-right text-[14px] text-chalk-dim group-hover:text-flag">
                    {archetypes.get(team.rosterId)?.name}
                  </span>
                  <PendingStoryOverlay />
                </BallotLink>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
