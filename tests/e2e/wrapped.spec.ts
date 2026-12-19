import { gunzipSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import { currentNflSeason } from "../../src/lib/season";

const WRAPPED_URL = "/w/sleeper/1269125082375008256/2025/5";

/**
 * Captures every PostHog event name sent through the /ingest proxy, in
 * order. posthog-js sends capture bodies gzip-compressed (as text/plain, to
 * dodge a CORS preflight) rather than as plain JSON, so this decompresses
 * before parsing.
 */
function trackCapturedEvents(page: Page): string[] {
  const events: string[] = [];
  page.on("request", (request) => {
    if (!request.url().includes("/ingest/") || request.method() !== "POST") return;
    const buf = request.postDataBuffer();
    if (!buf) return;
    const body = JSON.parse(gunzipSync(buf).toString("utf-8")) as {
      event?: string;
      batch?: { event: string }[];
    };
    if (body.event) events.push(body.event);
    for (const item of body.batch ?? []) events.push(item.event);
  });
  return events;
}

test("landing page renders the pitch and username form", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wrapped");
  await expect(page.getByLabel("Sleeper username")).toBeVisible();
});

test("landing preselects the season being played now", async ({ page }) => {
  await page.goto("/");
  const current = page.getByRole("radio", { name: String(currentNflSeason()) });
  await expect(current).toBeChecked();
});

test("landing stays a single stacked column at every width", async ({ page }) => {
  await page.goto("/");
  const heading = page.getByRole("heading", { level: 1 });
  const form = page.getByTestId("landing-form");
  await expect(form).toBeVisible();
  const headingBox = await heading.boundingBox();
  const formBox = await form.boundingBox();
  if (!headingBox || !formBox) throw new Error("no layout box");
  // Stacked on one vertical axis: the form starts below the headline, never
  // beside it — there is no column relationship to break at any breakpoint.
  expect(formBox.y).toBeGreaterThanOrEqual(headingBox.y + headingBox.height);
  // No card chrome around the form itself — just the input row's own border.
  await expect(form).toHaveCSS("border-top-width", "0px");
});

test.describe("before the page's scripts load", () => {
  test.use({ javaScriptEnabled: false });

  test("the landing form is already showing", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('[data-testid="landing-form"] > div')).toHaveCSS("opacity", "1");
    await expect(page.locator("#provider-panel-sleeper")).toHaveCSS("opacity", "1");
    await expect(page.getByLabel("Sleeper username")).toBeVisible();
  });
});

test("Enter in the username field submits like clicking Go", async ({ page }) => {
  await page.goto("/");
  const username = page.getByLabel("Sleeper username");
  await username.press("Enter");
  // Empty input: no request fires, the form stays on the username step.
  await expect(username).toBeVisible();

  await username.fill("frothydogs");
  const leaguesRequest = page.waitForRequest((req) => req.url().includes("/api/sleeper/leagues"));
  await username.press("Enter");
  await leaguesRequest;
});

test("wrapped story plays through to the archetype finale", async ({ page }) => {
  await page.goto(WRAPPED_URL);

  const player = page.getByTestId("story-player");
  await expect(player).toBeVisible();
  // Opener: the season summary record.
  await expect(player).toContainText("4-10");
  await expect(player).toContainText("01 / 11");

  // Tap through every card to the finale.
  const next = page.getByRole("button", { name: "next card" });
  for (let i = 0; i < 10; i++) {
    await next.click();
  }
  await expect(player).toContainText("11 / 11");
  await expect(player).toContainText("The Saboteur");
  await expect(page.getByRole("button", { name: /send it to the chat/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /the ballot/i })).toBeVisible();

  // Back navigation works.
  await page.getByRole("button", { name: "previous card" }).click();
  await expect(player).toContainText("10 / 11");
});

test("a visitor sees whose story it is, and the finale invites them to make their own", async ({
  page,
}) => {
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");
  await expect(player.getByTestId("story-subject")).toHaveText("Manager 5's season");

  const next = page.getByRole("button", { name: "next card" });
  for (let i = 0; i < 10; i++) {
    await next.click();
  }
  await expect(player.getByTestId("verdict-subject")).toHaveText("Manager 5 is");
  const doYours = page.getByRole("link", { name: /now do yours/i });
  await expect(doYours).toHaveAttribute("href", "/");
  await expect(page.getByRole("button", { name: /send it to the chat/i })).toBeVisible();
  await doYours.click();
  await expect(page).toHaveURL("/");
  await expect(page.getByLabel("Sleeper username")).toBeVisible();
});

