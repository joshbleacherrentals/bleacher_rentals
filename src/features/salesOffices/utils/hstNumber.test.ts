import { describe, it, expect } from "vitest";
import {
  HST_NUMBER_PATTERN,
  hstNumberError,
  hstNumberFieldValue,
  isValidHstNumber,
  normalizeHstNumber,
} from "./hstNumber";

// docs/specs/sales-office-hst-number.md §4, §9.

describe("normalizeHstNumber", () => {
  it("trims and upper-cases", () => {
    expect(normalizeHstNumber("  123456789rt0001  ")).toBe("123456789RT0001");
  });

  it("turns empty, whitespace and missing values into null", () => {
    expect(normalizeHstNumber("")).toBeNull();
    expect(normalizeHstNumber("   ")).toBeNull();
    expect(normalizeHstNumber(null)).toBeNull();
    expect(normalizeHstNumber(undefined)).toBeNull();
  });

  it("leaves a number that is already clean as it is", () => {
    expect(normalizeHstNumber("123456789RT0001")).toBe("123456789RT0001");
  });

  it("does not repair a wrong number: it only trims and upper-cases", () => {
    expect(normalizeHstNumber("123456789 RT0001")).toBe("123456789 RT0001");
  });
});

describe("isValidHstNumber", () => {
  it("accepts null (no number) and a well-formed number", () => {
    expect(isValidHstNumber(null)).toBe(true);
    expect(isValidHstNumber("123456789RT0001")).toBe(true);
    expect(isValidHstNumber("000000000AB0000")).toBe(true);
  });

  it("refuses lower case letters", () => {
    expect(isValidHstNumber("123456789rt0001")).toBe(false);
  });

  it("refuses 14 and 16 characters", () => {
    expect(isValidHstNumber("123456789RT000")).toBe(false);
    expect(isValidHstNumber("123456789RT00012")).toBe(false);
  });

  it("refuses a letter among the digits and a digit among the letters", () => {
    expect(isValidHstNumber("12345678ART0001")).toBe(false);
    expect(isValidHstNumber("123456789R10001")).toBe(false);
  });

  it("refuses a value with a space, and an empty string", () => {
    expect(isValidHstNumber("123456789 RT0001")).toBe(false);
    expect(isValidHstNumber("123456789RT000 ")).toBe(false);
    expect(isValidHstNumber("")).toBe(false);
  });

  it("uses the same pattern the database checks", () => {
    expect(HST_NUMBER_PATTERN.source).toBe("^\\d{9}[A-Z]{2}\\d{4}$");
  });
});

// What the office form does with the field (§5): the form's save check and its starting value.
describe("hstNumberError", () => {
  it("is null for an empty field and for a valid number, typed in any case", () => {
    expect(hstNumberError("")).toBeNull();
    expect(hstNumberError("   ")).toBeNull();
    expect(hstNumberError("123456789RT0001")).toBeNull();
    expect(hstNumberError(" 123456789rt0001 ")).toBeNull();
  });

  it("refuses an incomplete or malformed number with the toast the form shows", () => {
    for (const value of ["12345", "123456789RT000", "123456789RT00012", "12345678ART0001"]) {
      expect(hstNumberError(value), value).toEqual({
        title: "Invalid HST number",
        message: "HST must be 9 digits, 2 letters, then 4 digits (e.g. 123456789RT0001)",
      });
    }
  });
});

describe("hstNumberFieldValue", () => {
  it("shows the stored number when editing an office", () => {
    expect(hstNumberFieldValue({ hst_number: "123456789RT0001" })).toBe("123456789RT0001");
  });

  it("is empty for an office with no number, and when creating one", () => {
    expect(hstNumberFieldValue({ hst_number: null })).toBe("");
    expect(hstNumberFieldValue(null)).toBe("");
    expect(hstNumberFieldValue(undefined)).toBe("");
  });
});
