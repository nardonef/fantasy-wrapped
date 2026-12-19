import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { StoryCard } from "./model";
import { StoryPlayer } from "./StoryPlayer";

function render(cards: StoryCard[]): string {
  return renderToStaticMarkup(
    createElement(StoryPlayer, {
      cards,
      managerName: "Sam",
      leagueName: "Test League",
      season: 2025,
      leagueHref: "/l/sleeper/1/2025",
      leagueId: "1",
      rosterId: "1",
      archetype: "The Scavenger",
    }),
  );
}

const ledger = (tone: StoryCard["tone"]): StoryCard => ({
  key: "0-faab-story",
  kicker: "The wire",
  title: "You spent it all",
  body: "CALLOUT_BODY",
  accent: "flag",
  ghost: null,
  layout: "ledger",
  tone,
  view: { entries: [{ label: "Spent", text: "$100 of budget", accent: "" }] },
  isFinale: false,
});

/** The class attribute of the element whose text is `text`. */
function classOf(html: string, text: string): string {
  const m = html.match(new RegExp(`class="([^"]*)"[^>]*>${text}<`));
  if (!m) throw new Error(`no element with text ${text}`);
  return m[1];
}

describe("StoryPlayer", () => {
  it("draws the ledger callout on a light panel when the card is light", () => {
    const cls = classOf(render([ledger("light")]), "CALLOUT_BODY");
    // The bug: a dark raised panel under near-black ink, 1.10:1.
    expect(cls).not.toContain("bg-field-raised");
    expect(cls).toContain("text-paper-ink");
  });

  it("keeps the dark raised panel on dark cards", () => {
    const cls = classOf(render([ledger("dark")]), "CALLOUT_BODY");
    expect(cls).toContain("bg-field-raised");
    expect(cls).toContain("text-chalk");
  });

  it("gives the page a heading and announces the current card", () => {
    const html = render([ledger("dark")]);
    expect(html).toMatch(/<h1 class="sr-only">Sam&#x27;s 2025 Fantasy Wrapped<\/h1>/);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("Card 1 of 1. You spent it all");
  });

  it("draws light-card marks in the -ink accents, not the dark-surface ones", () => {
    const person: StoryCard = {
      ...ledger("light"),
      key: "0-victim",
      layout: "person",
      view: { person: { initials: "AB", name: "Alex", meta: "2-0", positive: true } },
    };
    const html = render([person]);
    expect(html).toContain("border-flag-ink text-flag-ink");
    expect(html).not.toMatch(/border-flag text-flag/);
  });

  it("fills the progress segments with a transform, not width", () => {
    const html = render([ledger("dark"), { ...ledger("dark"), key: "1-other" }]);
    expect(html).toContain("scale-x-100");
    expect(html).toContain("scale-x-0");
    expect(html).not.toContain("transition:width");
  });
});
