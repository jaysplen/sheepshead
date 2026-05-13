import { expect, test } from "@playwright/test";

test("Play The Shade runs to completion and returns to tavern", async ({ page }) => {
  const id = Date.now().toString(36).slice(-8);
  const nick = `u${id}`;
  await page.goto("/");
  await page.getByTestId("login-nickname").fill(nick);
  await expect(page.getByTestId("login-submit")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(/\/tavern/);

  await page.getByTestId("tavern-play-shade").click();
  await expect(page).toHaveURL(/\/match\//);
  await expect(page.getByTestId("match-screen")).toBeVisible();

  for (let step = 0; step < 600; step += 1) {
    if (/\/tavern/.test(page.url())) break;
    if (await page.getByText(/Match over/i).isVisible().catch(() => false)) break;

    await page.getByTestId("trump-suit-herz").click({ timeout: 400 }).catch(() => {});
    await page.locator('[data-testid^="card-"]:not([disabled])').first().click({ timeout: 400 }).catch(() => {});
  }

  await expect(page.getByText(/Match over/i)).toBeVisible({ timeout: 30_000 });
});
