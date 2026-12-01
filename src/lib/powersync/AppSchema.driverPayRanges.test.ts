import { describe, expect, it } from "vitest";
import { ColumnType } from "@powersync/web";
import { AppSchema } from "./AppSchema";

// docs/specs/accountant-roi-03-costs.md §2.2 and §5: the local schema holds DriverPayRanges, with
// the five columns of the table (its `id` is implicit). Without it the rows the server sends are
// dropped, and the ROI costs of an employee cannot use a band.

describe("the local schema has DriverPayRanges", () => {
  const table = AppSchema.tables.find((t) => t.name === "DriverPayRanges");

  it("is one of the tables of the schema", () => {
    expect(table).toBeDefined();
  });

  it("has the five columns, with the types of the Postgres table", () => {
    const columns = Object.fromEntries((table?.columns ?? []).map((c) => [c.name, c.type]));
    expect(columns).toEqual({
      created_at: ColumnType.TEXT,
      driver_uuid: ColumnType.TEXT,
      min_value: ColumnType.INTEGER,
      max_value: ColumnType.INTEGER,
      rate: ColumnType.REAL, // numeric(10,2), dollars
    });
  });

  it("is indexed by driver_uuid", () => {
    const indexes = (table?.indexes ?? []).map((i) => ({
      name: i.name,
      columns: i.columns.map((c) => c.name),
    }));
    expect(indexes).toEqual([{ name: "driver_uuid", columns: ["driver_uuid"] }]);
  });

  it("is there once, and the Drivers table is still there", () => {
    const names = AppSchema.tables.map((t) => t.name);
    expect(names.filter((n) => n === "DriverPayRanges")).toHaveLength(1);
    expect(names).toContain("Drivers");
  });
});
