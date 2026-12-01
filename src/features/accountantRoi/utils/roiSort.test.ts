import { describe, expect, it } from "vitest";
import type { RoiRowNumbers } from "./roiNumbers";
import {
  DEFAULT_ROI_SORT,
  FIRST_DIRECTION,
  ROI_SORT_KEYS,
  nextRoiSort,
  sortRoiRows,
  type RoiSort,
} from "./roiSort";

// docs/specs/accountant-roi-05-tab.md §1.3, §2.1 and §6; D14, D15, D24 and D25 of the plan.

const row = (
  id: string,
  number: number | null,
  over: Partial<RoiRowNumbers> = {},
): RoiRowNumbers => ({
  bleacherId: id,
  bleacherNumber: number,
  revenueCents: 0,
  costsCents: 0,
  profitCents: 0,
  roi: null,
  margin: null,
  ...over,
});
const ids = (rows: RoiRowNumbers[]) => rows.map((r) => r.bleacherId);
const sorted = (rows: RoiRowNumbers[], key: RoiSort["key"], direction: RoiSort["direction"]) =>
  ids(sortRoiRows(rows, { key, direction }));

describe("the opening sort (D14, D25)", () => {
  it("is the bleacher number, ascending", () => {
    expect(DEFAULT_ROI_SORT).toEqual({ key: "number", direction: "asc" });
  });

  it("has the six keys, in the order of the columns", () => {
    expect([...ROI_SORT_KEYS]).toEqual(["number", "revenue", "costs", "profit", "roi", "margin"]);
  });
});

describe("the first direction of each key (D24)", () => {
  it("is the smallest first for the bleacher number and the largest first for the five numbers", () => {
    expect(FIRST_DIRECTION).toEqual({
      number: "asc",
      revenue: "desc",
      costs: "desc",
      profit: "desc",
      roi: "desc",
      margin: "desc",
    });
  });
});

describe("nextRoiSort", () => {
  it("a click on another column selects it with its first direction", () => {
    for (const key of ROI_SORT_KEYS) {
      const from: RoiSort =
        key === "number" ? { key: "revenue", direction: "asc" } : DEFAULT_ROI_SORT;
      expect(nextRoiSort(from, key)).toEqual({ key, direction: FIRST_DIRECTION[key] });
    }
  });

  it("ignores the direction of the old column when it selects another", () => {
    expect(nextRoiSort({ key: "number", direction: "desc" }, "roi")).toEqual({
      key: "roi",
      direction: "desc",
    });
    expect(nextRoiSort({ key: "revenue", direction: "asc" }, "number")).toEqual({
      key: "number",
      direction: "asc",
    });
  });

  it("a second click on the sorted column reverses it, every time, for every key", () => {
    for (const key of ROI_SORT_KEYS) {
      const first = nextRoiSort({ key: "number", direction: "asc" }, key);
      // The number column is the sorted one at the start: its first click is the reverse.
      const start: RoiSort = key === "number" ? DEFAULT_ROI_SORT : first;
      const reversed = nextRoiSort(start, key);
      expect(reversed.key).toBe(key);
      expect(reversed.direction).toBe(start.direction === "asc" ? "desc" : "asc");
      expect(nextRoiSort(reversed, key).direction).toBe(start.direction);
    }
  });

  it("the Bleacher header turns the opening order to descending", () => {
    expect(nextRoiSort(DEFAULT_ROI_SORT, "number")).toEqual({ key: "number", direction: "desc" });
  });

  it("does not change the sort it is given", () => {
    const current: RoiSort = { key: "number", direction: "asc" };
    nextRoiSort(current, "number");
    expect(current).toEqual({ key: "number", direction: "asc" });
  });
});

describe("sortRoiRows by each key, both ways", () => {
  const rows = [
    row("a", 30, { revenueCents: 300, costsCents: 20, profitCents: 280, roi: 10, margin: 30 }),
    row("b", 10, { revenueCents: 100, costsCents: 30, profitCents: 70, roi: 20, margin: 10 }),
    row("c", 20, { revenueCents: 200, costsCents: 10, profitCents: 190, roi: 30, margin: 20 }),
  ];

  it("Bleacher, on the number", () => {
    expect(sorted(rows, "number", "asc")).toEqual(["b", "c", "a"]);
    expect(sorted(rows, "number", "desc")).toEqual(["a", "c", "b"]);
  });

  it("Revenue, on the cents", () => {
    expect(sorted(rows, "revenue", "desc")).toEqual(["a", "c", "b"]);
    expect(sorted(rows, "revenue", "asc")).toEqual(["b", "c", "a"]);
  });

  it("Costs, on the cents", () => {
    expect(sorted(rows, "costs", "desc")).toEqual(["b", "a", "c"]);
    expect(sorted(rows, "costs", "asc")).toEqual(["c", "a", "b"]);
  });

  it("Profit, on the cents", () => {
    expect(sorted(rows, "profit", "desc")).toEqual(["a", "c", "b"]);
    expect(sorted(rows, "profit", "asc")).toEqual(["b", "c", "a"]);
  });

  it("ROI, on the percent", () => {
    expect(sorted(rows, "roi", "desc")).toEqual(["c", "b", "a"]);
    expect(sorted(rows, "roi", "asc")).toEqual(["a", "b", "c"]);
  });

  it("Margin, on the percent", () => {
    expect(sorted(rows, "margin", "desc")).toEqual(["a", "c", "b"]);
    expect(sorted(rows, "margin", "asc")).toEqual(["b", "c", "a"]);
  });

  it("compares numbers as numbers, not as text: 9 is before 10", () => {
    const list = [row("ten", 10), row("nine", 9), row("hundred", 100)];
    expect(sorted(list, "number", "asc")).toEqual(["nine", "ten", "hundred"]);
  });

  it("treats a negative value as a number", () => {
    const list = [
      row("p", 1, { profitCents: 500 }),
      row("n", 2, { profitCents: -900 }),
      row("z", 3, { profitCents: 0 }),
    ];
    expect(sorted(list, "profit", "asc")).toEqual(["n", "z", "p"]);
    expect(sorted(list, "profit", "desc")).toEqual(["p", "z", "n"]);
  });
});

