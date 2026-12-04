import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import PartsInventoryPage from "./page";
import PartsInventoryLayout from "./layout";

describe("the Parts Inventory page", () => {
  it("shows its title as the page heading", () => {
    const html = renderToStaticMarkup(<PartsInventoryPage />);
    expect(html).toContain("<h1");
    expect(html).toContain("Parts Inventory");
  });

  it("says who can see it", () => {
    const html = renderToStaticMarkup(<PartsInventoryPage />);
    expect(html).toContain("Only administrators and maintainers can see this page.");
  });

  it("is empty for now, and says so", () => {
    const html = renderToStaticMarkup(<PartsInventoryPage />);
    expect(html).toContain("This page is empty for now.");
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
