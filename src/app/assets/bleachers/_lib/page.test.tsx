import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The body of the table and the edit sheet need PowerSync and Clerk: not under test here.
vi.mock("./components/BleacherList", () => ({ BleacherList: () => null }));
vi.mock("./components/sheets/SheetEditBleacher", () => ({ SheetEditBleacher: () => null }));

import BleachersPage from "../page";

// docs/specs/bleacher-models-and-asset-value.md §3.3: the header of the table has the two new
// columns, Model after Manufacturer and Asset Value after GVWR, in the order of the row's cells.

function headers(): string[] {
  const markup = renderToStaticMarkup(<BleachersPage />);
  // `<th ` with a space: a bare `<th` would also match `<thead`.
  return [...markup.matchAll(/<th\s[^>]*>(.*?)<\/th>/g)].map((m) => m[1]);
}

describe("Assets > Bleachers table header", () => {
  it("has Model right after Manufacturer", () => {
    const cols = headers();
    expect(cols[cols.indexOf("Manufacturer") + 1]).toBe("Model");
  });

  it("has Asset Value right after GVWR, then Zone", () => {
    const cols = headers();
    const gvwr = cols.indexOf("GVWR");
    expect(cols[gvwr + 1]).toBe("Asset Value");
    expect(cols[gvwr + 2]).toBe("Zone");
  });

  it("keeps the other columns in their order", () => {
    expect(headers()).toEqual([
      "#",
      "Rows",
      "Seats",
      "Manufacturer",
      "Model",
      "VIN",
      "Tag #",
      "Hitch Type",
      "Trailer Height",
      "Trailer Length",
      "Opening Direction",
      "GVWR",
      "Asset Value",
      "Zone",
      "NVIS",
    ]);
  });
});
