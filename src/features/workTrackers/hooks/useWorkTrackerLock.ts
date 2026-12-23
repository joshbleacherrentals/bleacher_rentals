import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import {
  movesIntoBilledWeek,
  workTrackerLockState,
  type WorkTrackerLockState,
} from "../logic/workTrackerBilledWeek";
import { useWorkTrackerWeekBilled } from "./useWorkTrackerWeekBilled";

export type WorkTrackerLockInput = {
  /** Null for a tracker that is not saved yet. */
  workTrackerId: string | null;
  isAdmin: boolean;
  unlocked: boolean;
  /** The driver and date the window is about to save. */
  next: { driverUuid: string | null; date: string | null };
};

/**
 * The billed week lock of the tracker a window shows. The stored driver and date are read here, by
 * id: a caller may hand the window less than the whole tracker (the Dashboard passes only its
 * bleacher and date), and a lock judged from that is no lock.
 */
export function useWorkTrackerLock({
  workTrackerId,
  isAdmin,
  unlocked,
  next,
}: WorkTrackerLockInput): {
  isReady: boolean;
  billed: boolean;
  groupUuid: string | null;
  lockState: WorkTrackerLockState;
  intoBilledWeek: boolean;
} {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("WorkTrackers as w")
        .select(["w.id as id", "w.driver_uuid as driver_uuid", "w.date as date"])
        .where("w.id", "=", workTrackerId ?? "")
        .compile(),
    [workTrackerId],
  );
  const { data, isLoading, isFetching } = useTypedQuery(
    compiled,
    expect<{ id: string; driver_uuid: string | null; date: string | null }>(),
  );

  const isNew = workTrackerId === null;
  const stored = isNew ? undefined : data?.find((row) => row.id === workTrackerId);
  const storedIsKnown = isNew || !!stored || (!isLoading && !isFetching && !data?.length);

  const storedWeek = useWorkTrackerWeekBilled(stored?.driver_uuid, stored?.date);
  const nextWeek = useWorkTrackerWeekBilled(next.driverUuid, next.date);

  return {
    isReady: storedIsKnown && storedWeek.isReady,
    billed: storedWeek.billed,
    groupUuid: storedWeek.groupUuid,
    lockState: workTrackerLockState({ billed: storedWeek.billed, isAdmin, unlocked }),
    intoBilledWeek: movesIntoBilledWeek({
      stored: isNew
        ? null
        : { driverUuid: stored?.driver_uuid ?? null, date: stored?.date ?? null },
      next,
      nextBilled: nextWeek.billed,
    }),
  };
}
