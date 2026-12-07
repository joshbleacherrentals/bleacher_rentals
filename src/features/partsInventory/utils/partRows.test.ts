import { describe, expect, it } from "vitest";
import { formatMoney } from "@/features/quotesAndBookings/utils/formatMoney";
import {
  activeCategories,
  driverSelectOptions,
  filterParts,
  formatCentsBig,
  noCostNote,
  orderParts,
  partDriverLabel,
  rowTotalCents,
  toCategoryOption,
  toPartRow,
  totalsCostLines,
  totalsOf,
  zoneSelectOptions,
  type PartRow,
} from "./partRows";

// docs/specs/parts-inventory-page.md §3.2 to §3.4 and §8.
function part(over: Partial<PartRow> & { id: string }): PartRow {
  return {
    zoneId: "z2",
    zoneName: "Zone 2",
    driverId: null,
    driverName: null,
    driverHasNoUser: false,
    categoryId: "c-jacks",
    categoryName: "Jacks",
    description: null,
    quantity: 1,
    unitCostCents: null,
    currency: "USD",
    notes: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    ...over,
  };
}

describe("orderParts", () => {
  it("orders zones A to Z, then parts nobody holds first, then drivers A to Z, then categories A to Z", () => {
    const rows = [
      part({ id: "a", zoneName: "Zone 3", driverName: "Ann Lee", categoryName: "Jacks" }),
      part({ id: "b", zoneName: "Zone 2", driverName: "Matt Pilcher", categoryName: "Tires" }),
      part({ id: "c", zoneName: "Zone 2", driverName: null, categoryName: "Wiring" }),
      part({ id: "d", zoneName: "Zone 2", driverName: "Matt Pilcher", categoryName: "Jacks" }),
      part({ id: "e", zoneName: "Zone 2", driverName: "Ann Lee", categoryName: "Wiring" }),
    ];
    expect(orderParts(rows).map((r) => r.id)).toEqual(["c", "e", "d", "b", "a"]);
  });

  it("ignores the case, and puts Zone 2 before Zone 10", () => {
    const rows = [
      part({ id: "a", zoneName: "zone 10" }),
      part({ id: "b", zoneName: "Zone 2" }),
      part({ id: "c", zoneName: "ZONE 1" }),
    ];
    expect(orderParts(rows).map((r) => r.id)).toEqual(["c", "b", "a"]);
  });

  it("then orders by description with an empty one first, then by created_at, oldest first", () => {
    const rows = [
      part({ id: "a", description: "Zebra jack" }),
      part({ id: "b", description: null }),
      part({ id: "c", description: "Amazon jack", createdAt: "2026-12-03T00:00:00.000Z" }),
      part({ id: "d", description: "Amazon jack", createdAt: "2026-12-02T00:00:00.000Z" }),
    ];
    expect(orderParts(rows).map((r) => r.id)).toEqual(["b", "d", "c", "a"]);
  });

  it("does not change the list it is given", () => {
    const rows = [part({ id: "b", zoneName: "Zone 9" }), part({ id: "a", zoneName: "Zone 1" })];
    orderParts(rows);
    expect(rows.map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("puts a row with no zone name (not synced yet) first", () => {
    const rows = [part({ id: "a", zoneName: "Zone 1" }), part({ id: "b", zoneName: null })];
    expect(orderParts(rows).map((r) => r.id)).toEqual(["b", "a"]);
  });
});

describe("filterParts", () => {
  const rows = [
    part({
      id: "jacks",
      categoryName: "Jacks",
      description: "Amazon Drill Ready Jacks",
      driverName: "Matt Pilcher",
      zoneName: "Zone 2",
      notes: "Sent x2 amazon jacks to test on unit 27",
      quantity: 2,
      unitCostCents: 13460,
    }),
    part({ id: "tires", categoryName: "Tires", description: "Spare tire", zoneName: "Zone 5" }),
  ];

  it("shows every row for an empty search or one made of spaces", () => {
    expect(filterParts(rows, "")).toHaveLength(2);
    expect(filterParts(rows, "   ")).toHaveLength(2);
  });

  it("needs every word, found anywhere in the row, with the case ignored", () => {
    expect(filterParts(rows, "matt jacks").map((r) => r.id)).toEqual(["jacks"]);
    expect(filterParts(rows, "ZONE tire").map((r) => r.id)).toEqual(["tires"]);
    expect(filterParts(rows, "matt tires")).toEqual([]);
  });

  it("searches the category, description, driver, zone and notes", () => {
    expect(filterParts(rows, "drill").map((r) => r.id)).toEqual(["jacks"]);
    expect(filterParts(rows, "pilcher").map((r) => r.id)).toEqual(["jacks"]);
    expect(filterParts(rows, "unit 27").map((r) => r.id)).toEqual(["jacks"]);
    expect(filterParts(rows, "zone 5").map((r) => r.id)).toEqual(["tires"]);
  });

  it("does not search the unit cost or the quantity", () => {
    expect(filterParts(rows, "13460")).toEqual([]);
    expect(filterParts(rows, "134.60")).toEqual([]);
  });

  it("searches the label of a driver with no user", () => {
    const unnamed = [part({ id: "u", driverId: "d1", driverHasNoUser: true })];
    expect(filterParts(unnamed, "unnamed").map((r) => r.id)).toEqual(["u"]);
  });
});

describe("rowTotalCents", () => {
  it("is quantity times unit cost: 2 times 13460 cents is 26920", () => {
    expect(rowTotalCents(part({ id: "a", quantity: 2, unitCostCents: 13460 }))).toBe(BigInt(26920));
  });

  it("is null when the unit cost is empty, and 0 for a zero unit cost", () => {
    expect(rowTotalCents(part({ id: "a", quantity: 5, unitCostCents: null }))).toBeNull();
    expect(rowTotalCents(part({ id: "a", quantity: 5, unitCostCents: 0 }))).toBe(BigInt(0));
  });
});

describe("totalsOf", () => {
  it("adds the quantity of every row and the cost per currency without mixing USD and CAD", () => {
    const totals = totalsOf([
      part({ id: "a", quantity: 2, unitCostCents: 13460, currency: "USD" }),
      part({ id: "b", quantity: 3, unitCostCents: 4000, currency: "CAD" }),
      part({ id: "c", quantity: 1, unitCostCents: 5000, currency: "USD" }),
    ]);
    expect(totals.quantity).toBe(6);
    expect(totals.costCents).toEqual({ USD: BigInt(31920), CAD: BigInt(12000) });
    expect(totals.rowsWithoutCost).toBe(0);
  });

  it("leaves a row with no unit cost out of the cost, counts it in the quantity and in rowsWithoutCost", () => {
    const totals = totalsOf([
      part({ id: "a", quantity: 2, unitCostCents: 13460 }),
      part({ id: "b", quantity: 4, unitCostCents: null }),
      part({ id: "c", quantity: 1, unitCostCents: null, currency: "CAD" }),
    ]);
    expect(totals.quantity).toBe(7);
    expect(totals.costCents).toEqual({ USD: BigInt(26920) });
    expect(totals.rowsWithoutCost).toBe(2);
  });

  it("has no cost at all when no row has a unit cost", () => {
    const totals = totalsOf([part({ id: "a", quantity: 3 })]);
    expect(totals.costCents).toEqual({});
    expect(totals.rowsWithoutCost).toBe(1);
  });

  it("is exact for the largest quantity times the largest unit cost", () => {
    const totals = totalsOf([
      part({ id: "a", quantity: 2147483647, unitCostCents: 2147483647, currency: "USD" }),
    ]);
    expect(totals.costCents.USD).toBe(BigInt("4611686014132420609"));
  });

  it("is empty for no rows", () => {
    expect(totalsOf([])).toEqual({ quantity: 0, costCents: {}, rowsWithoutCost: 0 });
  });
});

describe("formatCentsBig", () => {
  it("writes USD with $ and CAD with C$, two decimals and thousands separators", () => {
    expect(formatCentsBig(BigInt(26920), "USD")).toBe("$269.20");
    expect(formatCentsBig(BigInt(123456), "CAD")).toBe("C$1,234.56");
    expect(formatCentsBig(BigInt(5), "USD")).toBe("$0.05");
    expect(formatCentsBig(BigInt(0), "USD")).toBe("$0.00");
  });

  it("gives the same text as formatMoney for amounts that fit a number", () => {
    for (const cents of [0, 1, 99, 100, 13460, 123456, 100000000, 2147483647]) {
      expect(formatCentsBig(BigInt(cents), "USD")).toBe(formatMoney(cents, "USD"));
      expect(formatCentsBig(BigInt(cents), "CAD")).toBe(formatMoney(cents, "CAD"));
    }
  });

  it("does not lose a cent above 2 to the power 53", () => {
    expect(formatCentsBig(BigInt("4611686014132420609"), "USD")).toBe("$46,116,860,141,324,206.09");
  });

  it("writes a negative amount with a minus sign in front of the symbol", () => {
    expect(formatCentsBig(-BigInt(1050), "USD")).toBe("-$10.50");
  });
});

describe("totalsCostLines and noCostNote", () => {
  it("lists USD first, then CAD, one line each, only for currencies that have a priced row", () => {
    expect(
      totalsCostLines({
        quantity: 6,
        costCents: { CAD: BigInt(12000), USD: BigInt(31920) },
        rowsWithoutCost: 0,
      }),
    ).toEqual(["$319.20", "C$120.00"]);
    expect(
      totalsCostLines({ quantity: 1, costCents: { CAD: BigInt(500) }, rowsWithoutCost: 0 }),
    ).toEqual(["C$5.00"]);
    expect(totalsCostLines({ quantity: 1, costCents: {}, rowsWithoutCost: 1 })).toEqual([]);
  });

  it("says how many parts have no unit cost, and says nothing for none", () => {
    expect(noCostNote(0)).toBeNull();
    expect(noCostNote(1)).toBe("1 part has no unit cost and is not in the cost total");
    expect(noCostNote(2)).toBe("2 parts have no unit cost and are not in the cost total");
  });
});

describe("partDriverLabel and toPartRow", () => {
  it("is the name, 'Unnamed driver' for a driver with no user, and empty for nobody", () => {
    expect(partDriverLabel(part({ id: "a", driverName: "Matt Pilcher" }))).toBe("Matt Pilcher");
    expect(partDriverLabel(part({ id: "a", driverId: "d", driverHasNoUser: true }))).toBe(
      "Unnamed driver",
    );
    expect(partDriverLabel(part({ id: "a" }))).toBe("");
  });

  const raw = {
    id: "p1",
    zoneId: "z2",
    zoneName: "Zone 2",
    driverId: "d1",
    driverFirstName: "Matt",
    driverLastName: "Pilcher",
    driverUserId: "u1",
    categoryId: "c1",
    categoryName: "Jacks",
    description: "Amazon Drill Ready Jacks",
    quantity: 2,
    unitCostCents: 13460,
    currency: "USD",
    notes: "x",
    createdAt: "2026-12-01T10:00:00.000Z",
  };

  it("builds a row, joining the first and last name of the driver", () => {
    const row = toPartRow(raw);
    expect(row.driverName).toBe("Matt Pilcher");
    expect(row.driverHasNoUser).toBe(false);
    expect(row.unitCostCents).toBe(13460);
    expect(row.currency).toBe("USD");
  });

  it("copes with a driver who has a first name only", () => {
    expect(toPartRow({ ...raw, driverLastName: null }).driverName).toBe("Matt");
  });

  it("marks a driver that has no linked user, and a part nobody holds", () => {
    const noUser = toPartRow({
      ...raw,
      driverUserId: null,
      driverFirstName: null,
      driverLastName: null,
    });
    expect(noUser.driverName).toBeNull();
    expect(noUser.driverHasNoUser).toBe(true);
    const nobody = toPartRow({
      ...raw,
      driverId: null,
      driverUserId: null,
      driverFirstName: null,
      driverLastName: null,
    });
    expect(nobody.driverName).toBeNull();
    expect(nobody.driverHasNoUser).toBe(false);
  });

  it("reads an unknown currency or a missing quantity safely", () => {
    expect(toPartRow({ ...raw, currency: "CAD" }).currency).toBe("CAD");
    expect(toPartRow({ ...raw, currency: null }).currency).toBe("USD");
    expect(toPartRow({ ...raw, quantity: null }).quantity).toBe(0);
  });
});

describe("the categories and the options of the selects", () => {
  it("reads a category row: a switched-off one has is_active 0, and a missing name is empty", () => {
    expect(toCategoryOption({ id: "c1", name: "Jacks", is_active: 1 })).toEqual({
      id: "c1",
      name: "Jacks",
      isActive: true,
    });
    expect(toCategoryOption({ id: "c2", name: "Tires", is_active: 0 }).isActive).toBe(false);
    expect(toCategoryOption({ id: "c3", name: null, is_active: null })).toEqual({
      id: "c3",
      name: "",
      isActive: false,
    });
  });

  it("lists the active categories only, A to Z with the case ignored", () => {
    const all = [
      { id: "1", name: "wiring", isActive: true },
      { id: "2", name: "Springs", isActive: false },
      { id: "3", name: "Jacks", isActive: true },
      { id: "4", name: "Tires", isActive: true },
    ];
    expect(activeCategories(all).map((c) => c.name)).toEqual(["Jacks", "Tires", "wiring"]);
  });

  it("makes the zone options A to Z, with Zone 2 before Zone 10", () => {
    const options = zoneSelectOptions([
      { id: "a", name: "Zone 10" },
      { id: "b", name: "Zone 2" },
      { id: "c", name: "zone 1" },
    ]);
    expect(options).toEqual([
      { value: "c", label: "zone 1" },
      { value: "b", label: "Zone 2" },
      { value: "a", label: "Zone 10" },
    ]);
  });

  it("makes the driver options 'First Last', A to Z, and leaves out a driver with no name", () => {
    const options = driverSelectOptions(
      [
        { id: "d1", firstName: "Matt", lastName: "Pilcher" },
        { id: "d2", firstName: "ann", lastName: "Lee" },
        { id: "d3", firstName: null, lastName: null },
      ],
      null,
    );
    expect(options).toEqual([
      { value: "d2", label: "ann Lee" },
      { value: "d1", label: "Matt Pilcher" },
    ]);
  });

  it("adds the driver of an edited row when that driver is not in the list (no longer active)", () => {
    const options = driverSelectOptions([{ id: "d1", firstName: "Matt", lastName: "Pilcher" }], {
      id: "d9",
      label: "Old Driver",
    });
    expect(options.map((o) => o.value)).toEqual(["d1", "d9"]);
    expect(options.find((o) => o.value === "d9")?.label).toBe("Old Driver");
  });

  it("does not add the driver of an edited row twice when the list already has it", () => {
    const options = driverSelectOptions([{ id: "d1", firstName: "Matt", lastName: "Pilcher" }], {
      id: "d1",
      label: "Matt Pilcher",
    });
    expect(options).toHaveLength(1);
  });
});
