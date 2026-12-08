import { test, expect, type Page } from "@playwright/test";
import { createRoiFixtures, type RoiBleacher } from "./helpers/roiFixtures";
import { defineRoiTests } from "./helpers/roiTests";

// docs/specs/accountant-roi-05-tab.md §4, S1 to S13, as an accountant. S13 needs the sync rules of
// docs/specs/accountant-roi-01-access.md to be deployed. Written, not run locally (project rule).
defineRoiTests("accountant");

// docs/specs/accountant-roi-06-events-without-lines.md §5, S15, changed by
// docs/specs/accountant-roi-08-revenue-by-event-start.md §5: no payment, the whole amount on the start
// day. Written, not run locally (project rule). It reads the data of the accountant's own year (2031)
// like S1 to S13, and finds its three bleachers by their own numbers in the table of every live
// bleacher.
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

  test("shares its contract amount equally over its bleachers, and earns it in full on the day the event starts", async ({
    page,
  }) => {
    // A booked event in USD (no sales office and no address) with no line item, a contract amount of
    // $3,000, three bleachers attached, starting on 2031-08-05, and no payment.
    const bleachers = [await fx.bleacher(), await fx.bleacher(), await fx.bleacher()];
    await fx.booking({
      name: `E2E ROI accountant S15 ${Date.now()}`,
      lines: [],
      contractCents: 300_000,
      bleachers,
      startDay: "2031-08-05",
    });

    await page.goto(ALL_TIME_URL);

    // Each part is 3,000 / 3 = 1,000 and it is earned in full, so each bleacher shows a Revenue of
    // $1,000. No cost: no ROI, and the margin is all of it.
    for (const bleacher of bleachers) {
      await expect(rowOf(page, bleacher).locator("td")).toHaveText(
        [String(bleacher.number), "$1,000", "$0", "$1,000", DASH, "100.00%"],
        SYNC,
      );
    }
  });
});
