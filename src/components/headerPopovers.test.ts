import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * On festive days the header is its own layer (`relative z-10`), so a panel rendered inside it goes
 * under the sticky parts of a page. Every panel opened from the header must be portaled out of it.
 */
const HEADER_POPOVERS = [
  "features/conversations/components/ChatNotificationsDropDown.tsx",
  "features/alerts/components/AlertsDropDown.tsx",
  "features/changelog/components/ProductDropDown.tsx",
];

describe("header popovers", () => {
  it.each(HEADER_POPOVERS)("%s renders its panel in a portal", (file) => {
    const source = readFileSync(path.resolve(__dirname, "..", file), "utf8");
    expect(source).toMatch(/<PopoverPortal>\s*<PopoverContent\b/);
  });
});
