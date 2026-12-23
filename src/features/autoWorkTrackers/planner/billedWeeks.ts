import { billedWeekKey } from "@/features/workTrackers/logic/workTrackerBilledWeek";

/**
 * Leaves out the trips that would land in a driver's week that already has a QuickBooks bill. The
 * database refuses a work tracker added to such a week, and a refused write discards the rest of
 * the plan's local transaction (docs/specs/work-tracker-billed-week-lock.md §3.3). A kept trip that
 * followed a left-out one loses that link, so no tracker points at one that was never written.
 * `billedKeys` are `billedWeekKey`s, read by `fetchBilledWeekKeys`. Pure.
 */
export function withoutBilledWeeks<
  T extends { id: string; driverUuid: string; date: string; previousId: string | null },
>(planned: T[], billedKeys: ReadonlySet<string>): { keep: T[]; skipped: T[] } {
  const keep: T[] = [];
  const skipped: T[] = [];
  for (const trip of planned) {
    const key = billedWeekKey(trip.driverUuid, trip.date);
    (key !== null && billedKeys.has(key) ? skipped : keep).push(trip);
  }
  const gone = new Set(skipped.map((t) => t.id));
  return {
    keep: keep.map((t) =>
      t.previousId !== null && gone.has(t.previousId) ? { ...t, previousId: null } : t,
    ),
    skipped,
  };
}
