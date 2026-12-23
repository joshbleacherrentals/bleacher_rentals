import { test, expect } from "@playwright/test";

// The releases come with the app (src/features/changelog/releases). 1.51.0 is the last one whose day is
// written in its own file, so it looks the same on every database.
const RELEASE = "1.51.0";
const TITLE = "One chat everywhere, and Dash";

test.describe("Changelog (admin)", () => {
  test("lists the releases and opens one", async ({ page }) => {
    await page.goto("/changelog");
    const feed = page.getByTestId("release-feed");
    await feed.getByRole("link", { name: TITLE }).click();

    await expect(page).toHaveURL(new RegExp(`/changelog/${RELEASE}$`));
    await expect(page.getByTestId("release-page")).toBeVisible();
    await expect(page.getByText(`Version ${RELEASE} · Dec 18, 2026`)).toBeVisible();
  });

  test("search finds a change in a folded month and links to it", async ({ page }) => {
    await page.goto("/changelog");
    await page.getByRole("searchbox").fill("mark paid unpaid");
    await page.getByRole("link", { name: /Mark a driver's week as paid/ }).click();
    await expect(page).toHaveURL(/\/changelog\/1\.16\.0#mark-paid$/);
  });

  test("a release stays unread until it is opened", async ({ page }) => {
    await page.goto("/changelog");
    // Someone who never looked gets only the newest one marked.
    const unread = page.getByTestId("release-unread");
    await expect(unread).toHaveCount(1);
    await page.reload();
    await expect(unread).toHaveCount(1);

    await page.getByTestId("release-feed").getByRole("link").filter({ has: unread }).click();
    await expect(page.getByTestId("release-page")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("release-feed")).toBeVisible();
    await expect(unread).toHaveCount(0);
  });

  test("unread indicator clears after visiting and stays cleared", async ({ page }) => {
    // Land somewhere else first so the sidebar renders without marking as read.
    await page.goto("/dashboard");

    const indicator = page.getByTestId("sidebar-unread-indicator");
    const changelogLink = page.getByRole("link", { name: /What's New/ });

    // The seeded user has never opened the page, and releases exist.
    await expect(indicator).toBeVisible();

    await changelogLink.click();
    await expect(page).toHaveURL(/\/changelog/);
    await expect(page.getByTestId("release-feed")).toBeVisible();

    // Marking as read is a local write; the dot should go away without a reload.
    await expect(indicator).toHaveCount(0);

    // And it must stay gone once the write has synced.
    await page.goto("/dashboard");
    await expect(page.getByTestId("sidebar")).toBeVisible();
    await expect(indicator).toHaveCount(0);
  });
});
