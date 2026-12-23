import { db } from "@/components/providers/SystemProvider";
import { expect, typedGetAll } from "@/lib/powersync/typedQuery";
import {
  billedWeekDragBlock,
  billedWeekKey,
  hasQuickBooksBill,
  mondayOf,
  type BilledWeekDragBlock,
} from "@/features/workTrackers/logic/workTrackerBilledWeek";

/**
 * Which driver-weeks have a QuickBooks bill, read from the local database
 * (docs/specs/work-tracker-billed-week-lock.md). The database refuses a write into such a week, so
 * the screens that would write many trackers at once ask here first and leave those out: a refused
 * write discards the rest of its local transaction.
 */

type GroupRow = { id: string; driver_uuid: string | null; week_start: string | null };

/** The keys (`billedWeekKey`) of those of the given driver-weeks that have a bill. */
export async function fetchBilledWeekKeys(
  weeks: { driverUuid: string | null; date: string | null }[],
): Promise<Set<string>> {
  const mondays = [
    ...new Set(weeks.map((w) => mondayOf(w.date)).filter((m): m is string => m !== null)),
  ];
  const drivers = [
    ...new Set(weeks.map((w) => w.driverUuid).filter((d): d is string => d !== null)),
  ];
  if (mondays.length === 0 || drivers.length === 0) return new Set();

  const rows = await typedGetAll(
    db
      .selectFrom("WorkTrackerGroups as g")
      .select(["g.id as id", "g.driver_uuid as driver_uuid", "g.week_start as week_start"])
      .where("g.qbo_bill_id", "is not", null)
      .where("g.qbo_bill_id", "<>", "")
      .where("g.week_start", "in", mondays)
      .where("g.driver_uuid", "in", drivers)
      .compile(),
    expect<GroupRow>(),
  );

  const keys = new Set<string>();
  for (const row of rows) {
    if (row.driver_uuid && row.week_start) keys.add(`${row.driver_uuid}|${row.week_start}`);
  }
  return keys;
}

export async function isWeekBilled(driverUuid: string | null, date: string | null) {
  if (!driverUuid || !date) return false;
  const key = billedWeekKey(driverUuid, date);
  if (!key) return false;
  return (await fetchBilledWeekKeys([{ driverUuid, date }])).has(key);
}

/** The id of the group of a billed week, or null when the week has no bill. */
export async function fetchBilledGroupUuid(
  driverUuid: string | null,
  date: string | null,
): Promise<string | null> {
  const monday = mondayOf(date);
  if (!driverUuid || !monday) return null;
  const rows = await typedGetAll(
    db
      .selectFrom("WorkTrackerGroups as g")
      .select(["g.id as id", "g.qbo_bill_id as qbo_bill_id"])
      .where("g.driver_uuid", "=", driverUuid)
      .where("g.week_start", "=", monday)
      .limit(1)
      .compile(),
    expect<{ id: string; qbo_bill_id: string | null }>(),
  );
  return hasQuickBooksBill(rows[0]?.qbo_bill_id) ? rows[0].id : null;
}

/** Why dragging a tracker from one day to another on the Dashboard is refused, or null. */
export async function explainBilledWeekDrag(input: {
  driverUuid: string | null;
  sourceDate: string | null;
  targetDate: string | null;
}): Promise<BilledWeekDragBlock | null> {
  const keys = await fetchBilledWeekKeys([
    { driverUuid: input.driverUuid, date: input.sourceDate },
    { driverUuid: input.driverUuid, date: input.targetDate },
  ]);
  const isBilled = (date: string | null) => {
    const key = input.driverUuid && date ? billedWeekKey(input.driverUuid, date) : null;
    return key !== null && keys.has(key);
  };
  return billedWeekDragBlock({
    ...input,
    sourceBilled: isBilled(input.sourceDate),
    targetBilled: isBilled(input.targetDate),
  });
}
