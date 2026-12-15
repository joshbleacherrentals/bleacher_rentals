import { describe, it, expect } from "vitest";
import { getTaxSaveBlock, taxBlockMessage } from "./taxSaveGate";

const settled = { loading: false, qboError: false, countryMismatch: null, taxOverrideCents: null };

describe("getTaxSaveBlock", () => {
  it("blocks while the tax rate is loading", () => {
    expect(getTaxSaveBlock({ ...settled, loading: true })).toBe("loading");
  });

  it("blocks when the QuickBooks request failed", () => {
    expect(getTaxSaveBlock({ ...settled, qboError: true })).toBe("error");
  });

  it("blocks when the office and the address are in different countries", () => {
    expect(getTaxSaveBlock({ ...settled, countryMismatch: "cad-office-us-address" })).toBe(
      "country",
    );
    expect(getTaxSaveBlock({ ...settled, countryMismatch: "usd-office-ca-address" })).toBe(
      "country",
    );
  });

  it("does not block once the rate has loaded, a legitimate 0% included", () => {
    // A loaded 0% has no flag set: nothing is loading, nothing failed.
    expect(getTaxSaveBlock(settled)).toBeNull();
  });

  it("does not block when no request is made (no office, no address, no QuickBooks)", () => {
    expect(getTaxSaveBlock(settled)).toBeNull();
  });

  it("does not block a quote whose tax was typed by hand, in any state", () => {
    expect(getTaxSaveBlock({ ...settled, loading: true, taxOverrideCents: 5_000 })).toBeNull();
    expect(getTaxSaveBlock({ ...settled, qboError: true, taxOverrideCents: 5_000 })).toBeNull();
    expect(
      getTaxSaveBlock({
        ...settled,
        countryMismatch: "cad-office-us-address",
        taxOverrideCents: 1,
      }),
    ).toBeNull();
  });

  it("treats a hand-typed 0 as an override too", () => {
    expect(getTaxSaveBlock({ ...settled, qboError: true, taxOverrideCents: 0 })).toBeNull();
  });

  it("reports loading before an error when both are set", () => {
    expect(getTaxSaveBlock({ ...settled, loading: true, qboError: true })).toBe("loading");
  });
});

describe("taxBlockMessage", () => {
  it("has a message for every block and none when there is no block", () => {
    expect(taxBlockMessage(null)).toBeNull();
    expect(taxBlockMessage("loading")).toBe("Loading tax…");
    expect(taxBlockMessage("error")).toMatch(/tax/i);
    expect(taxBlockMessage("country")).toMatch(/tax/i);
  });
});
