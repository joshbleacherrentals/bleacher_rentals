import type { CompiledQuery } from "kysely";
import { db } from "@/components/providers/SystemProvider";

export type RawCoveringSubrentalRow = { bleacherUuid: string | null; zoneUuid: string | null };

/** Accepted sub-rentals of these bleachers whose days include `day`. `zoneUuid` is the borrower. */
export function buildCoveringSubrentalsQuery(
  bleacherUuids: readonly string[],
  day: string,
): CompiledQuery<RawCoveringSubrentalRow> {
  return db
    .selectFrom("SubrentalEvents as sr")
    .select(["sr.bleacher_uuid as bleacherUuid", "sr.requested_zone_uuid as zoneUuid"])
    .where("sr.status", "=", "accepted")
    .where("sr.bleacher_uuid", "in", [...bleacherUuids])
    .where("sr.event_start", "<=", day)
    .where("sr.event_end", ">=", day)
    .orderBy("sr.id")
    .compile();
}
