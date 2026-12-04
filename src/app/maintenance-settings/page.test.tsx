import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The tab reads the local database; it has its own tests, so here it is a marker.
vi.mock("@/features/maintenanceSettings/components/DamageCategoriesTab", () => ({
  DamageCategoriesTab: () => <div data-testid="damage-categories-tab">damage categories</div>,
}));

vi.mock("@/features/maintenanceSettings/components/BudgetsTab", () => ({
  BudgetsTab: () => <div data-testid="budgets-tab">budgets</div>,
}));

import MaintenanceSettingsPage from "./page";
import MaintenanceSettingsLayout from "./layout";

describe("the Maintenance Settings page", () => {
  it("shows its title", () => {
    const html = renderToStaticMarkup(<MaintenanceSettingsPage />);
    expect(html).toContain("Maintenance Settings");
    expect(html).toContain("<h1");
  });

  it("has Damage Categories as its first tab, open, with that tab's content", () => {
    const html = renderToStaticMarkup(<MaintenanceSettingsPage />);
    expect(html).toContain('role="tab"');
    expect(html).toContain("Damage Categories");
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("damage categories</div>");
  });

  it("has Budget as its second tab, closed", () => {
    const html = renderToStaticMarkup(<MaintenanceSettingsPage />);
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html.indexOf("Damage Categories")).toBeLessThan(html.indexOf(">Budget<"));
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    // Only the open tab draws its content.
    expect(html).not.toContain("budgets</div>");
  });

  it("is wrapped in the same padded layout as the other Configuration pages", () => {
    const html = renderToStaticMarkup(
      <MaintenanceSettingsLayout>
        <span>child</span>
      </MaintenanceSettingsLayout>,
    );
    expect(html).toContain('class="p-4"');
    expect(html).toContain("child");
  });
});
