import { describe, expect, it } from "vitest";
import {
  canRenameDamageCategory,
  checkCategoryName,
  isDamageCategoryActive,
  isDamageCategoryInUse,
  renameBlockedMessage,
  RENAME_BLOCKED_HINT,
  sortDamageCategories,
  type DamageCategoryRow,
} from "./damageCategories";

const row = (id: string, name: string | null, is_active: number | null = 1): DamageCategoryRow => ({
  id,
  name,
  is_active,
});

describe("isDamageCategoryActive", () => {
  it("is active for 1 and for an empty flag, inactive only for 0", () => {
    expect(isDamageCategoryActive(row("a", "Tires", 1))).toBe(true);
    expect(isDamageCategoryActive(row("a", "Tires", null))).toBe(true);
    expect(isDamageCategoryActive(row("a", "Tires", 0))).toBe(false);
  });
});

describe("sortDamageCategories", () => {
  it("lists the active ones first, then the inactive, each group A to Z", () => {
    const sorted = sortDamageCategories([
      row("1", "Wiring", 0),
      row("2", "Tires"),
      row("3", "Batteries", 0),
      row("4", "Jacks"),
    ]);
    expect(sorted.map((c) => c.name)).toEqual(["Jacks", "Tires", "Batteries", "Wiring"]);
  });

  it("ignores the case when it sorts, and treats an empty flag as active", () => {
    const sorted = sortDamageCategories([
      row("1", "welding"),
      row("2", "Hydraulics", null),
      row("3", "Hauling"),
    ]);
    expect(sorted.map((c) => c.name)).toEqual(["Hauling", "Hydraulics", "welding"]);
  });

  it("puts a category with no name last in its group, and breaks a tie by id", () => {
    const sorted = sortDamageCategories([
      row("z", null),
      row("b", "Tires"),
      row("a", "Tires"),
      row("y", "   "),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["a", "b", "y", "z"]);
  });

  it("does not change the list it was given", () => {
    const input = [row("1", "B"), row("2", "A")];
    sortDamageCategories(input);
    expect(input.map((c) => c.name)).toEqual(["B", "A"]);
  });
});

describe("checkCategoryName", () => {
  const categories = [row("1", "Tires"), row("2", "Wiring", 0), row("3", "Jacks")];

  it("trims the name it accepts", () => {
    expect(checkCategoryName("  Springs  ", categories, null)).toEqual({
      ok: true,
      name: "Springs",
    });
  });

  it("refuses an empty name, or one of only spaces", () => {
    for (const raw of ["", "   "]) {
      const check = checkCategoryName(raw, categories, null);
      expect(check.ok).toBe(false);
      if (!check.ok) expect(check.message).toBe("Enter a name.");
    }
  });

  it("refuses a name that exists, whatever the case and the spaces around it", () => {
    for (const raw of ["Tires", "tires", "TIRES", "  tires "]) {
      const check = checkCategoryName(raw, categories, null);
      expect(check.ok, raw).toBe(false);
      if (!check.ok) expect(check.message).toBe('"Tires" already exists.');
    }
  });

  it("says so, and points to Reactivate, when the same name is an inactive category", () => {
    const check = checkCategoryName("wiring", categories, null);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.message).toBe('"Wiring" already exists but is inactive. Reactivate it instead.');
    }
  });

  it("lets a category keep its own name, or change only its case", () => {
    expect(checkCategoryName("Tires", categories, "1")).toEqual({ ok: true, name: "Tires" });
    expect(checkCategoryName("TIRES", categories, "1")).toEqual({ ok: true, name: "TIRES" });
  });

  it("still refuses the name of another category when editing", () => {
    const check = checkCategoryName("jacks", categories, "1");
    expect(check.ok).toBe(false);
  });

  it("ignores a stored category that has no name", () => {
    expect(checkCategoryName("Springs", [row("9", null)], null)).toEqual({
      ok: true,
      name: "Springs",
    });
  });
});

describe("isDamageCategoryInUse / canRenameDamageCategory", () => {
  it("is in use when a damage report or a repair line refers to it (is_used 1)", () => {
    expect(isDamageCategoryInUse({ is_used: 1 })).toBe(true);
    expect(canRenameDamageCategory({ is_used: 1 })).toBe(false);
  });

  it("is not in use for 0, an empty value or a missing one, and then it can be renamed", () => {
    for (const is_used of [0, null, undefined]) {
      expect(isDamageCategoryInUse({ is_used }), String(is_used)).toBe(false);
      expect(canRenameDamageCategory({ is_used }), String(is_used)).toBe(true);
    }
  });

  it("explains the block in the tooltip and in the message, and points to a new category", () => {
    expect(RENAME_BLOCKED_HINT).toBe(
      "Used by damage reports or repairs, so its name can't be changed. Deactivate it and add a new category instead.",
    );
    expect(renameBlockedMessage("Tires")).toBe(
      '"Tires" is used by damage reports or repairs, so its name can\'t be changed. Deactivate it and add a new category instead.',
    );
  });
});
