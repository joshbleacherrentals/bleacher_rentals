import { describe, expect, it } from "vitest";
import {
  QUANTITY_MAX,
  UNIT_COST_MAX_CENTS,
  checkCategoryName,
  emptyPartForm,
  formFromRow,
  formTotalCents,
  formToWrite,
  formatUnitCostInput,
  parseQuantity,
  parseUnitCost,
  partFormErrors,
  type PartFormValues,
} from "./partForm";
import type { CategoryOption, PartRow } from "./partRows";

// docs/specs/parts-inventory-page.md §3.5, §3.6 and §8.
function filled(over: Partial<PartFormValues> = {}): PartFormValues {
  return {
    ...emptyPartForm(),
    zoneId: "z2",
    categoryId: "c1",
    quantity: "2",
    ...over,
  };
}

describe("parseQuantity", () => {
  it("accepts 0, a whole number and the largest value", () => {
    expect(parseQuantity("0")).toEqual({ ok: true, value: 0 });
    expect(parseQuantity("7")).toEqual({ ok: true, value: 7 });
    expect(parseQuantity("2147483647")).toEqual({ ok: true, value: 2147483647 });
    expect(QUANTITY_MAX).toBe(2147483647);
  });

  it("trims spaces at both ends", () => {
    expect(parseQuantity(" 12 ")).toEqual({ ok: true, value: 12 });
  });

  it("refuses an empty text, a sign, a dot, a space inside, letters and a value over the limit", () => {
    for (const text of ["", "   ", "-1", "+1", "1.5", "1 2", "abc", "1e3", "2147483648"]) {
      const result = parseQuantity(text);
      expect(result.ok, text).toBe(false);
      if (!result.ok) expect(result.message).toBe("Quantity: type a whole number, 0 or more");
    }
  });
});

describe("parseUnitCost", () => {
  it("turns dollars and cents into cents from the text, not through floating point", () => {
    expect(parseUnitCost("134.60")).toEqual({ ok: true, value: 13460 });
    expect(parseUnitCost("134.6")).toEqual({ ok: true, value: 13460 });
    expect(parseUnitCost("134")).toEqual({ ok: true, value: 13400 });
    expect(parseUnitCost("19.99")).toEqual({ ok: true, value: 1999 });
    expect(parseUnitCost(" 5 ")).toEqual({ ok: true, value: 500 });
  });

  it("is a value for 0 and 0.00, and null (unknown) for an empty text", () => {
    expect(parseUnitCost("0")).toEqual({ ok: true, value: 0 });
    expect(parseUnitCost("0.00")).toEqual({ ok: true, value: 0 });
    expect(parseUnitCost("")).toEqual({ ok: true, value: null });
    expect(parseUnitCost("   ")).toEqual({ ok: true, value: null });
  });

  it("accepts the largest value and refuses one cent more", () => {
    expect(parseUnitCost("21474836.47")).toEqual({ ok: true, value: 2147483647 });
    expect(UNIT_COST_MAX_CENTS).toBe(2147483647);
    const over = parseUnitCost("21474836.48");
    expect(over).toEqual({ ok: false, message: "Unit Cost: the largest value is 21474836.47" });
  });

  it("refuses a sign, a comma, a dollar sign, letters, a leading dot and a third decimal", () => {
    for (const text of [".5", "134.605", "$5", "1,000", "-1", "+1", "abc", "1e3", "5."]) {
      const result = parseUnitCost(text);
      expect(result.ok, text).toBe(false);
      if (!result.ok) {
        expect(result.message).toBe(
          "Unit Cost: type dollars and cents with a dot, for example 134.60 (no $, commas or minus sign)",
        );
      }
    }
  });
});

describe("formatUnitCostInput", () => {
  it("writes cents back with two decimals, and an empty text for none", () => {
    expect(formatUnitCostInput(13460)).toBe("134.60");
    expect(formatUnitCostInput(13400)).toBe("134.00");
    expect(formatUnitCostInput(5)).toBe("0.05");
    expect(formatUnitCostInput(0)).toBe("0.00");
    expect(formatUnitCostInput(2147483647)).toBe("21474836.47");
    expect(formatUnitCostInput(null)).toBe("");
  });
});

describe("partFormErrors", () => {
  it("lists a missing zone, category and quantity", () => {
    expect(partFormErrors(emptyPartForm())).toEqual([
      "Missing: Zone",
      "Missing: Category",
      "Missing: Quantity",
    ]);
  });

  it("is empty for a part with the three required fields", () => {
    expect(partFormErrors(filled())).toEqual([]);
    expect(partFormErrors(filled({ quantity: "0", unitCost: "", driverId: null }))).toEqual([]);
  });

  it("adds the message of a quantity or an amount that cannot be read", () => {
    expect(partFormErrors(filled({ quantity: "1.5" }))).toEqual([
      "Quantity: type a whole number, 0 or more",
    ]);
    expect(partFormErrors(filled({ unitCost: "$5" }))).toEqual([
      "Unit Cost: type dollars and cents with a dot, for example 134.60 (no $, commas or minus sign)",
    ]);
  });
});

