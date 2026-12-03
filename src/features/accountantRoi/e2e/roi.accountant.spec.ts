import { test, expect, type Page } from "@playwright/test";
import { createRoiFixtures, type RoiBleacher } from "./helpers/roiFixtures";
import { defineRoiTests } from "./helpers/roiTests";

// docs/specs/accountant-roi-05-tab.md §4, S1 to S13, as an accountant. S13 needs the sync rules of
// docs/specs/accountant-roi-01-access.md to be deployed. Written, not run locally (project rule).
defineRoiTests("accountant");

// docs/specs/accountant-roi-06-events-without-lines.md §5, S15. Written, not run locally (project
// rule). It reads the data of the accountant's own year (2031) like S1 to S13, and finds its three
// bleachers by their own numbers in the table of every live bleacher.
const DASH = "—";
const SYNC = { timeout: 90_000 };
const ALL_TIME_URL = "/accountant?tab=roi&roifrom=&roito=";

const rowOf = (page: Page, bleacher: RoiBleacher) =>
  page.locator(`[data-testid="roi-row"][data-bleacher-number="${bleacher.number}"]`);

test.describe("S15: a booking with no line items", () => {
  const fx = createRoiFixtures();

  test.afterAll(async () => {
    await fx.cleanup();
  });

  test("shares its contract amount equally over its bleachers, and earns it as the payment arrives", async ({
    page,
  }) => {
    // A booked event in USD (no sales office, D30) with no line item, a contract amount of $3,000
    // and three bleachers attached, one `succeeded` payment of $1,500.
    const bleachers = [await fx.bleacher(), await fx.bleacher(), await fx.bleacher()];
    await fx.booking({
      name: `E2E ROI accountant S15 ${Date.now()}`,
      lines: [],
      contractCents: 300_000,
      bleachers,
      payments: [{ amountCents: 150_000, paidDay: "2031-08-05" }],
    });

    await page.goto(ALL_TIME_URL);

    // 1,500 / 3,000 = 0.5 of the booking is paid and each part is 3,000 / 3 = 1,000, so each
    // bleacher shows a Revenue of $500. No cost: no ROI, and the margin is all of it.
    for (const bleacher of bleachers) {
      await expect(rowOf(page, bleacher).locator("td")).toHaveText(
        [String(bleacher.number), "$500", "$0", "$500", DASH, "100.00%"],
        SYNC,
      );
    }
  });
});
