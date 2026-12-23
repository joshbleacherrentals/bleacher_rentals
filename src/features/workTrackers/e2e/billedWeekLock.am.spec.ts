import { test, expect } from "@playwright/test";
import { seedWorkTrackerInBilledWeek, type SeededBilledWeek } from "./helpers/billedWeekFixtures";

// docs/specs/work-tracker-billed-week-lock.md §4, scenario 1. Written, not run.
test.use({ viewport: { width: 1280, height: 900 } });

test.describe("A week with a QuickBooks bill (account manager)", () => {
  let fixture: SeededBilledWeek;

  test.beforeAll(async () => {
    fixture = await seedWorkTrackerInBilledWeek();
  });

  test.afterAll(async () => {
    await fixture.cleanup();
  });

  test("the tracker opens read-only: no Unlock, no Save, no Delete", async ({ page }) => {
    await page.goto(`/work-trackers/${fixture.weekStart}/${fixture.driverUserUuid}`);
    await page.getByRole("row").filter({ hasText: fixture.note }).click();
    await expect(page.getByTestId("work-tracker-modal")).toBeVisible({ timeout: 60_000 });

    await expect(page.getByTestId("work-tracker-locked-banner")).toBeVisible();
    await expect(page.getByTestId("work-tracker-unlock-button")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
  });
});
