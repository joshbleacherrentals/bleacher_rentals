import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PartsTable } from "./PartsTable";
import { totalsOf, type PartRow } from "../utils/partRows";

// docs/specs/parts-inventory-page.md §3.2 and §3.4: the table and the row of totals under it,
// drawn from rows that are already filtered and ordered.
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

const sheetRow = part({
  id: "p1",
  driverId: "d1",
  driverName: "Matt Pilcher",
  description: "Amazon Drill Ready Jacks",
  quantity: 2,
  unitCostCents: 13460,
  notes: "Sent x2 amazon jacks to test on unit 27",
});

const noop = () => {};

function render(rows: PartRow[], over: { emptyMessage?: string; withTotals?: boolean } = {}) {
  const totals = over.withTotals === false ? null : totalsOf(rows);
  return renderToStaticMarkup(
    <PartsTable
      rows={rows}
      totals={totals}
      emptyMessage={over.emptyMessage ?? "No parts yet."}
      onOpen={noop}
    />,
  );
}

describe("PartsTable columns", () => {
  it("has the eight headers in the order of the request", () => {
    const html = render([sheetRow]);
    const headers = [...html.matchAll(/<th[^>]*scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]);
    expect(headers).toEqual([
      "Driver",
      "Zone",
      "Category",
      "Description",
      "Quantity",
      "Notes",
      "Unit Cost",
      "Total Cost",
    ]);
  });

  it("draws the example row of the sheet: the names, the quantity, $134.60 and $269.20", () => {
    const html = render([sheetRow]);
    for (const text of [
      "Matt Pilcher",
      "Zone 2",
      "Jacks",
      "Amazon Drill Ready Jacks",
      "Sent x2 amazon jacks to test on unit 27",
      "$134.60",
      "$269.20",
    ]) {
      expect(html, text).toContain(text);
    }
    expect(html).toMatch(/data-col="quantity"[^>]*>2</);
  });

  it("writes a Canadian amount with C$", () => {
    const html = render([part({ id: "p", quantity: 3, unitCostCents: 4000, currency: "CAD" })]);
    expect(html).toContain("C$40.00");
    expect(html).toContain("C$120.00");
  });

  it("draws a dash for every empty cell: driver, description, notes, unit cost and total cost", () => {
    const html = render([part({ id: "p" })], { withTotals: false });
    expect(html.match(/—/g)).toHaveLength(5);
  });

  it("says 'Unnamed driver' for a driver with no linked user", () => {
    const html = render([part({ id: "p", driverId: "d9", driverHasNoUser: true })], {
      withTotals: false,
    });
    expect(html).toContain("Unnamed driver");
  });

  it("keeps the full text of a description and of notes as a tooltip, cut to one line", () => {
    const html = render([sheetRow], { withTotals: false });
    expect(html).toContain('title="Sent x2 amazon jacks to test on unit 27"');
    expect(html).toContain('title="Amazon Drill Ready Jacks"');
    expect(html).toContain("truncate");
  });

  it("makes every row a button for the keyboard, carrying the id of the part", () => {
    const html = render([sheetRow, part({ id: "p2" })]);
    expect(html.match(/data-testid="part-row"/g)).toHaveLength(2);
    expect(html).toContain('data-part-id="p1"');
    expect(html.match(/tabindex="0"/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps the rows in the order given", () => {
    const html = render([
      part({ id: "a", categoryName: "Zeta" }),
      part({ id: "b", categoryName: "Alpha" }),
    ]);
    expect(html.indexOf("Zeta")).toBeLessThan(html.indexOf("Alpha"));
  });
});

describe("PartsTable totals row", () => {
  const rows = [
    part({ id: "a", quantity: 2, unitCostCents: 13460, currency: "USD" }),
    part({ id: "b", quantity: 3, unitCostCents: 4000, currency: "CAD" }),
    part({ id: "c", quantity: 4, unitCostCents: null }),
  ];

  it("shows the label, the quantity of every row and one cost line per currency", () => {
    const html = render(rows);
    expect(html).toContain('data-testid="parts-totals"');
    expect(html).toContain("Total on hand");
    expect(html).toMatch(/data-testid="parts-total-quantity"[^>]*>9</);
    const lines = [...html.matchAll(/data-testid="parts-total-cost"[^>]*>([^<]*)</g)].map(
      (m) => m[1],
    );
    expect(lines).toEqual(["$269.20", "C$120.00"]);
  });

  it("says how many parts have no unit cost and are not in the cost total", () => {
    const html = render(rows);
    expect(html).toContain("1 part has no unit cost and is not in the cost total");
  });

  it("draws no note when every row has a unit cost", () => {
    const html = render([rows[0], rows[1]]);
    expect(html).not.toContain("no unit cost");
    expect(html).not.toContain('data-testid="parts-total-note"');
  });

  it("draws a dash in the cost cell when no row has a unit cost", () => {
    const html = render([part({ id: "x", quantity: 2 })]);
    expect(html).toContain('data-testid="parts-totals"');
    expect(html).not.toContain('data-testid="parts-total-cost"');
    expect(html).toContain('data-testid="parts-total-cost-empty"');
  });

  it("draws no totals row for no rows, or when it is given no totals", () => {
    expect(render([])).not.toContain('data-testid="parts-totals"');
    expect(render([sheetRow], { withTotals: false })).not.toContain('data-testid="parts-totals"');
  });
});

describe("PartsTable with no rows", () => {
  it("shows the message it is given in place of the rows", () => {
    const html = render([], { emptyMessage: "No parts found." });
    expect(html).toContain("No parts found.");
    expect(html).toContain('data-testid="parts-empty"');
    expect(html).not.toContain('data-testid="part-row"');
  });
});