test("the manager who claimed the story gets it as their own, led by sharing", async ({ page }) => {
  // What picking your team in the connect flow leaves on the device.
  await page.addInitScript((path) => {
    window.localStorage.setItem("fw:claimed-stories", JSON.stringify([path]));
  }, WRAPPED_URL);
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");
  await expect(player.getByTestId("story-subject")).toHaveText("Manager 5");

  const next = page.getByRole("button", { name: "next card" });
  for (let i = 0; i < 10; i++) {
    await next.click();
  }
  await expect(page.getByRole("button", { name: /send it to the chat/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /now do yours|make yours/i })).toHaveCount(0);
});

test("copying the story link says so", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Desktop browsers without a share sheet take the clipboard path.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  });
  await page.goto(WRAPPED_URL);
  await expect(page.getByTestId("story-player")).toBeVisible();
  const next = page.getByRole("button", { name: "next card" });
  for (let i = 0; i < 10; i++) {
    await next.click();
  }
  await page.getByRole("button", { name: /send it to the chat/i }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(WRAPPED_URL);
});

test("an unknown page is branded and leads back to making one", async ({ page }) => {
  const response = await page.goto("/w/sleeper/1269125082375008256/2025/99");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("No season here.");
  await page.getByRole("link", { name: /make yours/i }).click();
  await expect(page).toHaveURL("/");
});

test("the opener draws the season shape beside the record it produced", async ({ page }) => {
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");

  await expect(player).toHaveAttribute("data-layout", "chart");
  // One bar per regular-season week — not per week played, which would put
  // consolation games in "the season on paper".
  await expect(player.getByTestId("chart-bar")).toHaveCount(14);
  await expect(player).toContainText("WK 14");
});

test("the deck varies its layout and inverts for a brag", async ({ page }) => {
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");
  const next = page.getByRole("button", { name: "next card" });

  await expect(player).toHaveAttribute("data-tone", "dark");

  const layouts = new Set<string>();
  const tones = new Set<string>();
  for (let i = 0; i < 11; i++) {
    layouts.add((await player.getAttribute("data-layout")) ?? "");
    tones.add((await player.getAttribute("data-tone")) ?? "");
    await next.click();
  }

  // One layout for every card is exactly what this replaced.
  expect(layouts.size).toBeGreaterThan(3);
  // Manager 5's MVP card is a brag: it flips the whole screen to paper. The
  // finale has a surface of its own that no other card uses.
  expect([...tones].sort()).toEqual(["dark", "light", "verdict"]);
});

test("the finale convicts with the archetype's evidence, strongest first", async ({ page }) => {
  await page.goto(WRAPPED_URL);
  const next = page.getByRole("button", { name: "next card" });
  for (let i = 0; i < 10; i++) {
    await next.click();
  }

  const player = page.getByTestId("story-player");
  await expect(player).toHaveAttribute("data-layout", "verdict");
  await expect(player).toHaveAttribute("data-tone", "verdict");

  // Order is load-bearing and has to survive the jsonb round-trip that stores
  // the script: the bench points are the accusation, so they lead.
  const rows = player.getByTestId("verdict-row");
  await expect(rows).toHaveCount(3);
  // Uppercased by CSS on screen; the DOM keeps the humanized key.
  await expect(rows.first()).toContainText("Bench Points Wasted");
  await expect(rows.first()).toContainText("504.6");
});

test("the finale's archetype is the largest title in the story", async ({ page }) => {
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");
  const next = page.getByRole("button", { name: "next card" });
  // Cards crossfade, so wait for the outgoing title to leave before measuring.
  const titleSize = async () => {
    await expect(player.locator("h2")).toHaveCount(1);
    return player.locator("h2").evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  };

  let largestBefore = 0;
  for (let i = 0; i < 10; i++) {
    largestBefore = Math.max(largestBefore, await titleSize());
    await next.click();
  }
  await expect(player).toHaveAttribute("data-tone", "verdict");
  // The peak should read as one at a glance, not as a slightly bigger title.
  expect(await titleSize()).toBeGreaterThan(largestBefore * 1.4);
});

