import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/utils/supabase/useClerkSupabaseClient", () => ({
  useClerkSupabaseClient: () => ({
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  }),
}));

import { BleacherItemRow } from "./BleacherItemRow";
import type { FormattedBleacher } from "../types";

// docs/specs/bleacher-models-and-asset-value.md §3.3: two new columns, Model after Manufacturer
// and Asset Value after GVWR. The row is rendered on the server (the repo has no jsdom); clicks
// are covered by Playwright.

const bleacher: FormattedBleacher = {
  bleacherNumber: 26,
  bleacherRows: 15,
  bleacherSeats: 450,
  deleted: false,
  hitchType: "Gooseneck",
  vinNumber: "VIN123",
  tagNumber: "TAG9",
  manufacturer: "Century Industries",
  heightFoldedFt: null,
  gvwr: 14000,
  trailerLength: null,
  trailerLengthIn: 288,
  trailerHeightIn: 96,
  openingDirection: "driver",
  nvisPdfPath: null,
  zone: { zoneUuid: "z1", zoneName: "Zone 2" },
  modelName: "TSP15-450",
  assetValueCents: 6400050,
};

function cellTexts(row: FormattedBleacher): string[] {
  const markup = renderToStaticMarkup(
    <table>
      <tbody>
        <BleacherItemRow {...row} />
      </tbody>
    </table>,
  );
  return [...markup.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) =>
    m[1].replace(/<[^>]*>/g, "").trim(),
  );
}

function cell(row: FormattedBleacher, field: "model" | "asset-value"): string {
  const markup = renderToStaticMarkup(
    <table>
      <tbody>
        <BleacherItemRow {...row} />
      </tbody>
    </table>,
  );
  const found = markup.match(new RegExp(`<td[^>]*data-field="${field}"[^>]*>(.*?)</td>`));
  if (!found) throw new Error(`no ${field} cell in the row`);
  return found[1].replace(/<[^>]*>/g, "").trim();
}

describe("BleacherItemRow: Model and Asset Value", () => {
  it("shows the model's name and the value with dollars and cents", () => {
    expect(cell(bleacher, "model")).toBe("TSP15-450");
    expect(cell(bleacher, "asset-value")).toBe("$64,000.50");
  });

  it("shows a value of whole dollars with two decimals", () => {
    expect(cell({ ...bleacher, assetValueCents: 6400000 }, "asset-value")).toBe("$64,000.00");
  });

  it("shows a dash for a bleacher with no model and no value", () => {
    const empty = { ...bleacher, modelName: null, assetValueCents: null };
    expect(cell(empty, "model")).toBe("—");
    expect(cell(empty, "asset-value")).toBe("—");
  });

  it("shows $0.00 for a value of zero: it is set, not empty", () => {
    expect(cell({ ...bleacher, assetValueCents: 0 }, "asset-value")).toBe("$0.00");
  });

  it("puts Model right after Manufacturer and Asset Value right after GVWR", () => {
    const cells = cellTexts(bleacher);
    const manufacturer = cells.indexOf("Century Industries");
    const gvwr = cells.indexOf(`${(14000).toLocaleString()} lbs`);
    expect(manufacturer).toBeGreaterThanOrEqual(0);
    expect(gvwr).toBeGreaterThanOrEqual(0);
    expect(cells[manufacturer + 1]).toBe("TSP15-450");
    expect(cells[gvwr + 1]).toBe("$64,000.50");
    // The Zone cell follows the value.
    expect(cells[gvwr + 2]).toBe("Zone 2");
  });
});
