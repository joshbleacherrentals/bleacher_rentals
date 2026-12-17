import { describe, expect, it } from "vitest";
import {
  autoPayInputsKey,
  decideAutoPay,
  formatRouteDistance,
  formatRouteDuration,
  savedTripRoute,
  type LoadedTripRoute,
} from "./tripRoute";
import type { DriverPaymentData } from "../util";

const loaded: LoadedTripRoute = {
  workTrackerId: "wt-1",
  origin: "43.1,-79.2",
  dest: "123 Main St, Toronto",
  distanceMeters: 84500,
  driveMinutes: 62,
};

const driver: DriverPaymentData = {
  taxDec: 13,
  payRateCents: 225,
  payCurrency: "CAD",
  payPerUnit: "KM",
};

describe("savedTripRoute", () => {
  it("reuses the saved distance and time while both addresses are the ones it was saved with", () => {
    const route = savedTripRoute(loaded, {
      workTrackerId: "wt-1",
      origin: loaded.origin,
      dest: loaded.dest,
    });
    expect(route).toMatchObject({
      distanceMeters: 84500,
      durationSeconds: 62 * 60,
      durationInTrafficSeconds: 62 * 60,
      distanceText: "52.5 mi (84.5 km)",
      durationText: "1 hr 2 min",
    });
  });

  it("asks Google again once the pickup or the dropoff changes", () => {
    expect(
      savedTripRoute(loaded, { workTrackerId: "wt-1", origin: "other", dest: loaded.dest }),
    ).toBeNull();
    expect(
      savedTripRoute(loaded, { workTrackerId: "wt-1", origin: loaded.origin, dest: "other" }),
    ).toBeNull();
  });

  it("never hands one tracker's route to another", () => {
    expect(
      savedTripRoute(loaded, { workTrackerId: "wt-2", origin: loaded.origin, dest: loaded.dest }),
    ).toBeNull();
  });

  it("asks Google when nothing was saved yet", () => {
    const current = { workTrackerId: "wt-1", origin: loaded.origin, dest: loaded.dest };
    expect(savedTripRoute({ ...loaded, distanceMeters: null }, current)).toBeNull();
    expect(savedTripRoute({ ...loaded, driveMinutes: null }, current)).toBeNull();
    expect(savedTripRoute(null, current)).toBeNull();
  });

  it("has no route without both addresses", () => {
    expect(savedTripRoute({ ...loaded, origin: "" }, { ...loaded, origin: "" })).toBeNull();
  });
});

describe("autoPayInputsKey", () => {
  const leg = { distanceMeters: 1000, durationSeconds: 60, distanceText: null, durationText: null };

  it("is null until both the trip and the driver's rates are known", () => {
    expect(autoPayInputsKey(null, driver)).toBeNull();
    expect(autoPayInputsKey(leg, null)).toBeNull();
  });

  it("changes when the trip or the rates change, and not otherwise", () => {
    const key = autoPayInputsKey(leg, driver);
    expect(autoPayInputsKey({ ...leg }, { ...driver })).toBe(key);
    expect(autoPayInputsKey({ ...leg, distanceMeters: 2000 }, driver)).not.toBe(key);
    expect(autoPayInputsKey(leg, { ...driver, payRateCents: 300 })).not.toBe(key);
  });
});

describe("decideAutoPay", () => {
  it("keeps a saved tracker's pay when it opens on its saved route", () => {
    expect(decideAutoPay(null, "wt-1", "k1", true)).toEqual({
      apply: false,
      next: { workTrackerId: "wt-1", key: "k1" },
    });
  });

  it("recalculates once the trip or the driver changes after opening", () => {
    const seeded = { workTrackerId: "wt-1", key: "k1" };
    expect(decideAutoPay(seeded, "wt-1", "k1", true)).toEqual({ apply: false, next: seeded });
    expect(decideAutoPay(seeded, "wt-1", "k2", false)).toEqual({
      apply: true,
      next: { workTrackerId: "wt-1", key: "k2" },
    });
  });

  it("recalculates a new tracker, or one with no saved route, as soon as Google answers", () => {
    expect(decideAutoPay(null, "-1", "k1", false)).toEqual({
      apply: true,
      next: { workTrackerId: "-1", key: "k1" },
    });
  });

  it("starts over for another tracker", () => {
    const other = { workTrackerId: "wt-1", key: "k1" };
    expect(decideAutoPay(other, "wt-2", "k1", true)).toEqual({
      apply: false,
      next: { workTrackerId: "wt-2", key: "k1" },
    });
  });

  it("waits while the inputs are not ready", () => {
    const seeded = { workTrackerId: "wt-1", key: "k1" };
    expect(decideAutoPay(seeded, "wt-1", null, true)).toEqual({ apply: false, next: seeded });
  });
});

describe("formatting", () => {
  it("formats like the Routes endpoint", () => {
    expect(formatRouteDuration(59 * 60)).toBe("59 min");
    expect(formatRouteDuration(2 * 3600)).toBe("2 hr");
    expect(formatRouteDistance(1609.34)).toBe("1.0 mi (1.6 km)");
  });
});
