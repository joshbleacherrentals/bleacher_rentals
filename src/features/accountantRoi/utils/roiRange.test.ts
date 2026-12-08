import { describe, expect, it } from "vitest";
import {
  ROI_CURRENCY_PARAM,
  ROI_FROM_PARAM,
  ROI_OPENING_RANGE,
  ROI_TO_PARAM,
  parseRoiCurrency,
  parseRoiRange,
  withRoiCurrency,
  withRoiRange,
} from "./roiRange";

// docs/specs/accountant-roi-05-tab.md §1.1 and §2.1 (D19): the ROI tab's own range in its own URL
// parameters, `roifrom` and `roito`. The KPI tab's `kfrom` and `kto` and the Audit tab's `from` and
// `to` are neither read nor written.

const params = (query: string) => new URLSearchParams(query);

describe("the parameter names and the opening range", () => {
  it("are roifrom and roito, not those of the KPI and Audit tabs", () => {
    expect(ROI_FROM_PARAM).toBe("roifrom");
    expect(ROI_TO_PARAM).toBe("roito");
  });

  it("the opening range is All time (D19)", () => {
    expect(ROI_OPENING_RANGE).toEqual({ from: null, to: null });
  });
});

describe("parseRoiRange", () => {
  it("reads both ends", () => {
    expect(parseRoiRange(params("tab=roi&roifrom=2026-11-01&roito=2026-11-30"))).toEqual({
      range: { from: "2026-11-01", to: "2026-11-30" },
      hasRangeParams: true,
    });
  });

  it("neither parameter in the URL: no range parameters, both ends open", () => {
    expect(parseRoiRange(params("tab=roi"))).toEqual({
      range: { from: null, to: null },
      hasRangeParams: false,
    });
  });

  it("present but empty is All time, and counts as a range parameter", () => {
    expect(parseRoiRange(params("roifrom=&roito="))).toEqual({
      range: { from: null, to: null },
      hasRangeParams: true,
    });
  });

  it("one end alone: the other has no limit, and the parameters are present", () => {
    expect(parseRoiRange(params("roifrom=2026-11-01"))).toEqual({
      range: { from: "2026-11-01", to: null },
      hasRangeParams: true,
    });
    expect(parseRoiRange(params("roito=2026-11-30"))).toEqual({
      range: { from: null, to: "2026-11-30" },
      hasRangeParams: true,
    });
  });

  it("a value that is not a real date is read as empty", () => {
    expect(parseRoiRange(params("roifrom=2026-02-30&roito=soon")).range).toEqual({
      from: null,
      to: null,
    });
    expect(parseRoiRange(params("roifrom=2026-2-3")).range.from).toBeNull();
  });

  it("an unreal date still counts as a range parameter: it is present", () => {
    expect(parseRoiRange(params("roifrom=nonsense")).hasRangeParams).toBe(true);
  });

  it("does not read the KPI tab's kfrom and kto or the Audit tab's from and to", () => {
    expect(
      parseRoiRange(
        params("tab=roi&kfrom=2026-11-01&kto=2026-11-30&from=2026-01-01&to=2026-01-31"),
      ),
    ).toEqual({ range: { from: null, to: null }, hasRangeParams: false });
  });
});

describe("withRoiRange", () => {
  it("writes both ends", () => {
    const next = new URLSearchParams(
      withRoiRange(params("tab=roi"), { from: "2026-10-01", to: "2026-10-31" }),
    );
    expect(next.get("roifrom")).toBe("2026-10-01");
    expect(next.get("roito")).toBe("2026-10-31");
    expect(next.get("tab")).toBe("roi");
  });

  it("writes an empty value for a null end (no limit), keeping the parameter present", () => {
    const next = new URLSearchParams(withRoiRange(params("tab=roi"), { from: null, to: null }));
    expect(next.has("roifrom")).toBe(true);
    expect(next.get("roifrom")).toBe("");
    expect(next.has("roito")).toBe(true);
    expect(next.get("roito")).toBe("");
  });

  it("All time is roifrom=&roito=", () => {
    expect(withRoiRange(params(""), { from: null, to: null })).toBe("roifrom=&roito=");
  });

  it("keeps every other parameter, the KPI and Audit ranges and the Audit page included", () => {
    const next = new URLSearchParams(
      withRoiRange(
        params("tab=roi&kfrom=2026-09-01&kto=2026-09-30&from=2026-01-01&to=2026-01-31&apage=3"),
        { from: "2026-11-01", to: null },
      ),
    );
    expect(next.get("kfrom")).toBe("2026-09-01");
    expect(next.get("kto")).toBe("2026-09-30");
    expect(next.get("from")).toBe("2026-01-01");
    expect(next.get("to")).toBe("2026-01-31");
    expect(next.get("apage")).toBe("3");
    expect(next.get("roifrom")).toBe("2026-11-01");
  });

  it("does not change the URLSearchParams it is given", () => {
    const current = params("tab=roi");
    withRoiRange(current, { from: "2026-11-01", to: "2026-11-30" });
    expect(current.toString()).toBe("tab=roi");
  });

  it("round-trips through parseRoiRange", () => {
    for (const range of [
      { from: "2026-11-01", to: "2026-11-30" },
      { from: null, to: null },
      { from: "2026-11-01", to: null },
      { from: null, to: "2026-11-30" },
    ]) {
      const next = new URLSearchParams(withRoiRange(params(""), range));
      expect(parseRoiRange(next).range).toEqual(range);
    }
  });
});