test("the story holds a phone-shaped card on a wide desktop", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) < 640, "phones are full-bleed by design");
  await page.goto(WRAPPED_URL);

  const player = page.getByTestId("story-player");
  await expect(player).toBeVisible();

  const frame = await player.boundingBox();
  const vp = page.viewportSize();
  if (!frame || !vp) throw new Error("no layout box");

  // Full-bleed on a 2560px monitor was the bug: the type sits at its clamp
  // ceiling and strands itself in two metres of empty ground.
  expect(frame.width).toBeLessThanOrEqual(520);
  expect(frame.width).toBeLessThan(vp.width / 2);
  // Centred on the page ground, not pinned left.
  expect(Math.abs(vp.width - (frame.x * 2 + frame.width))).toBeLessThan(2);
  // 9:16, the format the deck is actually written for.
  expect(frame.height / frame.width).toBeCloseTo(16 / 9, 1);
});

test("story type sizes off the card, not the window", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) < 640, "phones are full-bleed by design");
  await page.goto(WRAPPED_URL);
  const title = page.getByTestId("story-player").locator("h2").first();
  const titlePx = () => title.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));

  await page.setViewportSize({ width: 2560, height: 1440 });
  await expect(title).toBeVisible();
  const tall = await titlePx();

  // A short window makes the card narrower than a phone. Sized in vw the title
  // would stay pinned at its full-viewport ceiling and overrun the card; sized
  // in cqw it tracks the frame it is actually drawn in.
  await page.setViewportSize({ width: 2560, height: 600 });
  const short = await titlePx();

  expect(short).toBeLessThan(tall);
});

test("the chapter rail lets you jump straight to any card on desktop", async ({
  page,
  viewport,
}) => {
  test.skip((viewport?.width ?? 0) < 1024, "the rail is desktop-only");
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");
  await expect(player).toContainText("01 / 11");

  const links = page.getByTestId("chapter-link");
  await expect(links).toHaveCount(11);
  await links.nth(3).click();

  await expect(player).toContainText("04 / 11");
  await expect(links.nth(3)).toHaveAttribute("aria-current", "true");
});

test("the chapter rail is not shown on mobile", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 1024, "the rail only renders on desktop");
  await page.goto(WRAPPED_URL);
  await expect(page.getByTestId("story-player")).toBeVisible();
  await expect(page.getByTestId("chapter-link").first()).toBeHidden();
});

test("explicit previous/next controls flank the card on desktop", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) < 1024, "the flanking controls are desktop-only");
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");
  const prevControl = page.getByRole("button", { name: "Previous", exact: true });
  const nextControl = page.getByRole("button", { name: "Next", exact: true });

  await expect(player).toContainText("01 / 11");
  await expect(prevControl).toBeDisabled();
  await expect(nextControl).toBeEnabled();

  await nextControl.click();
  await expect(player).toContainText("02 / 11");
  await expect(prevControl).toBeEnabled();

  await prevControl.click();
  await expect(player).toContainText("01 / 11");

  // Their vertical position is independent of the chapter list's length, so
  // they land level with each other rather than one riding low with the list.
  const prevBox = await prevControl.boundingBox();
  const nextBox = await nextControl.boundingBox();
  if (!prevBox || !nextBox) throw new Error("no layout box");
  expect(Math.abs(prevBox.y - nextBox.y)).toBeLessThan(2);
});

test("clicking the card doesn't leave a stray focus outline after an arrow key", async ({
  page,
  viewport,
}) => {
  test.skip((viewport?.width ?? 0) < 640, "phones don't take a keyboard");
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");

  // These large tap zones are a mouse/touch affordance only: real keyboard
  // users get the window-level arrow-key listener and (on desktop) the
  // explicit Previous/Next buttons, so the zones opt out of both the tab
  // order and any focus outline a click would otherwise leave behind.
  const next = page.getByRole("button", { name: "next card" });
  await next.click();
  await page.keyboard.press("ArrowRight");
  await expect(player).toContainText("03 / 11");
  await expect(next).toHaveCSS("outline-style", "none");
  await expect(next).toHaveAttribute("tabindex", "-1");
  await expect(page.getByRole("button", { name: "previous card" })).toHaveAttribute(
    "tabindex",
    "-1",
  );
});

