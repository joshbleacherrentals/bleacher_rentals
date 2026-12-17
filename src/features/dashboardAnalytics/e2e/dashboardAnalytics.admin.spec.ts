import { test, expect, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatPercent, formatUsd, formatUsdWhole } from "../utils/analyticsFormat";
import { convertCents } from "../utils/exchangeRates";
import {
  CAD_RATE,
  cardNote,
  cardValue,
  centsOf,
  chartOf,
  choosePeriod,
  expectWholePage,
  failRates,
  mockRates,
  openAnalytics,
  openReportsNote,
  periodButton,
  periodOption,
  readyOf,
  TABLE_NAMES,
} from "./helpers/analyticsPage";
import {
  SERVICE_CAD,
  SERVICE_USD,
  SERVICE_USD_2,
  YEARS,
  expectedCompletedCostCents,
  expectedOpenReports,
  expectedReady,
  expectedSpendCents,
  serviceTotal,
  withFixtures,
} from "./helpers/dashboardAnalyticsFixtures";

/**
 * The Dashboard & Analytics page as an administrator sees it. The database already holds repairs
 * and other specs seed theirs at the same time, so a total is never assumed: the spec waits until
 * the card equals the figure worked out from the database (the oracles of the fixtures), and the
 * scenarios that need an exact total seed into a year no real repair is in. The Frankfurter calls
 * are answered by `page.route`; no spec reaches the real API. Written, not run (project rule).
 * Spec: docs/specs/dashboard-analytics-05-page.md §6 (S6 to S10, S12) and
 * docs/specs/dashboard-analytics-06-open-damage-reports-card.md §7 (S14 to S16) and
 * docs/specs/dashboard-analytics-07-bleachers-ready-major-reports.md §7 (S8 rewritten) and
 * docs/specs/dashboard-analytics-08-completed-repairs-cost-breakdown.md §7 (S17).
 */

const POLL = { timeout: 60_000 };
const currentYear = () => new Date().getFullYear();

