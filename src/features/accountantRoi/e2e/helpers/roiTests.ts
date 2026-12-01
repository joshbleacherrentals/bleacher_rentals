import { test, expect, type Page } from "@playwright/test";
import { failRates, mockRates } from "../../../dashboardAnalytics/e2e/helpers/analyticsPage";
import { createRoiFixtures, type RoiBleacher, type RoiFixtures } from "./roiFixtures";

/**
 * The ROI tab of /accountant (docs/specs/accountant-roi-05-tab.md §4, S1 to S13), written once and
 * run as the accountant and as the administrator by `roi.accountant.spec.ts` and
 * `roi.admin.spec.ts`. S14 (who cannot reach the tab) is `roiAccess.am.spec.ts` and
 * `roiAccess.viewer.spec.ts`; that an administrator and an accountant can is S1 and S13.
 *
 * The table lists every live bleacher, so a scenario that needs numbers makes a bleacher of its own
 * (./roiFixtures.ts), finds its row by `data-bleacher-number`, and opens the tab on a month of a year
 * far from any seeded data (2031 for the accountant, 2032 for the administrator, so the two runs
 * never share a day). Money is whole dollars, as the table shows it.
 *
 * Written, not run locally (project rule). The data is written with the service role and removed at
 * the end.
 */

const stamp = Date.now();
const DASH = "—";

/** A synced change reaches the page by itself; give it time. */
const SYNC = { timeout: 90_000 };

const tabNames = async (page: Page) =>
  (await page.getByRole("tab").allInnerTexts()).map((t) => t.trim().split("\n")[0]);

const roiUrl = (from: string, to: string) => `/accountant?tab=roi&roifrom=${from}&roito=${to}`;
const ALL_TIME_URL = "/accountant?tab=roi&roifrom=&roito=";

const rowOf = (page: Page, bleacher: RoiBleacher) =>
  page.locator(`[data-testid="roi-row"][data-bleacher-number="${bleacher.number}"]`);

/** The six cells of a bleacher's row: its number, Revenue, Costs, Profit, ROI and Margin. */
const expectRow = async (page: Page, bleacher: RoiBleacher, cells: string[]) => {
  await expect(rowOf(page, bleacher).locator("td")).toHaveText(
    [String(bleacher.number), ...cells],
    SYNC,
  );
};

/** "$1,234", "-$1,234", "380.86%" or a dash as a number; the dash is null. */
function parseCell(text: string): number | null {
  const trimmed = text.trim();
  return trimmed === DASH ? null : Number(trimmed.replace(/[$,%]/g, ""));
}

/** The values of one column of the table, from the first row to the last (index 0 is Bleacher). */
async function column(page: Page, index: number): Promise<(number | null)[]> {
  const texts = await page
    .locator(`[data-testid="roi-row"] td:nth-child(${index + 1})`)
    .allInnerTexts();
  return texts.map(parseCell);
}

/** Sorted in the direction, a dash being smaller than every number (D15). */
function isSorted(values: (number | null)[], direction: "asc" | "desc"): boolean {
  const smaller = (a: number | null, b: number | null) =>
    a === null ? b !== null : b !== null && a < b;
  for (let i = 1; i < values.length; i++) {
    const [before, after] =
      direction === "asc" ? [values[i - 1], values[i]] : [values[i], values[i - 1]];
    if (smaller(after, before)) return false;
  }
  return true;
}

const header = (page: Page, key: string) =>
  page.getByTestId(`roi-sort-${key}`).locator("xpath=ancestor::th");

/** The CSV a click on Export to CSV downloads, as text. */
async function downloadCsv(page: Page): Promise<{ name: string; text: string }> {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export to CSV" }).click(),
  ]);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return { name: download.suggestedFilename(), text: Buffer.concat(chunks).toString("utf-8") };
}

