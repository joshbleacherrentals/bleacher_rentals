import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { hasQuickBooksBill, mondayOf } from "../logic/workTrackerBilledWeek";

/**
 * Whether a driver's week has a QuickBooks bill, read live from the local database, so a window
 * that is open locks the moment the bill appears (docs/specs/work-tracker-billed-week-lock.md).
 * With no driver or no date there is no week, so nothing is billed. `isReady` is false while the
 * answer is not yet the answer for this driver: nothing may be opened for editing until then.
 */
export function useWorkTrackerWeekBilled(
  driverUuid: string | null | undefined,
  date: string | null | undefined,
): { billed: boolean; groupUuid: string | null; isReady: boolean } {
  const monday = mondayOf(date);

  // All of the driver's weeks, so a change of date needs no new query.
  const compiled = useMemo(
    () =>
      db
        .selectFrom("WorkTrackerGroups as g")
        .select([
          "g.id as id",
          "g.driver_uuid as driver_uuid",
          "g.week_start as week_start",
          "g.qbo_bill_id as qbo_bill_id",
        ])
        // An impossible match when there is no driver: the query still has to be a query.
        .where("g.driver_uuid", "=", driverUuid ?? "")
        .compile(),
    [driverUuid],
  );

  const { data, isLoading, isFetching } = useTypedQuery(
    compiled,
    expect<{
      id: string;
      driver_uuid: string | null;
      week_start: string | null;
      qbo_bill_id: string | null;
    }>(),
  );

  // Right after the driver changes the rows still belong to the previous one.
  const rows = data ?? [];
  const own = rows.filter((row) => row.driver_uuid === driverUuid);
  const isReady =
    !driverUuid || !monday || own.length > 0 || (!isLoading && !isFetching && rows.length === 0);

  const week = own.find((row) => row.week_start === monday);
  const billed = !!driverUuid && !!monday && hasQuickBooksBill(week?.qbo_bill_id);
  return { billed, groupUuid: billed ? (week?.id ?? null) : null, isReady };
}
