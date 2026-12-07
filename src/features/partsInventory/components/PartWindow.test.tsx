import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The window writes through the local database; the writes are stubbed. What is under test is what
// the body of the window draws for the values it is given (the Dialog around it needs a browser).
vi.mock("../db/partsDb", () => ({ createPart: vi.fn(), updatePart: vi.fn(), deletePart: vi.fn() }));
vi.mock("../db/categoriesDb", () => ({ createCategory: vi.fn(), renameCategory: vi.fn() }));

import { PartWindowBody, partWindowTitle } from "./PartWindow";
import { emptyPartForm, type PartFormValues } from "../utils/partForm";

// docs/specs/parts-inventory-page.md §3.5.
const zoneOptions = [{ value: "z2", label: "Zone 2" }];
const driverOptions = [{ value: "d1", label: "Matt Pilcher" }];
const categories = [{ id: "c1", name: "Jacks", isActive: true }];
const noop = () => {};

function body(over: Partial<React.ComponentProps<typeof PartWindowBody>> = {}) {
  return renderToStaticMarkup(
    <PartWindowBody
      editing={false}
      step="form"
      values={emptyPartForm()}
      onChange={noop}
      zoneOptions={zoneOptions}
      driverOptions={driverOptions}
      categories={categories}
      saving={false}
      onCancel={noop}
      onSave={noop}
      onAskDelete={noop}
      onBackToForm={noop}
      onConfirmDelete={noop}
      {...over}
    />,
  );
}

const valid: PartFormValues = {
  zoneId: "z2",
  driverId: "d1",
  categoryId: "c1",
  description: "Amazon Drill Ready Jacks",
  quantity: "2",
  currency: "USD",
  unitCost: "134.60",
  notes: "Sent x2",
};

function saveButton(html: string): string {
  const tag = html.match(/<button[^>]*data-testid="part-save"[^>]*>/)?.[0];
  expect(tag, "the Save button").toBeDefined();
  return tag as string;
}

describe("partWindowTitle", () => {
  it("is Add Part, Edit Part, or the question while deleting", () => {
    expect(partWindowTitle(false, "form")).toBe("Add Part");
    expect(partWindowTitle(true, "form")).toBe("Edit Part");
    expect(partWindowTitle(true, "confirmDelete")).toBe("Delete this part?");
  });
});

describe("PartWindowBody, the form", () => {
  it("has the nine fields, the required ones marked", () => {
    const html = body();
    for (const label of [
      "Zone *",
      "Driver",
      "Category *",
      "Description",
      "Quantity *",
      "Currency",
      "Unit Cost",
      "Total Cost",
      "Notes",
    ]) {
      expect(html, label).toContain(label);
    }
  });

  it("has Cancel and Save, and no Delete Part on a new part", () => {
    const html = body();
    expect(html).toContain("Cancel");
    expect(html).toContain("Add Part");
    expect(html).not.toContain("Delete Part");
  });

  it("has Save Changes and a Delete Part button on an existing part", () => {
    const html = body({ editing: true, values: valid });
    expect(html).toContain("Save Changes");
    expect(html).toContain("Delete Part");
    expect(html).toContain("text-red-600");
  });

  it("keeps Save disabled until Zone, Category and Quantity are filled", () => {
    expect(saveButton(body())).toContain('disabled=""');
    expect(saveButton(body({ values: { ...valid, zoneId: null } }))).toContain('disabled=""');
    expect(saveButton(body({ values: { ...valid, categoryId: null } }))).toContain('disabled=""');
    expect(saveButton(body({ values: { ...valid, quantity: "" } }))).toContain('disabled=""');
    expect(saveButton(body({ values: valid }))).not.toContain('disabled=""');
  });

  it("keeps Save disabled while a field shows a refusal, and disabled while saving", () => {
    expect(saveButton(body({ values: { ...valid, quantity: "1.5" } }))).toContain('disabled=""');
    expect(saveButton(body({ values: { ...valid, unitCost: "$5" } }))).toContain('disabled=""');
    expect(saveButton(body({ values: valid, saving: true }))).toContain('disabled=""');
    expect(body({ values: valid, saving: true })).toContain("Saving...");
  });

  it("shows what is typed", () => {
    const html = body({ editing: true, values: valid });
    expect(html).toContain('value="Amazon Drill Ready Jacks"');
    expect(html).toContain('value="2"');
    expect(html).toContain('value="134.60"');
    expect(html).toContain("Sent x2");
    expect(html).toContain("Zone 2");
    expect(html).toContain("Matt Pilcher");
  });

  it("starts a new part in USD with the $ in front of the unit cost", () => {
    const html = body();
    expect(html).toMatch(/<option value="USD" selected="">USD<\/option>/);
    expect(html).toMatch(/data-testid="unit-cost-symbol"[^>]*>\$</);
  });

  it("puts C$ in front of the unit cost for a Canadian part", () => {
    const html = body({ values: { ...valid, currency: "CAD" } });
    expect(html).toMatch(/data-testid="unit-cost-symbol"[^>]*>C\$</);
    expect(html).toContain("C$269.20");
  });

  it("shows the total as typed: 2 times 134.60 is $269.20", () => {
    expect(body({ values: valid })).toMatch(/data-testid="part-total"[^>]*>\$269\.20</);
  });

  it("shows a dash for the total while the unit cost or the quantity is empty or cannot be read", () => {
    expect(body({ values: { ...valid, unitCost: "" } })).toMatch(
      /data-testid="part-total"[^>]*>—</,
    );
    expect(body({ values: { ...valid, quantity: "" } })).toMatch(
      /data-testid="part-total"[^>]*>—</,
    );
    expect(body({ values: { ...valid, unitCost: "abc" } })).toMatch(
      /data-testid="part-total"[^>]*>—</,
    );
  });

  it("shows the message under a quantity that cannot be read, and none for an empty one", () => {
    expect(body({ values: { ...valid, quantity: "1.5" } })).toContain(
      "Quantity: type a whole number, 0 or more",
    );
    expect(body({ values: { ...valid, quantity: "" } })).not.toContain("Quantity: type a whole");
  });

  it("shows the message under a unit cost that cannot be read", () => {
    const html = body({ values: { ...valid, unitCost: "21474836.48" } });
    expect(html).toContain("Unit Cost: the largest value is 21474836.47");
    expect(body({ values: { ...valid, unitCost: ".5" } })).toContain(
      "Unit Cost: type dollars and cents with a dot, for example 134.60 (no $, commas or minus sign)",
    );
  });
});

describe("PartWindowBody, the question before a delete", () => {
  it("asks about the deletion and offers Cancel and Delete, with no field", () => {
    const html = body({ editing: true, step: "confirmDelete", values: valid });
    expect(html).toContain(
      "It is hidden from the list and from the totals. Only a developer can bring it back.",
    );
    expect(html).toContain("Cancel");
    expect(html).toContain(">Delete<");
    expect(html).not.toContain("Quantity *");
    expect(html).not.toContain("Save Changes");
  });
});
