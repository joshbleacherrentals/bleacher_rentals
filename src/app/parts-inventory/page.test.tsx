import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The page reads the local database and writes through it, and has its own tests; here it is a
// marker. What is under test is that the route renders it and keeps its layout.
vi.mock("@/features/partsInventory/components/PartsInventoryPage", () => ({
  default: () => <div data-testid="parts-inventory-page">parts inventory page</div>,
}));

import PartsInventoryPage from "./page";
import PartsInventoryLayout from "./layout";

describe("the /parts-inventory route", () => {
  it("renders the Parts Inventory page", () => {
    const html = renderToStaticMarkup(<PartsInventoryPage />);
    expect(html).toContain('data-testid="parts-inventory-page"');
  });

  it("no longer says the page is empty", () => {
    const html = renderToStaticMarkup(<PartsInventoryPage />);
    expect(html).not.toContain("This page is empty for now.");
  });

  it("is wrapped in the same padded layout as the other pages of the sidebar", () => {
    const html = renderToStaticMarkup(
      <PartsInventoryLayout>
        <span>child</span>
      </PartsInventoryLayout>,
    );
    expect(html).toContain('class="p-4"');
    expect(html).toContain("child");
  });
});
