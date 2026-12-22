import { describe, it, expect, vi } from "vitest";

// What is under test is the SQL the builders compile; the Kysely instance is never connected.
vi.mock("@/components/providers/SystemProvider", async () => {
  const { Kysely, SqliteDialect } = await import("kysely");
  return { db: new Kysely<any>({ dialect: new SqliteDialect({ database: {} as any }) }) };
});

const stored = vi.hoisted(() => ({
  trackers: [] as object[],
  groups: [] as object[],
  references: [] as object[],
  execute: vi.fn(),
}));
vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => ({}),
  typedExecute: stored.execute,
  typedGetAll: async (query: { sql: string }) => {
    if (query.sql.includes('"WorkTrackerGroups"')) return stored.groups;
    if (query.sql.includes("union all")) return stored.references;
    return stored.trackers;
  },
}));

import { ownedAddressWrites, saveOwnedAddress, type PickedAddress } from "./saveOwnedAddress";

const DRIVER = { table: "Drivers" as const, id: "d1" };

const PICKED: PickedAddress = {
  address: "1663 Windham Road 12",
  city: "Simcoe",
  state: "ON",
  postalCode: "N3Y 4K3",
  country: "Canada",
  lat: 42.9,
  lng: -80.3,
  placeId: "ChIJ123",
};

describe("ownedAddressWrites", () => {
  it("overwrites the driver's existing address row, every column", () => {
    const writes = ownedAddressWrites(DRIVER, "a1", PICKED, "new");
    expect(writes).toHaveLength(1);
    expect(writes[0].sql).toMatch(/^update "Addresses" set/);
    expect(writes[0].sql).toContain('where "id" = ?');
    expect(writes[0].parameters).toEqual([
      "1663 Windham Road 12",
      "Simcoe",
      "ON",
      "N3Y 4K3",
      "Canada",
      42.9,
      -80.3,
      "ChIJ123",
      "a1",
    ]);
  });

  it("creates a row and links it to a driver with no address", () => {
    const writes = ownedAddressWrites(DRIVER, null, PICKED, "new");
    expect(writes.map((w) => w.sql.split(" ").slice(0, 3).join(" "))).toEqual([
      'insert into "Addresses"',
      'update "Drivers" set',
    ]);
    expect(writes[0].parameters[0]).toBe("new");
    expect(writes[1].parameters).toEqual(["new", "d1"]);
  });

  it("stores a part Google did not give as null, not an empty string", () => {
    const [write] = ownedAddressWrites(DRIVER, "a1", { ...PICKED, postalCode: "" }, "new");
    expect(write.parameters[3]).toBeNull();
  });

  it("links a new row from the event when the owner is an event", () => {
    const writes = ownedAddressWrites({ table: "Events", id: "e1" }, null, PICKED, "new");
    expect(writes[1].sql).toMatch(/^update "Events" set "address_uuid" = \? where "id" = \?$/);
    expect(writes[1].parameters).toEqual(["new", "e1"]);
  });
});

describe("saveOwnedAddress and a week with a QuickBooks bill", () => {
  const EVENT = { table: "Events" as const, id: "e1" };
  const tracker = (date: string) => ({
    driver_uuid: "d1",
    date,
    pickup_address_uuid: "a1",
    dropoff_address_uuid: null,
  });
  const billedWeek = { id: "g1", driver_uuid: "d1", week_start: "2026-12-28" };
  const reset = (over: Partial<Pick<typeof stored, "trackers" | "groups" | "references">>) => {
    Object.assign(stored, { trackers: [], groups: [], references: [] }, over);
    stored.execute.mockClear();
  };

  // The database refuses that write at upload, so saying "saved" here would not be true.
  it("refuses the address only a billed week's work tracker uses", async () => {
    reset({ trackers: [tracker("2026-12-29")], groups: [billedWeek], references: [{ id: "a1" }] });
    await expect(saveOwnedAddress(EVENT, "a1", PICKED)).rejects.toThrow(/QuickBooks bill/);
    expect(stored.execute).not.toHaveBeenCalled();
  });

  // The database keeps the billed tracker's own copy.
  it("saves an address an event uses too", async () => {
    reset({
      trackers: [tracker("2026-12-29")],
      groups: [billedWeek],
      references: [{ id: "a1" }, { id: "a1" }],
    });
    await saveOwnedAddress(EVENT, "a1", PICKED);
    expect(stored.execute).toHaveBeenCalledTimes(1);
  });

  it("saves an address a tracker of an open week uses too", async () => {
    reset({
      trackers: [tracker("2026-12-29"), tracker("2027-01-05")],
      groups: [billedWeek],
      references: [{ id: "a1" }, { id: "a1" }],
    });
    await saveOwnedAddress(EVENT, "a1", PICKED);
    expect(stored.execute).toHaveBeenCalledTimes(1);
  });

  it("saves an address no billed week uses", async () => {
    reset({ trackers: [tracker("2027-01-05")], references: [{ id: "a1" }] });
    await saveOwnedAddress(EVENT, "a1", PICKED);
    expect(stored.execute).toHaveBeenCalledTimes(1);
  });

  it("adds a first address without looking for a lock", async () => {
    reset({});
    await saveOwnedAddress(EVENT, null, PICKED);
    expect(stored.execute).toHaveBeenCalledTimes(2);
  });
});
