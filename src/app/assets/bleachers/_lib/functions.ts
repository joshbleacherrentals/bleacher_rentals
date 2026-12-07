import { ErrorToast } from "@/components/toasts/ErrorToast";
import React from "react";
import { toast } from "sonner";

type CheckInsertBleacher = {
  bleacher_number: number | null;
  bleacher_rows: number | null;
  bleacher_seats: number | null;
};

/**
 * `assetValueError` is the message of a refused Asset Value (see `parseAssetValue`): it joins the
 * other errors in one toast and stops the Save.
 */
export function checkInsertBleacherFormRules(
  bleacher: CheckInsertBleacher,
  bleacherNumbers: number[],
  assetValueError?: string | null,
): boolean {
  // check if all required fields are filled in
  let errors = [];
  if (!bleacher.bleacher_number) {
    errors.push("Missing: Bleacher Number");
  } else {
    if (bleacherNumbers.includes(bleacher.bleacher_number)) {
      errors.push("Bleacher Number already exists");
    }
  }

  if (!bleacher.bleacher_rows) {
    errors.push("Missing: Rows");
  }
  if (!bleacher.bleacher_seats) {
    errors.push("Missing: Seats");
  }
  if (assetValueError) {
    errors.push(assetValueError);
  }
  if (errors.length > 0) {
    toast.custom(
      (t) =>
        React.createElement(ErrorToast, {
          id: t,
          lines: errors,
        }),
      {
        duration: 10000, // 20 seconds
      },
    );
    return false;
  } else {
    return true;
  }
}

// Convert total inches to { feet, inches }
export function inchesToFeetAndInches(totalInches: number | null): {
  feet: number;
  inches: number;
} {
  if (totalInches == null) return { feet: 0, inches: 0 };
  return { feet: Math.floor(totalInches / 12), inches: totalInches % 12 };
}

// Convert feet + inches to total inches
export function feetAndInchesToInches(feet: number | null, inches: number | null): number | null {
  const f = feet ?? 0;
  const i = inches ?? 0;
  if (feet == null && inches == null) return null;
  return f * 12 + i;
}

// Format total inches for display: "2ft 1in", "6ft", "9in", or "—"
export function formatInches(totalInches: number | null): string {
  if (totalInches == null) return "—";
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  if (feet > 0 && inches > 0) return `${feet}ft ${inches}in`;
  if (feet > 0) return `${feet}ft`;
  return `${inches}in`;
}

// ── Asset Value (USD): the text people type <-> cents ────────────────────────
// docs/specs/bleacher-models-and-asset-value.md §3.4. The value is stored as whole cents of US
// dollars in an integer column, so the largest value is the 32-bit integer maximum.

/** 2,147,483,647 cents = $21,474,836.47. */
export const ASSET_VALUE_MAX_CENTS = 2147483647;

export type AssetValueParse = { ok: true; cents: number | null } | { ok: false; message: string };

const ASSET_VALUE_FORMAT = /^(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Turns what a person typed into cents, from the text: floating point would turn 19.99 into
 * 1998.9999999999998. Digits, then optionally a dot and one or two digits are accepted; an empty
 * text means no value (null, which is not zero). Anything else, and anything above the column's
 * largest value, is refused with a message.
 */
export function parseAssetValue(text: string): AssetValueParse {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: true, cents: null };

  const match = ASSET_VALUE_FORMAT.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      message:
        "Asset Value: type dollars and cents with a dot, for example 64000.00 (no $, commas or minus sign)",
    };
  }

  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (cents > ASSET_VALUE_MAX_CENTS) {
    return {
      ok: false,
      message: `Asset Value: the largest value is ${formatAssetValueInput(ASSET_VALUE_MAX_CENTS)}`,
    };
  }
  return { ok: true, cents };
}

/** Cents back into the text of the input, always with two decimals: 6400050 -> "64000.50". */
export function formatAssetValueInput(cents: number | null): string {
  if (cents == null) return "";
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}
