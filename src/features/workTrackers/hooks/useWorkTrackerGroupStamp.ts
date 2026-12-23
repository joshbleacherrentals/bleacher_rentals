"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";

type Row = {
  status: string | null;
  qbo_bill_id: string | null;
  bill_needs_update: number | null;
};

/**
 * Changes whenever a driver's week gets another status or bill, or is marked "Bill needs update",
 * as seen live in the local database. The driver's week page reads its status from Supabase, and
 * the mark is set there by a database trigger, so the page reads again when this changes. Null
 * until the week has a group.
 */
export function useWorkTrackerGroupStamp(
  driverUuid: string | null,
  weekStart: string,
): string | null {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("WorkTrackerGroups")
        .select(["status", "qbo_bill_id", "bill_needs_update"])
        .where("driver_uuid", "=", driverUuid ?? "")
        .where("week_start", "=", weekStart)
        .limit(1)
        .compile(),
    [driverUuid, weekStart],
  );

  const { data } = useTypedQuery(compiled, expect<Row>());
  const row = data?.[0];

  return row ? `${row.status}|${row.qbo_bill_id}|${row.bill_needs_update ?? 0}` : null;
}
