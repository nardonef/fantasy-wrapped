import { expect, test } from "@playwright/test";

// Blake's Shoes 2025, seeded from the recorded Yahoo fixture in global-setup.
const LEAGUE = "/yahoo/461.l.543958/2025";

test("a Yahoo league's Wrapped plays from the season summary to the archetype", async ({
  page,
}) => {
  await page.goto(`/w${LEAGUE}/9`);
  const player = page.getByTestId("story-player");
  await expect(player).toBeVisible();
  await expect(player).toContainText("9-5");

  const next = page.getByRole("button", { name: "next card" });
  const total = Number((await player.textContent())?.match(/01 \/ (\d+)/)?.[1]);
  expect(total).toBeGreaterThan(2);
  for (let i = 1; i < total; i++) await next.click();
  await expect(player).toContainText(`${total} / ${total}`);
  await expect(player).toContainText("The Bench Warmer");
});

test("a Yahoo league's ballot page lists its superlatives", async ({ page }) => {
  await page.goto(`/l${LEAGUE}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ballot");
  await expect(page.getByText("Final verdicts")).toBeVisible();
});
