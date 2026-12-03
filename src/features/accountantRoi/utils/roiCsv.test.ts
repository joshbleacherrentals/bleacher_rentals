import { describe, expect, it } from "vitest";
import { ROI_CSV_HEADERS, buildRoiCsv } from "./roiCsv";
import type { RoiRowNumbers } from "./roiNumbers";

// docs/specs/accountant-roi-05-tab.md §1.5 and §6; D18 and D23 of the plan.

const BOM = "﻿";

/** The records of the file, the BOM and the header line taken off. */
const records = (csv: string) => csv.replace(BOM, "").split("\r\n");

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

// E11 of the plan (§1): revenue 3,895, costs 810, profit 3,085, ROI 380.86%, margin 79.20%.
const e11 = (id: string, number: number | null) =>
  row(id, number, {
    revenueCents: 389500,
    costsCents: 81000,
    profitCents: 308500,
    roi: (3085 / 810) * 100,
    margin: (3085 / 3895) * 100,
  });

describe("the headers", () => {
  it("are Bleacher, Revenue, Costs, Profit, ROI, Margin", () => {
    expect([...ROI_CSV_HEADERS]).toEqual([
      "Bleacher",
      "Revenue",
      "Costs",
      "Profit",
      "ROI",
      "Margin",
    ]);
  });

  it("are the first line of the file, after the byte order mark", () => {
    const csv = buildRoiCsv([e11("a", 1)]);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(records(csv)[0]).toBe("Bleacher,Revenue,Costs,Profit,ROI,Margin");
  });

  it("are all there is for an empty list", () => {
    expect(records(buildRoiCsv([]))).toEqual(["Bleacher,Revenue,Costs,Profit,ROI,Margin"]);
  });
});

describe("the rows", () => {
  it("writes the E11 row as 3895,810,3085,380.86,79.20 after the bleacher number", () => {
    expect(records(buildRoiCsv([e11("a", 12)]))[1]).toBe("12,3895,810,3085,380.86,79.20");
  });

  it("is one row for each bleacher, in the order it is given (D18)", () => {
    const rows = [e11("c", 30), e11("a", 10), e11("b", 20)];
    const lines = records(buildRoiCsv(rows)).slice(1);
    expect(lines.map((line) => line.split(",")[0])).toEqual(["30", "10", "20"]);
  });

  it("keeps the minus sign of a negative value and writes -100.00 for ROI (D15)", () => {
    // Revenue 0 and costs 200: profit -200, ROI -100%, margin has no number.
    const lines = records(
      buildRoiCsv([row("a", 8, { costsCents: 20000, profitCents: -20000, roi: -100 })]),
    );
    expect(lines[1]).toBe("8,0,200,-200,-100.00,");
  });

  it("writes a dash on the screen as an empty cell in the file (D23): no ROI", () => {
    // Costs 0: revenue 1,000, profit 1,000, margin 100%, ROI has no number.
    const lines = records(
      buildRoiCsv([row("a", 9, { revenueCents: 100000, profitCents: 100000, margin: 100 })]),
    );
    expect(lines[1]).toBe("9,1000,0,1000,,100.00");
  });

  it("writes an empty cell for ROI and Margin both when neither has a number", () => {
    expect(records(buildRoiCsv([row("a", 4)]))[1]).toBe("4,0,0,0,,");
  });

  it("writes an empty bleacher number as an empty cell", () => {
    expect(records(buildRoiCsv([e11("a", null)]))[1]).toBe(",3895,810,3085,380.86,79.20");
  });

  it("writes no symbol and no thousands separator", () => {
    const line = records(buildRoiCsv([row("a", 1, { revenueCents: 123456789, roi: 1234.567 })]))[1];
    expect(line).not.toMatch(/[$%]/);
    expect(line.split(",")).toHaveLength(6); // no separator split a cell into two
    expect(line).toBe("1,1234568,0,0,1234.57,");
  });

  it("separates records with CRLF, as the other CSV exports do", () => {
    expect(buildRoiCsv([e11("a", 1), e11("b", 2)]).split("\r\n")).toHaveLength(3);
  });
});
