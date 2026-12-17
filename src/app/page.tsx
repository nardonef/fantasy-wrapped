import { LandingFlow } from "@/components/LandingFlow";
import { selectableSeasons } from "@/lib/season";

// The page is otherwise static. Re-render it daily so the season picker rolls
// over to the new season in August without waiting for a deploy.
export const revalidate = 86400;

/** A finale from a real fixture league (name withheld), so the preview shows what you get. */
const SAMPLE = {
  league: "Your league",
  season: 2025,
  archetype: "The Saboteur",
  stats: [
    { label: "Bench points wasted", value: "504.6" },
    { label: "Losses you could have won", value: "6" },
    { label: "Actual record", value: "4-10" },
  ],
  verdict: "504.6 points died on your bench. The roster was 10-4. You went 4-10.",
};
const SAMPLE_CARDS = 11;

/**
 * The story finale as a static card: the same paper surface, progress
 * segments and counter the player uses, so the landing page previews the
 * product instead of describing it.
 */
function VerdictPreview() {
  return (
    <figure className="m-0 flex flex-col items-center gap-3">
      <div
        role="img"
        aria-label={`Sample Wrapped finale: ${SAMPLE.archetype}`}
        className="flex aspect-[9/16] w-[min(100%,340px)] flex-col bg-paper px-6 pt-3 pb-8 text-paper-ink shadow-[0_32px_96px_-24px_rgb(0_0_0/0.6)] lg:w-[360px]"
      >
        <div className="flex gap-1">
          {Array.from({ length: SAMPLE_CARDS }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static decoration
            <span key={i} className="h-1 flex-1 bg-flag-ink" />
          ))}
        </div>
        <div className="mt-5 flex items-baseline gap-3 text-paper-ink-dim">
          <span className="label truncate">
            {SAMPLE.league} · {SAMPLE.season}
          </span>
          <span className="label ml-auto">
            {SAMPLE_CARDS} / {SAMPLE_CARDS}
          </span>
        </div>

        <p className="label mt-12 text-flag-ink">{SAMPLE.season} · Final verdict</p>
        <p className="display mt-4 text-[40px]">{SAMPLE.archetype}</p>

        <dl className="mt-auto border-t border-paper-ink/15">
          {SAMPLE.stats.map((s) => (
            <div key={s.label} className="border-b border-paper-ink/15 py-3">
              <dt className="label text-paper-ink-dim">{s.label}</dt>
              <dd className="m-0 mt-2 text-[26px] leading-none font-medium tabular-nums">
                {s.value}
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-5 text-[14px] leading-[1.5] text-pretty text-paper-ink-dim">
          {SAMPLE.verdict}
        </p>
      </div>
      <figcaption className="text-[13px] text-chalk-faint">
        A real finale. Yours is built from your league
      </figcaption>
    </figure>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto grid w-full max-w-[1040px] flex-1 items-center gap-16 px-6 py-16 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-24 lg:px-12">
        <div className="w-full max-w-[460px]">
          <h1 className="display text-[clamp(48px,13vw,80px)]">
            Your season.
            <br />
            <span className="text-flag">Wrapped.</span>
          </h1>

          <p className="mt-6 max-w-[36ch] text-[17px] leading-[1.55] text-pretty text-chalk-dim">
            Every start, sit, trade and bad beat, nothing forgotten, nothing forgiven.
          </p>

          <LandingFlow seasons={selectableSeasons()} />
        </div>

        <VerdictPreview />
      </main>

      <footer className="flex h-14 shrink-0 items-center border-t border-chalk/8 px-6 lg:px-12">
        <p className="label text-chalk-faint">
          Sleeper &amp; Yahoo leagues
          <span className="px-2 text-chalk-faintest">/</span>
          ESPN coming
        </p>
      </footer>
    </div>
  );
}
