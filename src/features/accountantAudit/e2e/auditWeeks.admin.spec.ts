import { test, expect, type Page } from "@playwright/test";

/**
 * The weeks under a driver as an administrator sees them
 * (docs/specs/accountant-audit-06-weeks-under-driver.md §3: the same as S1, S2 and S4).
 *
 * Written, not run locally (project rule). The seeded E2E admin user has no `Users` row in the
 * local database, so this spec cannot run there anyway (see CLAUDE.md, E2E test users & roles).
 */

const list = (page: Page) => page.getByTestId("audit-drivers-list");
const driverRows = (page: Page) => page.getByTestId("audit-driver-row");
const NO_LIMIT = "/accountant?tab=audit&from=&to=";

async function loaded(page: Page) {
  await expect(list(page)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Loading drivers...")).toHaveCount(0, { timeout: 60_000 });
}

test.describe("Audit weeks (admin)", () => {
  test("S1: Trips Subtotal and Paid, no Pay", async ({ page }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);

    expect(await list(page).locator("thead th button").allTextContents()).toEqual([
      "Driver",
      "Distance",
      "Drive Time",
      "Trips",
      "Trips Subtotal",
      "Paid",
    ]);
  });

  test("S2: a click on a driver row opens its weeks, a second click closes them", async ({
    page,
  }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");

    await driverRows(page).first().locator("td").nth(3).click();
    await expect(page.getByTestId("audit-weeks-panel")).toHaveCount(1);
    await driverRows(page).first().locator("td").nth(3).click();
    await expect(page.getByTestId("audit-weeks-panel")).toHaveCount(0);
  });

  test("S4: a week has a link to Work Trackers, a Bill # and Paid or Not paid", async ({
    page,
  }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");

    await driverRows(page).first().getByTestId("audit-driver-toggle").click();
    const week = page.getByTestId("audit-week-row").first();
    await expect(week.getByTestId("audit-week-link")).toHaveAttribute(
      "href",
      /^\/work-trackers\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]+$/,
    );
    await expect(week.locator("td").nth(1)).toHaveText(/^\d{2}\/\d{2}-\d{2}\/\d{2}$/);
    await expect(week.getByTestId("audit-payment")).toHaveText(/^(Paid|Not paid)$/);
  });
});
