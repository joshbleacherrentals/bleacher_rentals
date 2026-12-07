import { beforeEach, describe, expect, it, vi } from "vitest";

const toastCustom = vi.fn();
vi.mock("sonner", () => ({ toast: { custom: (...args: unknown[]) => toastCustom(...args) } }));

import {
  ASSET_VALUE_MAX_CENTS,
  checkInsertBleacherFormRules,
  formatAssetValueInput,
  parseAssetValue,
} from "./functions";

// docs/specs/bleacher-models-and-asset-value.md §3.4 and §10: the Asset Value text is dollars and
// cents, turned into cents from the text (never with floating point).

describe("parseAssetValue accepts", () => {
  it.each([
    ["64000.50", 6400050],
    ["64000", 6400000],
    ["0", 0],
    ["0.00", 0],
    ["19.99", 1999],
    ["0.1", 10],
    ["64000.5", 6400050],
    ["  64000 ", 6400000],
    ["21474836.47", 2147483647],
  ])("%j as %d cents", (text, cents) => {
    expect(parseAssetValue(text)).toEqual({ ok: true, cents });
  });

  it("an empty text as no value (null, not zero)", () => {
    expect(parseAssetValue("")).toEqual({ ok: true, cents: null });
    expect(parseAssetValue("   ")).toEqual({ ok: true, cents: null });
  });

  it("19.99 is 1999 cents: floating point would give 1998.9999999999998", () => {
    expect(19.99 * 100).not.toBe(1999);
    expect(parseAssetValue("19.99")).toEqual({ ok: true, cents: 1999 });
  });
});

describe("parseAssetValue refuses", () => {
  it.each([
    ["21474836.48", "more than the column holds"],
    ["99999999999", "far more than the column holds"],
    [".5", "no digit before the dot"],
    ["5.", "a dot with no decimals"],
    ["64000.505", "three decimals"],
    ["-1", "a minus sign"],
    ["+1", "a plus sign"],
    ["64,000", "a comma"],
    ["$64000", "a dollar sign"],
    ["1e3", "an exponent"],
    ["abc", "letters"],
    ["64 000", "an inner space"],
  ])("%j (%s)", (text) => {
    const parsed = parseAssetValue(text);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message.length).toBeGreaterThan(0);
  });

  it("a value above the column's largest with a message that names the largest", () => {
    const parsed = parseAssetValue("21474836.48");
    expect(parsed).toEqual({ ok: false, message: expect.stringContaining("21474836.47") });
  });

  it("the largest value is the 32-bit integer maximum", () => {
    expect(ASSET_VALUE_MAX_CENTS).toBe(2147483647);
  });

  it("a text with a dollar sign tells the person to type 64000.00", () => {
    const parsed = parseAssetValue("$64,000.00");
    expect(parsed).toEqual({ ok: false, message: expect.stringContaining("64000.00") });
  });
});

describe("formatAssetValueInput", () => {
  it.each([
    [6400050, "64000.50"],
    [6400000, "64000.00"],
    [1999, "19.99"],
    [5, "0.05"],
    [0, "0.00"],
    [2147483647, "21474836.47"],
  ])("%d cents is %j", (cents, text) => {
    expect(formatAssetValueInput(cents)).toBe(text);
  });

  it("null is an empty text", () => {
    expect(formatAssetValueInput(null)).toBe("");
  });

  it("shows back what parseAssetValue stored", () => {
    for (const text of ["64000.50", "64000.00", "0.00", "19.99"]) {
      const parsed = parseAssetValue(text);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) expect(formatAssetValueInput(parsed.cents)).toBe(text);
    }
  });
});

describe("checkInsertBleacherFormRules with an Asset Value error", () => {
  beforeEach(() => toastCustom.mockClear());

  const complete = { bleacher_number: 7, bleacher_rows: 10, bleacher_seats: 300 };

  it("passes when the form is complete and the value is fine", () => {
    expect(checkInsertBleacherFormRules(complete, [], null)).toBe(true);
    expect(checkInsertBleacherFormRules(complete, [])).toBe(true);
    expect(toastCustom).not.toHaveBeenCalled();
  });

  it("stops the Save with one toast that carries the Asset Value message", () => {
    const ok = checkInsertBleacherFormRules(complete, [], "Asset Value: use dollars and cents");
    expect(ok).toBe(false);
    expect(toastCustom).toHaveBeenCalledTimes(1);
    const render = toastCustom.mock.calls[0][0] as (id: string) => { props: { lines: string[] } };
    expect(render("t").props.lines).toEqual(["Asset Value: use dollars and cents"]);
  });

  it("joins it with the other missing fields in the same toast", () => {
    const ok = checkInsertBleacherFormRules(
      { bleacher_number: null, bleacher_rows: 10, bleacher_seats: 300 },
      [],
      "Asset Value: use dollars and cents",
    );
    expect(ok).toBe(false);
    expect(toastCustom).toHaveBeenCalledTimes(1);
    const render = toastCustom.mock.calls[0][0] as (id: string) => { props: { lines: string[] } };
    expect(render("t").props.lines).toEqual([
      "Missing: Bleacher Number",
      "Asset Value: use dollars and cents",
    ]);
  });
});
