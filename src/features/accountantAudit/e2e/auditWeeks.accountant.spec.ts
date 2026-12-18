import { test, expect, type Locator, type Page } from "@playwright/test";

/**
 * The weeks under a driver on the Audit tab as an accountant sees them
 * (docs/specs/accountant-audit-06-weeks-under-driver.md §3, S1 to S10, S5b).
 *
 * Written, not run locally (project rule). This project only exists once E2E_ACCOUNTANT_EMAIL is
 * configured (see playwright.config.ts). Nothing is written. Scenarios that need seed data (a
 * driver with a week in the range, two such drivers, a CAD driver) skip with a message when the
 * seed has none.
 */

const params = (page: Page) => new URL(page.url()).searchParams;
const list = (page: Page) => page.getByTestId("audit-drivers-list");
const driverRows = (page: Page) => page.getByTestId("audit-driver-row");
const panels = (page: Page) => page.getByTestId("audit-weeks-panel");
const NO_LIMIT = "/accountant?tab=audit&from=&to=";

/**
 * Opens the driver page of a row of the drivers table by its URL, keeping every other parameter.
 * The name is no longer a link (spec 06, amended 2026-12-18), so the id is read from the row.
 */
async function openDriver(page: Page, row: Locator) {
  const id = await row.getAttribute("data-driver-uuid");
  const url = new URL(page.url());
  url.searchParams.set("driver", id ?? "");
  await page.goto(url.pathname + url.search);
}