export function defineRoiTests(role: "accountant" | "admin") {
  // Each role works in a year of its own, so the two runs never share a day or a driver's week.
  const year = role === "admin" ? 2032 : 2031;
  const day = (month: string, dayOfMonth: string) => `${year}-${month}-${dayOfMonth}`;
  const month = (m: string) => roiUrl(day(m, "01"), day(m, "28"));

  const fx: RoiFixtures = createRoiFixtures();
  const name = (suffix: string) => `E2E ROI ${role} ${suffix} ${stamp}`;

  test.afterAll(async () => {
    await fx.cleanup();
  });

  /**
   * A bleacher with one booked event: a 4,100 line and a 5% discount (205), so one bleacher of the
   * type earns 3,895 (E1 of the plan), paid in two halves of 1,947.50 on the 5th and the 20th of
   * `m`. Revenue is $3,895 for the month, and $1,948 (half) for the 5th alone (E5).
   */
  async function paidBleacher(m: string, suffix: string): Promise<RoiBleacher> {
    const typeId = await fx.bleacherTypeId();
    const bleacher = await fx.bleacher({ typeId });
    await fx.booking({
      name: name(suffix),
      lines: [{ typeId, quantity: 1, valueCents: 410_000 }],
      discountCents: 20_500,
      bleachers: [bleacher],
      payments: [
        { amountCents: 194_750, paidDay: day(m, "05") },
        { amountCents: 194_750, paidDay: day(m, "20") },
      ],
    });
    return bleacher;
  }

  test("S1: ROI is the last tab, after KPI, and ?tab=roi opens it on All time with no receivables controls", async ({
    page,
  }) => {
    await page.goto("/accountant");
    await expect(page.getByRole("tab", { name: "Collections" })).toHaveAttribute(
      "aria-selected",
      "true",
      { timeout: 60_000 },
    );
    expect(await tabNames(page)).toEqual([
      "Collections",
      "AR Deposits",
      "Need attention",
      "Audit",
      "KPI",
      "ROI",
    ]);

    await page.getByRole("tab", { name: "ROI" }).click();

    await expect(page).toHaveURL(/[?&]tab=roi(&|$)/);
    await expect(page.getByTestId("roi-tab")).toBeVisible();
    await expect(page).toHaveURL(/[?&]roifrom=(&|$)/);
    await expect(page).toHaveURL(/[?&]roito=(&|$)/);
    await expect(page.getByTestId("roi-currency-caption")).toHaveText("All amounts are in USD.");
    await expect(page.getByPlaceholder(/^Search by name, invoice #/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Filters/ })).toHaveCount(0);
    await expect(page.getByRole("switch", { name: "Show Deleted" })).toHaveCount(0);
  });

  test("S2: every live bleacher is listed, one with nothing too, and a deleted one is not", async ({
    page,
  }) => {
    const empty = await fx.bleacher();
    const gps = await fx.bleacher({ gps: true });
    const deleted = await fx.bleacher({ deleted: true });

    await page.goto(ALL_TIME_URL);

    // No payment, no tracker, no repair and no GPS device: $0 and two dashes.
    await expectRow(page, empty, ["$0", "$0", "$0", DASH, DASH]);
    // Only the GPS cost: $120 a year a day, so under a dollar on the day it was made. It rounds to
    // $0, the loss is the whole of the cost (ROI -100%) and there is no revenue to take a margin of.
    await expect(rowOf(page, gps).locator("td").nth(4)).toHaveText("-100.00%", SYNC);
    await expect(rowOf(page, gps).locator("td").nth(5)).toHaveText(DASH);
    await expect(rowOf(page, deleted)).toHaveCount(0);
  });

  test("S3: the table opens by bleacher number, ascending, and the Bleacher header turns it descending", async ({
    page,
  }) => {
    await fx.bleacher();
    await page.goto(ALL_TIME_URL);
    await expect(page.getByTestId("roi-row").first()).toBeVisible(SYNC);

    await expect(header(page, "number")).toHaveAttribute("aria-sort", "ascending");
    expect(isSorted(await column(page, 0), "asc")).toBe(true);

    await page.getByTestId("roi-sort-number").click();

    await expect(header(page, "number")).toHaveAttribute("aria-sort", "descending");
    expect(isSorted(await column(page, 0), "desc")).toBe(true);
  });

  test("S4: a first click on a number column sorts from the largest, a second from the smallest, a dash first when ascending", async ({
    page,
  }) => {
    await fx.bleacher();
    await page.goto(ALL_TIME_URL);
    await expect(page.getByTestId("roi-row").first()).toBeVisible(SYNC);

    const columns = { revenue: 1, costs: 2, profit: 3, roi: 4, margin: 5 };
    for (const [key, index] of Object.entries(columns)) {
      await page.getByTestId(`roi-sort-${key}`).click();
      await expect(header(page, key)).toHaveAttribute("aria-sort", "descending");
      expect(isSorted(await column(page, index), "desc"), `${key}, first click`).toBe(true);

      await page.getByTestId(`roi-sort-${key}`).click();
      await expect(header(page, key)).toHaveAttribute("aria-sort", "ascending");
      expect(isSorted(await column(page, index), "asc"), `${key}, second click`).toBe(true);
    }
  });

  test("S5: a bleacher paid in two halves earns $3,895, and half of it for the first day alone", async ({
    page,
  }) => {
    const bleacher = await paidBleacher("01", "S5");

    await page.goto(month("01"));
    // Both payments: the price after the discount. No cost, so no ROI; the margin is all of it.
    await expectRow(page, bleacher, ["$3,895", "$0", "$3,895", DASH, "100.00%"]);

    // Only the first payment, on the 5th: half of the booking is paid, half of it is earned.
    await page.goto(roiUrl(day("01", "05"), day("01", "05")));
    await expectRow(page, bleacher, ["$1,948", "$0", "$1,948", DASH, "100.00%"]);
  });

  test("S6: two completed work trackers of 300 and a repair of 200 add $800 of costs", async ({
    page,
  }) => {
    const bleacher = await paidBleacher("02", "S6");
    await fx.completedTracker({ bleacher, day: day("02", "12"), payCents: 30_000 });
    await fx.completedTracker({ bleacher, day: day("02", "13"), payCents: 30_000 });
    await fx.repair({ bleacher, day: day("02", "14"), laborCents: 20_000 });

    await page.goto(month("02"));

    // No GPS device, so the costs are the 800 alone: profit 3,095, ROI 3,095 / 800, margin
    // 3,095 / 3,895.
    await expectRow(page, bleacher, ["$3,895", "$800", "$3,095", "386.88%", "79.46%"]);
  });

  test("S7: revenue 0 with costs is ROI -100.00% and no margin; costs 0 is no ROI", async ({
    page,
  }) => {
    const typeId = await fx.bleacherTypeId();
    const lost = await fx.bleacher({ typeId });
    await fx.repair({ bleacher: lost, day: day("03", "10"), laborCents: 20_000 });
    const free = await paidBleacher("03", "S7");

    await page.goto(month("03"));

    await expectRow(page, lost, ["$0", "$200", "-$200", "-100.00%", DASH]);
    await expectRow(page, free, ["$3,895", "$0", "$3,895", DASH, "100.00%"]);
  });

  test("S8: a preset or a date changes the numbers, and the KPI and Audit ranges neither change nor are changed", async ({
    page,
  }) => {
    const bleacher = await paidBleacher("04", "S8");
    const others = "kfrom=2030-05-01&kto=2030-05-31&from=2030-04-01&to=2030-04-30";

    await page.goto(`${month("04")}&${others}`);
    await expectRow(page, bleacher, ["$3,895", "$0", "$3,895", DASH, "100.00%"]);

    // Editing From to the 10th leaves only the payment of the 20th.
    await page.getByLabel("From").fill(day("04", "10"));
    await expectRow(page, bleacher, ["$1,948", "$0", "$1,948", DASH, "100.00%"]);
    await expect(page).toHaveURL(new RegExp(`roifrom=${day("04", "10")}`));

    // A preset: All time is roifrom=&roito=, and it holds the whole 3,895 again.
    await page.getByLabel("Period").selectOption({ label: "All time" });
    await expect(page).toHaveURL(/[?&]roifrom=(&|$)/);
    await expect(page).toHaveURL(/[?&]roito=(&|$)/);
    await expectRow(page, bleacher, ["$3,895", "$0", "$3,895", DASH, "100.00%"]);

    // The other tabs' ranges were not touched by any of it.
    const params = new URL(page.url()).searchParams;
    expect(params.get("kfrom")).toBe("2030-05-01");
    expect(params.get("kto")).toBe("2030-05-31");
    expect(params.get("from")).toBe("2030-04-01");
    expect(params.get("to")).toBe("2030-04-30");

    // And a change on the KPI tab does not change this range.
    await page.getByRole("tab", { name: "KPI" }).click();
    await expect(page.getByTestId("kpi-tab")).toBeVisible();
    await page.getByLabel("Period").selectOption({ label: "This month" });
    await page.getByRole("tab", { name: "ROI" }).click();
    await expect(page.getByTestId("roi-tab")).toBeVisible();
    await expect(page).toHaveURL(/[?&]roifrom=(&|$)/);
    await expect(page).toHaveURL(/[?&]roito=(&|$)/);
  });

  test("S9: a start date after the end date shows the message and no table", async ({ page }) => {
    await page.goto(roiUrl(day("02", "01"), day("01", "01")));

    await expect(page.getByTestId("roi-message")).toHaveText(
      "The start date is after the end date.",
      { timeout: 60_000 },
    );
    await expect(page.getByTestId("roi-table")).toHaveCount(0);
  });

  test("S10: Export to CSV downloads one row per bleacher in the sort on the screen, as shown but without symbols, and is off where no file is registered", async ({
    page,
  }) => {
    const bleacher = await paidBleacher("05", "S10");
    const exportButton = page.getByRole("button", { name: "Export to CSV" });

    await page.goto(month("05"));
    await expectRow(page, bleacher, ["$3,895", "$0", "$3,895", DASH, "100.00%"]);
    await expect(exportButton).toBeEnabled();

    // Revenue, from the largest: the bleacher of this scenario is the only one with revenue.
    await page.getByTestId("roi-sort-revenue").click();
    await expect(header(page, "revenue")).toHaveAttribute("aria-sort", "descending");
    const screenRows = await page.getByTestId("roi-row").count();

    const { name: fileName, text } = await downloadCsv(page);
    const lines = text.replace("﻿", "").split("\r\n");
    expect(fileName).toMatch(/^roi-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(lines[0]).toBe("Bleacher,Revenue,Costs,Profit,ROI,Margin");
    expect(lines.length - 1).toBe(screenRows);
    // The first row is the largest revenue; a dash (no ROI) is an empty cell; no $ and no %.
    expect(lines[1]).toBe(`${bleacher.number},3895,0,3895,,100.00`);
    expect(text).not.toMatch(/[$%]/);
    // The order of the file is the order on the screen.
    const onScreen = (await column(page, 0)).map(String);
    expect(lines.slice(1).map((line) => line.split(",")[0])).toEqual(onScreen);

    // The KPI tab registers no file, so the button is off there: the ROI file does not stay.
    await page.getByRole("tab", { name: "KPI" }).click();
    await expect(page.getByTestId("kpi-tab")).toBeVisible();
    await expect(exportButton).toBeDisabled();
  });

  test("S11: with the exchange-rate service blocked, a CAD booking is converted at 1.37 and the note says so; with it reachable there is no note", async ({
    page,
  }) => {
    // C$1,370.00 paid in full on a past business day, in a Canadian sales office.
    const typeId = await fx.bleacherTypeId();
    const bleacher = await fx.bleacher({ typeId });
    const paidDay = "2026-11-10";
    await fx.booking({
      name: name("S11"),
      currency: "CAD",
      lines: [{ typeId, quantity: 1, valueCents: 137_000 }],
      bleachers: [bleacher],
      payments: [{ amountCents: 137_000, paidDay }],
    });
    const url = roiUrl(paidDay, paidDay);

    // The service is reachable and says 1 CAD is 0.50 USD: C$1,370.00 is $685, and there is no note.
    await mockRates(page, 0.5);
    await page.goto(url);
    await expectRow(page, bleacher, ["$685", "$0", "$685", DASH, "100.00%"]);
    await expect(page.getByTestId("roi-note")).toHaveCount(0);

    // The service is blocked: the fixed rate 1 USD = 1.37 CAD makes it $1,000, and the note says so.
    await page.unroute("https://api.frankfurter.dev/**");
    await failRates(page);
    await page.goto(url);
    await expectRow(page, bleacher, ["$1,000", "$0", "$1,000", DASH, "100.00%"]);
    await expect(page.getByTestId("roi-note")).toHaveText(
      /^\d+ amounts? in CAD (was|were) converted at the fixed rate 1 USD = 1\.37 CAD because the exchange rates are not available\.$/,
    );
  });

  test("S12: the (i) of Revenue, Costs, Profit, ROI and Margin shows its text on hover, and Bleacher has none", async ({
    page,
  }) => {
    await page.goto(month("06"));
    await expect(page.getByTestId("roi-table")).toBeVisible(SYNC);

    const hints: [string, string][] = [
      ["Revenue", "So tax is never revenue"],
      ["Costs", "$120 a year for each bleacher with a GPS tracker"],
      ["Profit", "Revenue minus Costs."],
      ["ROI", "Profit divided by Costs, in percent. A dash when Costs are 0."],
      ["Margin", "Profit divided by Revenue, in percent. A dash when Revenue is 0."],
    ];
    for (const [label, text] of hints) {
      await page.getByRole("button", { name: `About ${label}` }).hover();
      await expect(page.getByRole("tooltip")).toContainText(text);
    }
    await expect(page.getByRole("button", { name: "About Bleacher" })).toHaveCount(0);
  });

  test(`S13: ${role} sees the cost of a repair`, async ({ page }) => {
    // Needs the sync rules of spec 01 for the accountant: until they are deployed the repair costs 0.
    const bleacher = await fx.bleacher();
    await fx.repair({ bleacher, day: day("07", "10"), laborCents: 35_000 });

    await page.goto(month("07"));

    await expectRow(page, bleacher, ["$0", "$350", "-$350", "-100.00%", DASH]);
  });
}