describe("formTotalCents", () => {
  it("is quantity times unit cost as cents", () => {
    expect(formTotalCents(filled({ quantity: "2", unitCost: "134.60" }))).toBe(BigInt(26920));
    expect(formTotalCents(filled({ quantity: "0", unitCost: "9.99" }))).toBe(BigInt(0));
  });

  it("is null while the quantity or the unit cost is empty or cannot be read", () => {
    expect(formTotalCents(filled({ quantity: "", unitCost: "5" }))).toBeNull();
    expect(formTotalCents(filled({ quantity: "2", unitCost: "" }))).toBeNull();
    expect(formTotalCents(filled({ quantity: "2", unitCost: "abc" }))).toBeNull();
    expect(formTotalCents(filled({ quantity: "x", unitCost: "5" }))).toBeNull();
  });

  it("is exact for the largest values", () => {
    expect(formTotalCents(filled({ quantity: "2147483647", unitCost: "21474836.47" }))).toBe(
      BigInt("4611686014132420609"),
    );
  });
});

describe("emptyPartForm, formFromRow and formToWrite", () => {
  it("starts a new part empty, in USD", () => {
    expect(emptyPartForm()).toEqual({
      zoneId: null,
      driverId: null,
      categoryId: null,
      description: "",
      quantity: "",
      currency: "USD",
      unitCost: "",
      notes: "",
    });
  });

  const row: PartRow = {
    id: "p1",
    zoneId: "z2",
    zoneName: "Zone 2",
    driverId: "d1",
    driverName: "Matt Pilcher",
    driverHasNoUser: false,
    categoryId: "c1",
    categoryName: "Jacks",
    description: "Amazon Drill Ready Jacks",
    quantity: 2,
    unitCostCents: 13460,
    currency: "CAD",
    notes: "Sent x2",
    createdAt: null,
  };

  it("fills the form from a row: the quantity as text and the cost with two decimals", () => {
    expect(formFromRow(row)).toEqual({
      zoneId: "z2",
      driverId: "d1",
      categoryId: "c1",
      description: "Amazon Drill Ready Jacks",
      quantity: "2",
      currency: "CAD",
      unitCost: "134.60",
      notes: "Sent x2",
    });
  });

  it("turns empty fields of a row into empty texts", () => {
    const form = formFromRow({ ...row, description: null, notes: null, unitCostCents: null });
    expect(form.description).toBe("");
    expect(form.notes).toBe("");
    expect(form.unitCost).toBe("");
  });

  it("makes what is written: trimmed texts, empty ones as null, cents and a whole quantity", () => {
    expect(
      formToWrite({
        zoneId: "z2",
        driverId: null,
        categoryId: "c1",
        description: "  Amazon Jacks  ",
        quantity: " 2 ",
        currency: "USD",
        unitCost: "134.60",
        notes: "   ",
      }),
    ).toEqual({
      zoneId: "z2",
      driverId: null,
      categoryId: "c1",
      description: "Amazon Jacks",
      quantity: 2,
      unitCostCents: 13460,
      currency: "USD",
      notes: null,
    });
  });

  it("writes an empty unit cost as null, not zero", () => {
    expect(formToWrite(filled({ unitCost: "" }))?.unitCostCents).toBeNull();
    expect(formToWrite(filled({ unitCost: "0" }))?.unitCostCents).toBe(0);
  });

  it("writes nothing while a required field is missing or a text cannot be read", () => {
    expect(formToWrite(emptyPartForm())).toBeNull();
    expect(formToWrite(filled({ unitCost: "$5" }))).toBeNull();
    expect(formToWrite(filled({ quantity: "-3" }))).toBeNull();
  });
});

describe("checkCategoryName", () => {
  const categories: CategoryOption[] = [
    { id: "c1", name: "Jacks", isActive: true },
    { id: "c2", name: "Tires", isActive: true },
    { id: "c3", name: "Springs", isActive: false },
  ];

  it("trims the name", () => {
    expect(checkCategoryName("  Wiring  ", categories, null)).toEqual({
      ok: true,
      value: "Wiring",
    });
  });

  it("refuses an empty name", () => {
    for (const text of ["", "   "]) {
      expect(checkCategoryName(text, categories, null)).toEqual({
        ok: false,
        message: "Enter a category name",
      });
    }
  });

  it("refuses a name that exists in another case, with the stored name", () => {
    expect(checkCategoryName("jacks", categories, null)).toEqual({
      ok: false,
      message: 'Already in the list as "Jacks"',
    });
    expect(checkCategoryName(" TIRES ", categories, null)).toEqual({
      ok: false,
      message: 'Already in the list as "Tires"',
    });
  });

  it("counts a category that is switched off too", () => {
    expect(checkCategoryName("springs", categories, null)).toEqual({
      ok: false,
      message: 'Already in the list as "Springs"',
    });
  });

  it("lets the category being edited keep its name, or change its case", () => {
    expect(checkCategoryName("JACKS", categories, "c1")).toEqual({ ok: true, value: "JACKS" });
    expect(checkCategoryName("Jacks", categories, "c1")).toEqual({ ok: true, value: "Jacks" });
  });

  it("still refuses the name of another category while editing", () => {
    expect(checkCategoryName("tires", categories, "c1")).toEqual({
      ok: false,
      message: 'Already in the list as "Tires"',
    });
  });
});