async function loaded(page: Page) {
  await expect(list(page)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Loading drivers...")).toHaveCount(0, { timeout: 60_000 });
}

const money = (text: string) => Number(/\$([\d,]+\.\d{2})/.exec(text)?.[1].replace(/,/g, ""));

test.describe("Audit weeks (accountant)", () => {
  test("S1: the columns are Driver, Distance, Drive Time, Trips, Trips Subtotal and Paid, no Pay", async ({
    page,
  }) => {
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
    await expect(page.getByRole("columnheader", { name: /^Pay$/ })).toHaveCount(0);
  });

  test("S2: a click on a driver row opens its weeks, a second click closes them", async ({
    page,
  }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");

    await driverRows(page).first().locator("td").nth(3).click();
    await expect(panels(page)).toHaveCount(1);
    await expect(driverRows(page).first().getByTestId("audit-driver-toggle")).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    await driverRows(page).first().locator("td").nth(3).click();
    await expect(panels(page)).toHaveCount(0);
  });

  test("S3: two drivers can be open at once", async ({ page }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) < 2, "Fewer than two drivers in the seed.");

    await driverRows(page).nth(0).getByTestId("audit-driver-toggle").click();
    await driverRows(page).nth(1).getByTestId("audit-driver-toggle").click();
    await expect(panels(page)).toHaveCount(2);
  });

  test("S4: a week shows its dates, Bill #, Trips, Subtotal, Total and Paid or Not paid", async ({
    page,
  }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");

    await driverRows(page).first().getByTestId("audit-driver-toggle").click();
    const weekRows = panels(page).first().getByTestId("audit-week-row");
    await expect(weekRows.first()).toBeVisible();

    expect(await panels(page).first().locator("thead th").allTextContents()).toEqual([
      "Work tracker (week)",
      "Bill #",
      "Trips",
      expect.stringMatching(/^Subtotal \((USD|CAD)\)$/),
      expect.stringMatching(/^Total \((USD|CAD)\)$/),
      "Payment status",
    ]);
    for (const row of await weekRows.all()) {
      const cells = await row.locator("td").allInnerTexts();
      expect(cells[0].trim()).toMatch(/^[A-Z][a-z]{2} \d{2} - [A-Z][a-z]{2} \d{2}, \d{4}$/);
      expect(cells[1].trim()).toMatch(/^\d{2}\/\d{2}-\d{2}\/\d{2}$/);
      expect(cells[3].trim()).toMatch(/^\$[\d,]+\.\d{2}$/);
      expect(cells[4].trim()).toMatch(/^\$[\d,]+\.\d{2}$/);
      // Total = Subtotal + tax, so never less than the Subtotal.
      expect(money(cells[4])).toBeGreaterThanOrEqual(money(cells[3]));
      expect(cells[5].trim()).toMatch(/^(Paid|Not paid)$/);
    }
  });

  test("S5: a click on a week opens the Work Trackers page of that week in a new tab", async ({
    page,
    context,
  }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");

    await driverRows(page).first().getByTestId("audit-driver-toggle").click();
    const link = panels(page).first().getByTestId("audit-week-link").first();
    await expect(link).toHaveAttribute("href", /^\/work-trackers\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]+$/);
    await expect(link).toHaveAttribute("target", "_blank");

    const [opened] = await Promise.all([context.waitForEvent("page"), link.click()]);
    await expect(opened).toHaveURL(/\/work-trackers\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]+$/);
    // The Audit tab stays where it was.
    expect(page.url()).toContain("tab=audit");
  });

  test("S5b: a click on any cell of a week line opens the same page in a new tab", async ({
    page,
    context,
  }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");

    await driverRows(page).first().getByTestId("audit-driver-toggle").click();
    const week = panels(page).first().getByTestId("audit-week-row").first();
    const href = await week.getByTestId("audit-week-link").getAttribute("href");

    // The Subtotal cell, not the date link.
    const [opened] = await Promise.all([
      context.waitForEvent("page"),
      week.locator("td").nth(3).click(),
    ]);
    await expect(opened).toHaveURL(new RegExp(`${href}$`));
    expect(page.url()).toContain("tab=audit");
  });

  test("S6: a range that cuts a week still lists the whole week", async ({ page }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");
    await driverRows(page).first().getByTestId("audit-driver-toggle").click();
    const first = panels(page).first().getByTestId("audit-week-row").first();
    const label = (await first.locator("td").first().innerText()).trim();
    const subtotal = (await first.locator("td").nth(3).innerText()).trim();
    const href = await first.getByTestId("audit-week-link").getAttribute("href");
    const monday = /work-trackers\/(\d{4}-\d{2}-\d{2})\//.exec(href ?? "")?.[1];
    test.skip(!monday, "The first week has no link date.");

    // One day of that week: Wednesday, so the week is cut in half.
    const wednesday = new Date(`${monday}T00:00:00Z`);
    wednesday.setUTCDate(wednesday.getUTCDate() + 2);
    const day = wednesday.toISOString().slice(0, 10);
    await page.goto(`/accountant?tab=audit&from=${day}&to=${day}`);
    await loaded(page);
    await driverRows(page).first().getByTestId("audit-driver-toggle").click();

    const week = panels(page).first().getByTestId("audit-week-row").filter({ hasText: label });
    await expect(week).toHaveCount(1);
    await expect(week.locator("td").nth(3)).toHaveText(subtotal);
  });

  test("S7: Trips of a row equals the pager total of that driver's page for the same range", async ({
    page,
  }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");
    const trips = Number((await driverRows(page).first().locator("td").nth(3).innerText()).trim());

    await openDriver(page, driverRows(page).first());
    await expect(page.getByTestId("audit-table")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("Loading work trackers...")).toHaveCount(0, { timeout: 60_000 });
    const pager = page.getByRole("navigation", { name: "Pagination" });
    const total =
      (await pager.count()) > 0
        ? Number(/of (\d+)/.exec(await pager.innerText())?.[1])
        : await page.getByTestId("audit-row-status").count();
    expect(total).toBe(trips);
  });

  test("S8: the name is plain text: a click on it opens the weeks, not the driver page", async ({
    page,
  }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");

    await expect(driverRows(page).first().getByRole("link")).toHaveCount(0);
    await driverRows(page).first().locator("td").first().getByText(/\S/).last().click();
    await expect(panels(page)).toHaveCount(1);
    expect(params(page).has("driver")).toBe(false);
  });

  test("S9: a reload closes every driver", async ({ page }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");

    await driverRows(page).first().getByTestId("audit-driver-toggle").click();
    await expect(panels(page)).toHaveCount(1);
    await page.reload();
    await loaded(page);
    await expect(panels(page)).toHaveCount(0);
  });

  test("S10: the row's Trips Subtotal is the sum of the Subtotals of its weeks", async ({
    page,
  }) => {
    await page.goto(NO_LIMIT);
    await loaded(page);
    test.skip((await driverRows(page).count()) === 0, "No driver with a week in the seed.");

    const rowSubtotal = money(await driverRows(page).first().locator("td").nth(4).innerText());
    await driverRows(page).first().getByTestId("audit-driver-toggle").click();
    const subtotals = await panels(page)
      .first()
      .getByTestId("audit-week-row")
      .locator("td:nth-child(4)")
      .allInnerTexts();
    const sum = subtotals.map(money).reduce((a, b) => a + b, 0);
    expect(Math.round(sum * 100)).toBe(Math.round(rowSubtotal * 100));
  });
});
