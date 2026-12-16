import { expect, test } from "@playwright/test";

test.describe("Yahoo connect flow", () => {
  test("landing page's Yahoo tab links to the Yahoo OAuth start route", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Yahoo" }).click();
    const link = page.getByRole("link", { name: "Continue with Yahoo" });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "/api/auth/yahoo/start");
  });

  test("a failed Yahoo sign-in lands on the Yahoo tab with an error", async ({ page }) => {
    await page.goto("/?error=yahoo_auth_failed");
    await expect(page.getByRole("tab", { name: "Yahoo" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("alert").filter({ hasText: "Yahoo sign-in" })).toHaveText(
      "Yahoo sign-in didn't go through. Try again.",
    );
    // The flag is cleared, so a refresh doesn't show a stale error.
    await expect(page).toHaveURL(/\/$/);
  });

  test("picker sections seasons by league and syncing redirects to the story", async ({ page }) => {
    await page.route("**/api/yahoo/leagues", async (route) => {
      await route.fulfill({
        json: {
          guid: "GUID-1",
          leagues: [
            {
              leagueKey: "414.l.7",
              name: "Office Pool",
              season: 2022,
              teams: 8,
              previousLeagueKey: null,
            },
            {
              leagueKey: "423.l.1",
              name: "Legends Only League",
              season: 2025,
              teams: 10,
              previousLeagueKey: "414.l.1",
            },
            {
              leagueKey: "414.l.1",
              name: "Legends League",
              season: 2024,
              teams: 10,
              previousLeagueKey: null,
            },
          ],
        },
      });
    });
    await page.route("**/api/yahoo/sync", async (route) => {
      await route.fulfill({
        json: {
          provider: "yahoo",
          leagueId: "423.l.1",
          season: 2025,
          name: "Legends Only League",
          yourRosterId: "3",
          teams: [],
        },
      });
    });

    await page.goto("/connect/yahoo");
    // Newest league first; the renamed 2024 season stays under its 2025 name.
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "Legends Only League",
      "Office Pool",
    ]);
    const legends = page.getByRole("region", { name: "Legends Only League" });
    await expect(legends.getByRole("button")).toHaveText([/^2025/, /^2024.*Legends League/]);

    await legends.getByRole("button", { name: /^2025/ }).click();
    await page.waitForURL("**/w/yahoo/423.l.1/2025/3");
  });

  test("shows an error state when Yahoo league discovery fails", async ({ page }) => {
    await page.route("**/api/yahoo/leagues", async (route) => {
      await route.fulfill({
        status: 401,
        json: { error: "Your Yahoo session expired — sign in again." },
      });
    });
    await page.goto("/connect/yahoo");
    await expect(
      page.getByRole("alert").filter({ hasText: "Your Yahoo session expired — sign in again." }),
    ).toHaveText("Your Yahoo session expired — sign in again.");
  });
});