// docs/specs/accountant-roi-09-currency-switch.md §2.1 and §3 (E45, D51): the shown currency lives in
// the URL as `roicur`, next to the range.
describe("the currency parameter (D51)", () => {
  it("is roicur", () => {
    expect(ROI_CURRENCY_PARAM).toBe("roicur");
  });
});

describe("parseRoiCurrency", () => {
  it("no parameter is USD", () => {
    expect(parseRoiCurrency(params("tab=roi"))).toBe("USD");
    expect(parseRoiCurrency(params(""))).toBe("USD");
  });

  it("roicur=cad is CAD, in any case", () => {
    expect(parseRoiCurrency(params("roicur=cad"))).toBe("CAD");
    expect(parseRoiCurrency(params("roicur=CAD"))).toBe("CAD");
    expect(parseRoiCurrency(params("roicur=Cad"))).toBe("CAD");
  });

  it("roicur=usd is USD", () => {
    expect(parseRoiCurrency(params("roicur=usd"))).toBe("USD");
    expect(parseRoiCurrency(params("roicur=USD"))).toBe("USD");
  });

  it("an empty value, another currency and nonsense are USD", () => {
    expect(parseRoiCurrency(params("roicur="))).toBe("USD");
    expect(parseRoiCurrency(params("roicur=eur"))).toBe("USD");
    expect(parseRoiCurrency(params("roicur=canadian"))).toBe("USD");
    expect(parseRoiCurrency(params("roicur=%20cad"))).toBe("USD");
  });

  it("is read next to the range, and the range does not read it", () => {
    const search = params("tab=roi&roifrom=2026-11-01&roito=2026-11-30&roicur=cad");
    expect(parseRoiCurrency(search)).toBe("CAD");
    expect(parseRoiRange(search).range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });
});

describe("withRoiCurrency", () => {
  it("writes roicur=cad and roicur=usd", () => {
    expect(new URLSearchParams(withRoiCurrency(params("tab=roi"), "CAD")).get("roicur")).toBe(
      "cad",
    );
    expect(new URLSearchParams(withRoiCurrency(params("tab=roi"), "USD")).get("roicur")).toBe(
      "usd",
    );
  });

  it("E45: writing CAD to ?tab=roi&roifrom=&roito= gives tab=roi&roifrom=&roito=&roicur=cad", () => {
    expect(withRoiCurrency(params("tab=roi&roifrom=&roito="), "CAD")).toBe(
      "tab=roi&roifrom=&roito=&roicur=cad",
    );
  });

  it("changes an existing value instead of adding a second one", () => {
    const next = new URLSearchParams(withRoiCurrency(params("tab=roi&roicur=cad"), "USD"));
    expect(next.getAll("roicur")).toEqual(["usd"]);
  });

  it("keeps every other parameter, the range and the other tabs' ranges included", () => {
    const next = new URLSearchParams(
      withRoiCurrency(
        params("tab=roi&roifrom=2026-11-01&roito=&kfrom=2026-09-01&from=2026-01-01&apage=3"),
        "CAD",
      ),
    );
    expect(next.get("roifrom")).toBe("2026-11-01");
    expect(next.get("roito")).toBe("");
    expect(next.get("kfrom")).toBe("2026-09-01");
    expect(next.get("from")).toBe("2026-01-01");
    expect(next.get("apage")).toBe("3");
  });

  it("does not change the URLSearchParams it is given", () => {
    const current = params("tab=roi");
    withRoiCurrency(current, "CAD");
    expect(current.toString()).toBe("tab=roi");
  });

  it("a change of the range keeps roicur", () => {
    const next = new URLSearchParams(
      withRoiRange(params("tab=roi&roicur=cad"), { from: "2026-10-01", to: "2026-10-31" }),
    );
    expect(next.get("roicur")).toBe("cad");
    expect(parseRoiCurrency(next)).toBe("CAD");
  });

  it("round-trips through parseRoiCurrency", () => {
    for (const currency of ["USD", "CAD"] as const) {
      expect(parseRoiCurrency(new URLSearchParams(withRoiCurrency(params(""), currency)))).toBe(
        currency,
      );
    }
  });
});