test("league ballot page lists superlatives and links to wrappeds", async ({ page }) => {
  await page.goto("/l/sleeper/1269125082375008256/2025");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ballot");
  await expect(page.getByText("The Ring")).toBeVisible();
  // Every team gets a final verdict row.
  await expect(page.getByText("Final verdicts")).toBeVisible();
});

test("the ballot links a visitor to making their own", async ({ page }) => {
  await page.goto("/l/sleeper/1269125082375008256/2025");
  await expect(page.getByRole("link", { name: /make yours/i })).toHaveAttribute("href", "/");
});

test("ballot pins the title while the right column scrolls independently", async ({
  page,
  viewport,
}) => {
  test.skip((viewport?.width ?? 0) < 1024, "narrow layouts scroll as one page");
  await page.goto("/l/sleeper/1269125082375008256/2025");
  const heading = page.getByRole("heading", { level: 1 });
  const scroller = page.getByTestId("ballot-scroll");
  const before = await heading.boundingBox();
  await scroller.evaluate((el) => el.scrollBy(0, 400));
  // Positive control: the scroll container actually scrolled. Without this,
  // the heading-position assertion below passes even if lg:overflow-y-auto
  // were removed entirely, since the heading lives in a sibling column.
  expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const after = await heading.boundingBox();
  if (!before || !after) throw new Error("no layout box");
  expect(after.y).toBeCloseTo(before.y, 0);
});

test("ballot scrolls as a single page on mobile", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 1024, "desktop pins the title in its own column");
  await page.goto("/l/sleeper/1269125082375008256/2025");
  const heading = page.getByRole("heading", { level: 1 });
  const before = await heading.boundingBox();
  await page.evaluate(() => window.scrollBy(0, 400));
  const after = await heading.boundingBox();
  if (!before || !after) throw new Error("no layout box");
  expect(after.y).toBeLessThan(before.y);
});

test("ballot links still navigate normally with the click-tracking handler attached", async ({
  page,
}) => {
  await page.goto("/l/sleeper/1269125082375008256/2025");
  // BallotLink wraps next/link's onClick to fire a capture call first — this
  // catches a regression where that wrapper swallows the click or calls
  // preventDefault instead of just observing it. league_ballot_link_clicked
  // itself isn't asserted here for the same reason wrapped_ballot_link_clicked
  // isn't in the test above: the click navigates away, racing the capture
  // request in a way that isn't worth chasing in a test.
  await page.locator('a[href^="/w/sleeper/1269125082375008256/2025/"]').first().click();
  await expect(page).toHaveURL(/\/w\/sleeper\/1269125082375008256\/2025\/\d+/);
});

test("every card fits a short phone, finale share button included", async ({ page }) => {
  // An iPhone SE in Safari leaves about 550px. The frame clips its overflow,
  // so a card that doesn't fit loses its bottom edge: on the finale, the share
  // button. 320x568 is the smallest phone we still expect to serve.
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");
  const next = page.getByRole("button", { name: "next card" });

  for (let i = 0; i < 11; i++) {
    await page.waitForTimeout(250);
    const overflow = await player.evaluate((frame) => {
      const cards = frame.querySelectorAll(":scope > .absolute.inset-0.flex");
      const card = cards[cards.length - 1];
      const bottom = card?.lastElementChild?.getBoundingClientRect().bottom ?? 0;
      return bottom - frame.getBoundingClientRect().bottom;
    });
    expect(overflow, `card ${i + 1} runs past the frame`).toBeLessThanOrEqual(0);
    if (i < 10) await next.click();
  }

  await expect(player).toContainText("11 / 11");
  const share = page.getByRole("button", { name: "Send it to the chat" });
  const frameBox = await player.boundingBox();
  const shareBox = await share.boundingBox();
  if (!frameBox || !shareBox) throw new Error("no layout box");
  expect(shareBox.y + shareBox.height).toBeLessThanOrEqual(frameBox.y + frameBox.height);
});