describe("the dash (D15)", () => {
  const rows = [
    row("a", 1, { roi: 50, margin: 40 }),
    row("b", 2, { roi: null, margin: null }),
    row("c", 3, { roi: -100, margin: -5 }),
    row("d", 4, { roi: 0, margin: 0 }),
  ];

  it("is the smallest ROI: first when ascending, below every number, even -100%", () => {
    expect(sorted(rows, "roi", "asc")).toEqual(["b", "c", "d", "a"]);
  });

  it("is the smallest ROI: last when descending", () => {
    expect(sorted(rows, "roi", "desc")).toEqual(["a", "d", "c", "b"]);
  });

  it("is the smallest Margin too: first when ascending, last when descending", () => {
    expect(sorted(rows, "margin", "asc")).toEqual(["b", "c", "d", "a"]);
    expect(sorted(rows, "margin", "desc")).toEqual(["a", "d", "c", "b"]);
  });

  it("several dashes keep the order of the bleacher number, whatever the direction", () => {
    const dashes = [
      row("x", 7, { roi: null }),
      row("y", 3, { roi: null }),
      row("z", 5, { roi: 1 }),
    ];
    expect(sorted(dashes, "roi", "asc")).toEqual(["y", "x", "z"]);
    expect(sorted(dashes, "roi", "desc")).toEqual(["z", "y", "x"]);
  });
});

describe("equal rows (§1.3)", () => {
  it("go by bleacher number ascending, whatever the direction", () => {
    const rows = [
      row("a", 3, { revenueCents: 100 }),
      row("b", 1, { revenueCents: 100 }),
      row("c", 2, { revenueCents: 100 }),
    ];
    expect(sorted(rows, "revenue", "asc")).toEqual(["b", "c", "a"]);
    expect(sorted(rows, "revenue", "desc")).toEqual(["b", "c", "a"]);
  });

  it("then by id, so two equal rows never swap places between renders", () => {
    const rows = [row("q", 5, { costsCents: 9 }), row("m", 5, { costsCents: 9 })];
    expect(sorted(rows, "costs", "asc")).toEqual(["m", "q"]);
    expect(sorted(rows, "costs", "desc")).toEqual(["m", "q"]);
    expect(sorted([...rows].reverse(), "costs", "desc")).toEqual(["m", "q"]);
  });

  it("two rows with the same bleacher number go by id on the number column too", () => {
    const rows = [row("q", 5), row("m", 5), row("k", 2)];
    expect(sorted(rows, "number", "asc")).toEqual(["k", "m", "q"]);
    expect(sorted(rows, "number", "desc")).toEqual(["m", "q", "k"]);
  });
});

describe("a bleacher with no number (§5)", () => {
  it("goes after every number on the number column, in both directions", () => {
    const rows = [row("n", null), row("b", 20), row("a", 10)];
    expect(sorted(rows, "number", "asc")).toEqual(["a", "b", "n"]);
    expect(sorted(rows, "number", "desc")).toEqual(["b", "a", "n"]);
  });

  it("goes after the numbered rows among equals on another column", () => {
    const rows = [row("n", null, { revenueCents: 100 }), row("a", 10, { revenueCents: 100 })];
    expect(sorted(rows, "revenue", "asc")).toEqual(["a", "n"]);
    expect(sorted(rows, "revenue", "desc")).toEqual(["a", "n"]);
  });
});

describe("sortRoiRows is a pure function", () => {
  it("returns a new array and leaves the one it is given in its order", () => {
    const rows = [row("b", 2), row("a", 1)];
    const result = sortRoiRows(rows, { key: "number", direction: "asc" });
    expect(result).not.toBe(rows);
    expect(ids(rows)).toEqual(["b", "a"]);
    expect(ids(result)).toEqual(["a", "b"]);
  });

  it("accepts a readonly list and an empty one", () => {
    const frozen: readonly RoiRowNumbers[] = Object.freeze([row("a", 1)]);
    expect(ids(sortRoiRows(frozen, DEFAULT_ROI_SORT))).toEqual(["a"]);
    expect(sortRoiRows([], DEFAULT_ROI_SORT)).toEqual([]);
  });
});
