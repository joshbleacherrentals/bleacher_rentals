import { describe, expect, it } from "vitest";
import type { RoiRepairRow } from "./repairCosts";
import { roiCostLabels, type RoiDriverNameRow, type RoiVendorRow } from "./roiCostLabels";
import type { RoiTrackerRow } from "./trackerCosts";

// docs/specs/accountant-roi-07-breakdown.md §2.1, §2.4 and §5 (D38): a tracker is its driver's name,
// a repair is "name · vendor".

const tracker = (over: Partial<RoiTrackerRow> = {}): RoiTrackerRow => ({
  id: "T1",
  date: "2026-11-10",
  pay_cents: 30_000,
  bleacher_uuid: "B1",
  actual_bleacher_uuid: null,
  driver_uuid: "D1",
  distance_meters: null,
  drive_minutes: null,
  ...over,
});
const driver = (over: Partial<RoiDriverNameRow> = {}): RoiDriverNameRow => ({
  id: "D1",
  first_name: "Ada",
  last_name: "Lovelace",
  ...over,
});
const repair = (over: Partial<RoiRepairRow> = {}): RoiRepairRow => ({
  id: "R1",
  event_start: "2026-11-03",
  currency: "USD",
  event_name: "Brake repair",
  vendor_uuid: "V1",
  ...over,
});
const vendor = (over: Partial<RoiVendorRow> = {}): RoiVendorRow => ({
  id: "V1",
  display_name: "Acme Welding",
  ...over,
});

const labels = (input: {
  trackers?: RoiTrackerRow[];
  drivers?: RoiDriverNameRow[];
  repairs?: RoiRepairRow[];
  vendors?: RoiVendorRow[];
}) => roiCostLabels({ trackers: [], drivers: [], repairs: [], vendors: [], ...input });

describe("a work tracker is its driver's name", () => {
  it("the first and the last name, in this order", () => {
    expect(labels({ trackers: [tracker()], drivers: [driver()] }).get("T1")).toBe("Ada Lovelace");
  });

  it("a driver with one name only is that name, with no stray space", () => {
    expect(
      labels({ trackers: [tracker()], drivers: [driver({ last_name: null })] }).get("T1"),
    ).toBe("Ada");
    expect(
      labels({ trackers: [tracker()], drivers: [driver({ first_name: null })] }).get("T1"),
    ).toBe("Lovelace");
    expect(
      labels({ trackers: [tracker()], drivers: [driver({ last_name: "   " })] }).get("T1"),
    ).toBe("Ada");
  });

  it("a driver with no name at all is Unknown driver", () => {
    const none = driver({ first_name: null, last_name: null });
    expect(labels({ trackers: [tracker()], drivers: [none] }).get("T1")).toBe("Unknown driver");
    const blank = driver({ first_name: " ", last_name: "" });
    expect(labels({ trackers: [tracker()], drivers: [blank] }).get("T1")).toBe("Unknown driver");
  });

  it("a driver with no name row (no Users row) is Unknown driver", () => {
    expect(labels({ trackers: [tracker()], drivers: [] }).get("T1")).toBe("Unknown driver");
    expect(labels({ trackers: [tracker()], drivers: [driver({ id: "D-other" })] }).get("T1")).toBe(
      "Unknown driver",
    );
  });

  it("a tracker with no driver is Unknown driver", () => {
    expect(
      labels({ trackers: [tracker({ driver_uuid: null })], drivers: [driver()] }).get("T1"),
    ).toBe("Unknown driver");
  });

  it("each tracker has the name of its own driver", () => {
    const result = labels({
      trackers: [
        tracker({ id: "T1", driver_uuid: "D1" }),
        tracker({ id: "T2", driver_uuid: "D2" }),
        tracker({ id: "T3", driver_uuid: "D1" }),
      ],
      drivers: [driver(), driver({ id: "D2", first_name: "Grace", last_name: "Hopper" })],
    });
    expect([...result.entries()]).toEqual([
      ["T1", "Ada Lovelace"],
      ["T2", "Grace Hopper"],
      ["T3", "Ada Lovelace"],
    ]);
  });
});

describe("a repair is its name and its vendor (name · vendor)", () => {
  it("name · vendor", () => {
    expect(labels({ repairs: [repair()], vendors: [vendor()] }).get("R1")).toBe(
      "Brake repair · Acme Welding",
    );
  });

  it("the name alone when the repair has no vendor", () => {
    expect(
      labels({ repairs: [repair({ vendor_uuid: null })], vendors: [vendor()] }).get("R1"),
    ).toBe("Brake repair");
  });

  it("the name alone when its vendor is not in the list, or has no name", () => {
    expect(labels({ repairs: [repair()], vendors: [] }).get("R1")).toBe("Brake repair");
    expect(
      labels({ repairs: [repair()], vendors: [vendor({ display_name: null })] }).get("R1"),
    ).toBe("Brake repair");
    expect(
      labels({ repairs: [repair()], vendors: [vendor({ display_name: "  " })] }).get("R1"),
    ).toBe("Brake repair");
  });

  it("Repair when the repair has no name, with its vendor if it has one", () => {
    expect(labels({ repairs: [repair({ event_name: null })], vendors: [vendor()] }).get("R1")).toBe(
      "Repair · Acme Welding",
    );
    expect(labels({ repairs: [repair({ event_name: "  " })], vendors: [vendor()] }).get("R1")).toBe(
      "Repair · Acme Welding",
    );
  });

  it("Repair alone when it has no name and no vendor", () => {
    expect(labels({ repairs: [repair({ event_name: null, vendor_uuid: null })] }).get("R1")).toBe(
      "Repair",
    );
  });

  it("each repair has its own vendor", () => {
    const result = labels({
      repairs: [repair({ id: "R1", vendor_uuid: "V1" }), repair({ id: "R2", vendor_uuid: "V2" })],
      vendors: [vendor(), vendor({ id: "V2", display_name: "Bolt Co" })],
    });
    expect(result.get("R1")).toBe("Brake repair · Acme Welding");
    expect(result.get("R2")).toBe("Brake repair · Bolt Co");
  });
});

describe("the map", () => {
  it("holds trackers and repairs together, by the id of each", () => {
    const result = labels({
      trackers: [tracker({ id: "T1" })],
      drivers: [driver()],
      repairs: [repair({ id: "R1" })],
      vendors: [vendor()],
    });
    expect([...result.keys()].sort()).toEqual(["R1", "T1"]);
  });

  it("is empty for nothing", () => {
    expect(labels({}).size).toBe(0);
  });

  it("does not change the rows it is given", () => {
    const trackers = Object.freeze([Object.freeze(tracker())]);
    const drivers = Object.freeze([Object.freeze(driver())]);
    const repairs = Object.freeze([Object.freeze(repair())]);
    const vendors = Object.freeze([Object.freeze(vendor())]);
    expect(() => roiCostLabels({ trackers, drivers, repairs, vendors })).not.toThrow();
  });
});