test.describe("Dashboard & Analytics (administrator)", () => {
  test.beforeEach(async ({ page }) => {
    await mockRates(page);
  });

  test("S6: shows the six cards, the four tables and the chart, and the total is the spend of the current year", async ({
    page,
  }) => {
    await withFixtures(async (fx) => {
      const year = currentYear();
      const bleacher = await fx.addBleacher();
      await fx.addRepair({ day: `${year}-03-10`, bleacher, services: [SERVICE_USD] });
      await fx.addRepair({ day: `${year}-04-11`, bleacher, services: [SERVICE_USD_2] });
      const seeded = serviceTotal(SERVICE_USD) + serviceTotal(SERVICE_USD_2);

      await openAnalytics(page);
      await expectWholePage(page);

      // The card equals the figure worked out from the database, and that figure holds our seeds.
      await expect
        .poll(
          async () =>
            centsOf(await cardValue(page, "total").textContent()) -
            (await expectedSpendCents(fx.supabase, { year }, CAD_RATE)),
          POLL,
        )
        .toBe(0);
      expect(await expectedSpendCents(fx.supabase, { year }, CAD_RATE)).toBeGreaterThanOrEqual(
        seeded,
      );

      // The caption names the number of live bleachers, ours included.
      await expect
        .poll(async () => {
          const { total } = await expectedReady(fx.supabase);
          return (
            (await cardNote(page, "total").textContent()) ===
            `${year} spend across ${total} bleachers`
          );
        }, POLL)
        .toBe(true);

      await expect(chartOf(page)).toBeVisible();
    });
  });

  test("S7: the dropdown lists the current year, an earlier year and All time, and every figure follows the choice", async ({
    page,
  }) => {
    await withFixtures(async (fx) => {
      const year = currentYear();
      const bleacher = await fx.addBleacher();
      await fx.addRepair({ day: `${year}-05-05`, bleacher, services: [SERVICE_USD] });
      await fx.addRepair({ day: `${YEARS.list}-05-05`, bleacher, services: [SERVICE_USD_2] });

      await openAnalytics(page);

      await periodButton(page).click();
      await expect(periodOption(page, String(year))).toBeVisible();
      await expect(periodOption(page, String(YEARS.list))).toBeVisible(POLL);
      await expect(periodOption(page, "All time")).toBeVisible();
      await page.keyboard.press("Escape");

      // The earlier year holds only our repair, so its total is exactly that repair.
      await choosePeriod(page, String(YEARS.list));
      await expect(cardValue(page, "total")).toHaveText(
        formatUsd(serviceTotal(SERVICE_USD_2)),
        POLL,
      );
      await expect
        .poll(async () => {
          const { total } = await expectedReady(fx.supabase);
          return (
            (await cardNote(page, "total").textContent()) ===
            `${YEARS.list} spend across ${total} bleachers`
          );
        }, POLL)
        .toBe(true);

      // All time is the sum of every year, ours included.
      await choosePeriod(page, "All time");
      await expect
        .poll(
          async () =>
            centsOf(await cardValue(page, "total").textContent()) -
            (await expectedSpendCents(fx.supabase, "all", CAD_RATE)),
          POLL,
        )
        .toBe(0);
      await expect
        .poll(
          async () =>
            ((await cardNote(page, "total").textContent()) ?? "").startsWith(
              "All-time spend across",
            ),
          POLL,
        )
        .toBe(true);
    });
  });

  test("S8: only an open major damage report blocks a bleacher in Bleachers Ready; repairs and minor reports do not, and the period does not move it", async ({
    page,
  }) => {
    await withFixtures(async (fx) => {
      const bleacher = await fx.addBleacher();
      await openAnalytics(page);

      /** Waits until the card equals the database, then returns what the database says. */
      const settle = async () => {
        let seen = { ready: -1, total: -1, blocked: new Set<string>() };
        await expect
          .poll(async () => {
            seen = await expectedReady(fx.supabase);
            return (
              (await cardNote(page, "ready").textContent()) ===
              `${seen.ready} of ${seen.total} ready to go`
            );
          }, POLL)
          .toBe(true);
        return seen;
      };

      // A fresh bleacher with no report is ready.
      const free = await settle();
      expect(free.blocked.has(bleacher.uuid)).toBe(false);

      // An open repair on it does not block it (spec 07: repairs play no part).
      await fx.addRepair({
        day: `${currentYear()}-06-06`,
        bleacher,
        status: "inbound",
        services: [SERVICE_USD],
      });
      const repaired = await settle();
      expect(repaired.ready).toBe(free.ready);

      // An open minor report does not block it either.
      await fx.addReport(bleacher, { severity: "minor" });
      const minor = await settle();
      expect(minor.blocked.has(bleacher.uuid)).toBe(false);
      expect(minor.ready).toBe(free.ready);

      // An open major report does: the card is one lower.
      const major = await fx.addReport(bleacher, { severity: "major" });
      const blocked = await settle();
      expect(blocked.blocked.has(bleacher.uuid)).toBe(true);
      expect(blocked.ready).toBe(free.ready - 1);

      // The card is about today: choosing another period does not move it.
      const before = await cardNote(page, "ready").textContent();
      await choosePeriod(page, "All time");
      await expect(cardNote(page, "ready")).toHaveText(before ?? "");
      expect(readyOf(before)?.total).toBeGreaterThan(0);

      // Resolving the major report gives the bleacher back, minor report and repair still open.
      await fx.resolveReport(major);
      const back = await settle();
      expect(back.blocked.has(bleacher.uuid)).toBe(false);
      expect(back.ready).toBe(free.ready);
    });
  });

  test("S9: a CAD repair is converted at the rate of the API, to the cent, and the note says so", async ({
    page,
  }) => {
    await withFixtures(async (fx) => {
      const bleacher = await fx.addBleacher();
      await fx.addRepair({ day: `${YEARS.converted}-05-10`, bleacher, services: [SERVICE_USD] });
      await fx.addRepair({
        day: `${YEARS.converted}-05-12`,
        bleacher,
        currency: "CAD",
        services: [SERVICE_CAD],
      });
      // The year holds only our two repairs, so the total is exactly the USD repair plus the CAD
      // one converted whole at the rate the stand-in answers.
      const expected =
        serviceTotal(SERVICE_USD) + convertCents(serviceTotal(SERVICE_CAD), CAD_RATE);

      await openAnalytics(page);
      await periodButton(page).click();
      await expect(periodOption(page, String(YEARS.converted))).toBeVisible(POLL);
      await periodOption(page, String(YEARS.converted)).click();

      await expect(cardValue(page, "total")).toHaveText(formatUsd(expected), POLL);
      await expect(page.getByTestId("cad-note-text")).toHaveText(
        "1 CAD repair was converted to USD at the Frankfurter (ECB) rate of its Repair from day.",
      );
      await expect(page.getByTestId("rate-missing")).toHaveCount(0);
    });
  });

  test("S10: with no rate and no memory, the CAD repair is left out and the amber line says so", async ({
    page,
  }) => {
    await withFixtures(async (fx) => {
      const bleacher = await fx.addBleacher();
      await fx.addRepair({ day: `${YEARS.noRate}-05-10`, bleacher, services: [SERVICE_USD] });
      await fx.addRepair({
        day: `${YEARS.noRate}-05-12`,
        bleacher,
        currency: "CAD",
        services: [SERVICE_CAD],
      });

      // The call is aborted, and the browser remembers no rate.
      await page.unroute("https://api.frankfurter.dev/**");
      await failRates(page);

      await openAnalytics(page);
      await periodButton(page).click();
      await expect(periodOption(page, String(YEARS.noRate))).toBeVisible(POLL);
      await periodOption(page, String(YEARS.noRate)).click();

      await expect(page.getByTestId("rate-missing-text")).toHaveText(
        "1 CAD repair has no exchange rate yet and is not counted. Open the page again when you are online.",
        POLL,
      );
      await expect(page.getByTestId("cad-note")).toHaveCount(0);
      await expect(cardValue(page, "total")).toHaveText(formatUsd(serviceTotal(SERVICE_USD)));
    });
  });

  test("S12: a budget of the current year shows its percent, and a smaller one shows the red card with Over budget", async ({
    page,
  }) => {
    await withFixtures(async (fx) => {
      const year = currentYear();
      const bleacher = await fx.addBleacher();
      await fx.addRepair({ day: `${year}-07-07`, bleacher, services: [SERVICE_USD] });
      const spend = () => expectedSpendCents(fx.supabase, { year }, CAD_RATE);
      const first = await spend();
      expect(first).toBeGreaterThan(0);

      await openAnalytics(page);

      // A budget four times the spend: a quarter used, not over.
      const roomy = first * 4;
      await fx.setBudget(year, roomy);
      // The card says "Budget not set" until the sync rule of spec 04 delivers the row; without that
      // rule running locally there is nothing to see, and the scenario skips itself.
      try {
        await expect(page.getByTestId("budget-value")).not.toHaveText("—", {
          timeout: 45_000,
        });
      } catch {
        test.skip(true, "MaintenanceBudgets is not synced here (the sync rule of spec 04)");
      }
      await expect
        .poll(
          async () =>
            (await page.getByTestId("budget-value").textContent()) ===
            formatPercent((await spend()) / roomy),
          POLL,
        )
        .toBe(true);
      await expect(page.getByTestId("budget-over-badge")).toHaveCount(0);
      await expect(page.getByTestId("budget-line-2")).toHaveText(
        `Budget ${year}: ${formatUsdWhole(roomy)}`,
      );

      // A budget of half the spend: over it, red, with the words, and a negative remaining.
      await fx.setBudget(year, Math.max(1, Math.floor(first / 2)));
      await expect(page.getByTestId("budget-over-badge")).toBeVisible(POLL);
      await expect(page.getByTestId("budget-over-badge")).toHaveText("Over budget");
      await expect(page.getByTestId("budget-value")).toHaveCSS("color", "rgb(185, 28, 28)");
      await expect(page.getByTestId("budget-line-1")).toContainText("Remaining: -$");
    });
  });

  /**
   * Waits until the card Active Open Work Orders equals the database, then returns what the
   * database says. The e2e database is shared and other specs seed reports at the same time, so a
   * total is never assumed: the seeds are checked per bleacher.
   */
  const settleOpenCard = async (page: Page, supabase: SupabaseClient) => {
    let seen: Awaited<ReturnType<typeof expectedOpenReports>> | null = null;
    await expect
      .poll(async () => {
        seen = await expectedOpenReports(supabase);
        return (
          (await cardValue(page, "open").textContent()) === String(seen.bleachers) &&
          (await cardNote(page, "open").textContent()) === openReportsNote(seen.reports)
        );
      }, POLL)
      .toBe(true);
    if (seen === null) throw new Error("the open card never settled");
    return seen as Awaited<ReturnType<typeof expectedOpenReports>>;
  };

  test("S14: two open reports on one bleacher count that bleacher once, the caption counts both, and the period does not move the card", async ({
    page,
  }) => {
    await withFixtures(async (fx) => {
      const bleacher = await fx.addBleacher();
      await openAnalytics(page);
      const free = await settleOpenCard(page, fx.supabase);
      expect(free.perBleacher.has(bleacher.uuid)).toBe(false);

      await fx.addReport(bleacher);
      await fx.addReport(bleacher);
      const held = await settleOpenCard(page, fx.supabase);
      expect(held.perBleacher.get(bleacher.uuid)).toBe(2);

      // The card is about today: choosing another period does not move it.
      const value = await cardValue(page, "open").textContent();
      const note = await cardNote(page, "open").textContent();
      await choosePeriod(page, "All time");
      await expect(cardValue(page, "open")).toHaveText(value ?? "");
      await expect(cardNote(page, "open")).toHaveText(note ?? "");
      await choosePeriod(page, String(YEARS.list));
      await expect(cardValue(page, "open")).toHaveText(value ?? "");
      await expect(cardNote(page, "open")).toHaveText(note ?? "");
    });
  });

  test("S15: a resolved report, a deleted report and a report with its photo still uploading change neither number", async ({
    page,
  }) => {
    await withFixtures(async (fx) => {
      const bleacher = await fx.addBleacher();
      const resolved = await fx.addReport(bleacher);
      await fx.resolveReport(resolved);
      const deleted = await fx.addReport(bleacher);
      await fx.deleteReport(deleted);
      await fx.addReport(bleacher, { photo: "pending" });

      await openAnalytics(page);
      const seen = await settleOpenCard(page, fx.supabase);
      // The database holds three reports of this bleacher and none of them is open for the page.
      expect(seen.perBleacher.has(bleacher.uuid)).toBe(false);
    });
  });

  test("S17: the cost block adds the line items of the completed repairs only, a CAD repair converted whole, and follows the period", async ({
    page,
  }) => {
    await withFixtures(async (fx) => {
      const year = YEARS.costs;
      const bleacher = await fx.addBleacher();
      await fx.addRepair({
        day: `${year}-03-10`,
        bleacher,
        status: "completed",
        services: [SERVICE_USD, SERVICE_USD_2],
      });
      await fx.addRepair({
        day: `${year}-04-11`,
        bleacher,
        status: "completed",
        currency: "CAD",
        services: [SERVICE_CAD],
      });
      // An open repair with line items: it moves the card Total Fleet Maintenance Spend, not the block.
      await fx.addRepair({
        day: `${year}-05-12`,
        bleacher,
        status: "in_repair",
        services: [SERVICE_USD],
      });

      // The year holds only our repairs: the two completed ones, the CAD one converted whole.
      const expected = {
        labor: SERVICE_USD.labor + SERVICE_USD_2.labor + convertCents(SERVICE_CAD.labor, CAD_RATE),
        parts: SERVICE_USD.parts + SERVICE_USD_2.parts + convertCents(SERVICE_CAD.parts, CAD_RATE),
        tax: SERVICE_USD.tax + SERVICE_USD_2.tax + convertCents(SERVICE_CAD.tax, CAD_RATE),
        freight:
          SERVICE_USD.freight + SERVICE_USD_2.freight + convertCents(SERVICE_CAD.freight, CAD_RATE),
        creditCardFee:
          SERVICE_USD.creditCardFee +
          SERVICE_USD_2.creditCardFee +
          convertCents(SERVICE_CAD.creditCardFee, CAD_RATE),
      };
      // The oracle reads the same seeds, by its own query.
      expect(await expectedCompletedCostCents(fx.supabase, { year }, CAD_RATE)).toEqual(expected);

      await openAnalytics(page);
      await periodButton(page).click();
      await expect(periodOption(page, String(year))).toBeVisible(POLL);
      await periodOption(page, String(year)).click();

      const cells = page.getByRole("table", { name: TABLE_NAMES[4] }).getByRole("cell");
      await expect(cells).toHaveText(
        [
          expected.labor,
          expected.parts,
          expected.tax,
          expected.freight,
          expected.creditCardFee,
        ].map(formatUsd),
        POLL,
      );
      // The open repair is in the card but not in the block.
      const everything =
        serviceTotal(SERVICE_USD) +
        serviceTotal(SERVICE_USD_2) +
        convertCents(serviceTotal(SERVICE_CAD), CAD_RATE) +
        serviceTotal(SERVICE_USD);
      await expect(cardValue(page, "total")).toHaveText(formatUsd(everything), POLL);

      // All time adds every year; the shared database holds other repairs, so it waits for the oracle.
      await choosePeriod(page, "All time");
      await expect
        .poll(async () => {
          const all = await expectedCompletedCostCents(fx.supabase, "all", CAD_RATE);
          const shown = await cells.allTextContents();
          return (
            JSON.stringify(shown) ===
            JSON.stringify(
              [all.labor, all.parts, all.tax, all.freight, all.creditCardFee].map(formatUsd),
            )
          );
        }, POLL)
        .toBe(true);
    });
  });

  test("S16: when the open reports are resolved the card goes back", async ({ page }) => {
    await withFixtures(async (fx) => {
      const bleacher = await fx.addBleacher();
      const first = await fx.addReport(bleacher);
      const second = await fx.addReport(bleacher);
      await openAnalytics(page);
      const held = await settleOpenCard(page, fx.supabase);
      expect(held.perBleacher.get(bleacher.uuid)).toBe(2);

      await fx.resolveReport(first);
      await fx.resolveReport(second);
      const back = await settleOpenCard(page, fx.supabase);
      expect(back.perBleacher.has(bleacher.uuid)).toBe(false);
    });
  });
});
