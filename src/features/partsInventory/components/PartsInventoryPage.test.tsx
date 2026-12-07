import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const hooks = vi.hoisted(() => ({
  usePartRows: vi.fn(),
  usePartCategories: vi.fn(),
  usePartZones: vi.fn(),
  usePartDrivers: vi.fn(),
}));

// The page reads the local database and writes through it; both are stubbed. What is under test is
// what the page draws for the rows it is given.
vi.mock("../hooks/usePartsInventory", () => hooks);
vi.mock("../db/partsDb", () => ({ createPart: vi.fn(), updatePart: vi.fn(), deletePart: vi.fn() }));
vi.mock("../db/categoriesDb", () => ({ createCategory: vi.fn(), renameCategory: vi.fn() }));

import PartsInventoryPage, { PartsInventoryPageView } from "./PartsInventoryPage";
import type { PartRow } from "../utils/partRows";

// docs/specs/parts-inventory-page.md §3.1 to §3.4.
function part(over: Partial<PartRow> & { id: string }): PartRow {
  return {
    zoneId: "z2",
    zoneName: "Zone 2",
    driverId: null,
    driverName: null,
    driverHasNoUser: false,
    categoryId: "c1",
    categoryName: "Jacks",
    description: null,
    quantity: 1,
    unitCostCents: null,
    currency: "USD",
    notes: null,
    createdAt: null,
    ...over,
  };
}

const rows: PartRow[] = [
  part({
    id: "tires",
    zoneName: "Zone 5",
    categoryName: "Tires",
    description: "Spare tire",
    quantity: 4,
    unitCostCents: 5000,
  }),
  part({
    id: "jacks",
    driverId: "d1",
    driverName: "Matt Pilcher",
    description: "Amazon Drill Ready Jacks",
    quantity: 2,
    unitCostCents: 13460,
    notes: "test on unit 27",
  }),
];

const noop = () => {};

function view(over: Partial<React.ComponentProps<typeof PartsInventoryPageView>> = {}) {
  return renderToStaticMarkup(
    <PartsInventoryPageView
      rows={rows}
      isLoading={false}
      search=""
      onSearchChange={noop}
      onAdd={noop}
      onOpen={noop}
      {...over}
    />,
  );
}

describe("PartsInventoryPageView", () => {
  it("has the title, the subtitle, a green Add part button and a search box", () => {
    const html = view();
    expect(html).toContain("<h1");
    expect(html).toContain("Parts Inventory");
    expect(html).toContain("Only administrators and maintainers can see this page.");
    expect(html).toContain("Add part");
    expect(html).toContain("bg-greenAccent");
    expect(html).toContain('aria-label="Search parts"');
    expect(html).toContain('placeholder="Search parts..."');
  });

  it("shows the text of the search in its box", () => {
    expect(view({ search: "matt" })).toContain('value="matt"');
  });

  it("draws the rows in the fixed order: zone, then driver, then category", () => {
    const html = view();
    expect(html.indexOf("Matt Pilcher")).toBeLessThan(html.indexOf("Spare tire"));
  });

  it("totals only the rows the search leaves", () => {
    const all = view();
    expect(all).toMatch(/data-testid="parts-total-quantity"[^>]*>6</);
    const tiresOnly = view({ search: "tire" });
    expect(tiresOnly).toMatch(/data-testid="parts-total-quantity"[^>]*>4</);
    expect(tiresOnly).toContain("$200.00");
    expect(tiresOnly).not.toContain("Matt Pilcher");
  });

  it("says 'No parts yet.' for no part at all, with no totals row", () => {
    const html = view({ rows: [] });
    expect(html).toContain("No parts yet.");
    expect(html).not.toContain('data-testid="parts-totals"');
  });

  it("says 'No parts found.' when the search matches nothing, with no totals row", () => {
    const html = view({ search: "nobody has this" });
    expect(html).toContain("No parts found.");
    expect(html).not.toContain('data-testid="parts-totals"');
  });

  it("says 'Loading parts...' while the first read runs and there is nothing to show yet", () => {
    const html = view({ rows: [], isLoading: true });
    expect(html).toContain("Loading parts...");
    expect(html).not.toContain("No parts yet.");
  });

  it("keeps showing the rows it has while a later read runs", () => {
    const html = view({ isLoading: true });
    expect(html).not.toContain("Loading parts...");
    expect(html).toContain("Spare tire");
  });
});

describe("PartsInventoryPage", () => {
  beforeEach(() => {
    hooks.usePartRows.mockReturnValue({ rows, isLoading: false });
    hooks.usePartCategories.mockReturnValue({ categories: [] });
    hooks.usePartZones.mockReturnValue([]);
    hooks.usePartDrivers.mockReturnValue([]);
  });

  it("draws the view from the rows the hook gives, with the window closed", () => {
    const html = renderToStaticMarkup(<PartsInventoryPage />);
    expect(html).toContain("Parts Inventory");
    expect(html).toContain("Amazon Drill Ready Jacks");
    expect(html).toContain("Total on hand");
    expect(html).not.toContain("Add Part");
    expect(html).not.toContain("Edit Part");
  });
});
