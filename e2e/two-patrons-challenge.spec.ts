import { expect, test } from "@playwright/test";

test("two patrons see each other and can start a match via challenge", async ({ browser }) => {
  const id = Date.now().toString(36).slice(-8);
  const alpha = `a${id}`;
  const beta = `b${id}`;

  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  await pageA.goto("/");
  await pageB.goto("/");

  await pageA.getByTestId("login-nickname").fill(alpha);
  await pageB.getByTestId("login-nickname").fill(beta);

  await expect(pageA.getByTestId("login-submit")).toBeEnabled({ timeout: 30_000 });
  await expect(pageB.getByTestId("login-submit")).toBeEnabled({ timeout: 30_000 });
  await pageA.getByTestId("login-submit").click();
  await pageB.getByTestId("login-submit").click();

  await expect(pageA).toHaveURL(/\/tavern/);
  await expect(pageB).toHaveURL(/\/tavern/);

  await expect(pageA.getByTestId("tavern-patrons")).toContainText(beta);
  await expect(pageB.getByTestId("tavern-patrons")).toContainText(alpha);

  await pageA.getByTestId(`tavern-challenge-${beta}`).click();
  await pageB.getByTestId("challenge-accept").click();

  await expect(pageA).toHaveURL(/\/match\//);
  await expect(pageB).toHaveURL(/\/match\//);

  await ctxA.close();
  await ctxB.close();
});
