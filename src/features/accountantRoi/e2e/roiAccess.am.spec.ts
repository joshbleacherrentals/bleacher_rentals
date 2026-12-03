import { test, expect } from "@playwright/test";

/**
 * The ROI tab is for administrators and accountants (docs/specs/accountant-roi-05-tab.md §4, S14).
 * The path gate comes first: whatever `?tab` says, an account manager never reaches /accountant.
 * Written, not run locally (project rule).
 */
test.describe("ROI access (account manager)", () => {
  test("S14: /accountant?tab=roi is not reachable", async ({ page }) => {
    // A client-side redirect aborts the navigation. That is a refusal, not an error.
    await page.goto("/accountant?tab=roi").catch(() => {});

    await expect(page, "reached /accountant?tab=roi").not.toHaveURL(/\/accountant/, {
      timeout: 30_000,
    });
    await expect(page.getByTestId("roi-tab")).toHaveCount(0);
  });
});
