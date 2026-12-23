import { test, expect } from "@playwright/test";
import { seedWorkTrackerInBilledWeek, type SeededBilledWeek } from "./helpers/billedWeekFixtures";

// docs/specs/work-tracker-billed-week-lock.md §4, scenarios 2 and 3. Written, not run: the admin
// session does not run locally.
test.use({ viewport: { width: 1280, height: 900 } });

test.describe("A week with a QuickBooks bill (admin)", () => {
  let fixture: SeededBilledWeek;

  test.beforeAll(async () => {
    fixture = await seedWorkTrackerInBilledWeek();
  });

  test.afterAll(async () => {
    await fixture.cleanup();
  });

  async function openTracker(page: import("@playwright/test").Page) {
    await page.goto(`/work-trackers/${fixture.weekStart}/${fixture.driverUserUuid}`);
    await page.getByRole("row").filter({ hasText: fixture.note }).click();
    await expect(page.getByTestId("work-tracker-modal")).toBeVisible({ timeout: 60_000 });
  }

  test("the tracker is locked, and an administrator can unlock it for one Save", async ({
    page,
  }) => {
    await openTracker(page);

    await expect(page.getByTestId("work-tracker-locked-banner")).toContainText(
      "This week has a QuickBooks bill, so this work tracker is locked.",
    );
    await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);

    await page.getByTestId("work-tracker-unlock-button").click();
    // Unlock asks for a reason first.
    await expect(page.getByTestId("unlock-work-tracker-confirm")).toBeDisabled();
    await page.getByTestId("unlock-work-tracker-reason").fill("The pay was entered wrong");
    await page.getByTestId("unlock-work-tracker-confirm").click();

    await expect(page.getByTestId("work-tracker-unlocked-banner")).toContainText(
      "The pay was entered wrong",
    );
    await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  });

  test("closing the window after Unlock writes nothing: the tracker is locked again", async ({
    page,
  }) => {
    await openTracker(page);
    await page.getByTestId("work-tracker-unlock-button").click();
    await page.getByTestId("unlock-work-tracker-reason").fill("Changed my mind");
    await page.getByTestId("unlock-work-tracker-confirm").click();
    await expect(page.getByTestId("work-tracker-unlocked-banner")).toBeVisible();

    await page.keyboard.press("Escape");
    await page.getByTestId("work-tracker-modal").locator("svg.lucide-x").first().click();
    await openTracker(page);

    await expect(page.getByTestId("work-tracker-locked-banner")).toBeVisible();
    await expect(page.getByTestId("work-tracker-unlocked-banner")).toHaveCount(0);
  });
});