test("screen readers hear which card is showing", async ({ page }) => {
  await page.goto(WRAPPED_URL);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Fantasy Wrapped");
  const announcer = page.getByTestId("card-announcer");
  await expect(announcer).toHaveAttribute("aria-live", "polite");
  await expect(announcer).toContainText("Card 1 of 11.");
  await page.getByRole("button", { name: "next card" }).click();
  await expect(announcer).toContainText("Card 2 of 11.");
});

test.describe("a phone held sideways", () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

  test("asks for portrait instead of clipping every card", async ({ page }) => {
    await page.goto(WRAPPED_URL);
    await expect(page.getByText("Turn your phone upright.")).toBeVisible();
  });
});

test("a portrait story shows no rotate prompt", async ({ page }) => {
  await page.goto(WRAPPED_URL);
  await expect(page.getByText("Turn your phone upright.")).toBeHidden();
});

test("a username error is tied to the field for screen readers", async ({ page }) => {
  await page.route("**/api/sleeper/leagues*", (route) =>
    route.fulfill({ status: 404, json: { error: "No Sleeper user named nobody" } }),
  );
  await page.goto("/");
  const username = page.getByLabel("Sleeper username");
  await expect(username).not.toHaveAttribute("aria-invalid", "true");
  await username.fill("nobody");
  await username.press("Enter");

  await expect(username).toHaveAttribute("aria-invalid", "true");
  await expect(username).toHaveAccessibleDescription("No Sleeper user named nobody");
  await expect(page.locator("#username-help")).toHaveAttribute("aria-live", "polite");
});

test("the finale's links are full-size tap targets", async ({ page }) => {
  await page.goto(WRAPPED_URL);
  const next = page.getByRole("button", { name: "next card" });
  for (let i = 0; i < 10; i++) await next.click();
  const ballot = page.getByRole("link", { name: "the ballot →" });
  await expect(ballot).toBeVisible();
  const box = await ballot.boundingBox();
  if (!box) throw new Error("no layout box");
  expect(box.height).toBeGreaterThanOrEqual(44);
});

test("the continue hint names the input the device has", async ({ page, isMobile }) => {
  await page.goto(WRAPPED_URL);
  const player = page.getByTestId("story-player");
  if (isMobile) {
    await expect(player.getByText("tap to continue")).toBeVisible();
    await expect(player.getByText("click or press → to continue")).toBeHidden();
  } else {
    await expect(player.getByText("click or press → to continue")).toBeVisible();
    await expect(player.getByText("tap to continue")).toBeHidden();
  }
});

test("page titles use no em dashes", async ({ page }) => {
  await page.goto(WRAPPED_URL);
  await expect(page).toHaveTitle(/ · 2025 Fantasy Wrapped$/);
  await page.goto("/l/sleeper/1269125082375008256/2025");
  await expect(page).toHaveTitle(/ · 2025 Superlatives$/);
});

test("pinch-zoom is not disabled", async ({ page }) => {
  await page.goto("/");
  const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
  expect(viewport).not.toContain("maximum-scale");
  expect(viewport).not.toContain("user-scalable=no");
});

test("unknown roster 404s", async ({ page }) => {
  const response = await page.goto("/w/sleeper/1269125082375008256/2025/99");
  expect(response?.status()).toBe(404);
});

test("playing through the story captures the expected PostHog events", async ({ page }) => {
  const events = trackCapturedEvents(page);
  await page.goto(WRAPPED_URL);
  await expect(page.getByTestId("story-player")).toBeVisible();

  const next = page.getByRole("button", { name: "next card" });
  for (let i = 0; i < 10; i++) {
    await next.click();
  }
  await page.getByRole("button", { name: /send it to the chat/i }).click();

  // posthog-js batches capture calls, so give the queue time to flush before
  // asserting rather than racing it. wrapped_ballot_link_clicked is left
  // unasserted here: clicking it navigates away, which races (and can
  // truncate) the capture request in a way that isn't worth chasing in a
  // test — it's covered by code review, not e2e.
  await expect.poll(() => events.includes("wrapped_share_clicked"), { timeout: 10_000 }).toBe(true);

  expect(events.filter((e) => e === "wrapped_card_viewed")).toHaveLength(11);
  expect(events).toEqual(
    expect.arrayContaining([
      "wrapped_story_started",
      "wrapped_story_completed",
      "wrapped_share_clicked",
    ]),
  );
});
