import type { DistanceData, DriverPaymentData } from "../util";

/**
 * A trip's distance and drive time depend on its two addresses only (the Routes call is
 * traffic-unaware). So a saved tracker keeps the numbers it was saved with, and Google is asked
 * again only when the pickup or the dropoff changes — or when nothing was saved yet.
 */

/** What a saved tracker held when the modal loaded it. */
export type LoadedTripRoute = {
  workTrackerId: string;
  /** The Routes origin/destination strings built from the loaded addresses. */
  origin: string;
  dest: string;
  distanceMeters: number | null;
  driveMinutes: number | null;
};

const METERS_PER_MILE = 1609.34;

export function formatRouteDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
  return `${mins} min`;
}

export function formatRouteDistance(distanceMeters: number): string {
  const miles = distanceMeters / METERS_PER_MILE;
  const km = distanceMeters / 1000;
  return `${miles.toFixed(1)} mi (${km.toFixed(1)} km)`;
}

/** The saved route, while the tracker still has the addresses it was saved with; else null. */
export function savedTripRoute(
  loaded: LoadedTripRoute | null,
  current: { workTrackerId: string | undefined; origin: string; dest: string },
): DistanceData | null {
  if (!loaded || loaded.workTrackerId !== current.workTrackerId) return null;
  if (!current.origin || !current.dest) return null;
  if (loaded.origin !== current.origin || loaded.dest !== current.dest) return null;
  if (loaded.distanceMeters == null || loaded.driveMinutes == null) return null;

  const durationSeconds = loaded.driveMinutes * 60;
  const durationText = formatRouteDuration(durationSeconds);
  return {
    distanceMeters: loaded.distanceMeters,
    distanceText: formatRouteDistance(loaded.distanceMeters),
    durationSeconds,
    durationText,
    durationInTrafficSeconds: durationSeconds,
    durationInTrafficText: durationText,
  };
}

/** Everything the automatic Hauling/Deadhead amounts are worked out from; null until known. */
export function autoPayInputsKey(
  leg: DistanceData | null | undefined,
  driverPaymentData: DriverPaymentData | null | undefined,
): string | null {
  if (!leg || !driverPaymentData) return null;
  return JSON.stringify([leg.distanceMeters, leg.durationSeconds, driverPaymentData]);
}

export type AutoPayGate = { workTrackerId: string; key: string };

/**
 * Whether to rewrite the automatic Hauling/Deadhead amounts now.
 *
 * A saved tracker that opens on its saved route keeps the amounts it was saved with, even if the
 * driver's rates changed since: the first inputs seen are only remembered. Any later change of trip
 * or driver recalculates. A new tracker, or one with no saved route, recalculates as soon as Google
 * answers, as before.
 */
export function decideAutoPay(
  prev: AutoPayGate | null,
  workTrackerId: string,
  key: string | null,
  openedOnSavedRoute: boolean,
): { apply: boolean; next: AutoPayGate | null } {
  const sameTracker = prev?.workTrackerId === workTrackerId ? prev : null;
  if (key === null) return { apply: false, next: prev };
  if (sameTracker === null) {
    return { apply: !openedOnSavedRoute, next: { workTrackerId, key } };
  }
  if (sameTracker.key === key) return { apply: false, next: sameTracker };
  return { apply: true, next: { workTrackerId, key } };
}
