"use client";

import { useCallback, useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { useOfficeCurrencies } from "@/features/quotesAndBookings/hooks/useOfficeCurrencies";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import {
  bleacherEarningRows,
  toEarnings,
  type RoiAssignedBleacherRow,
  type RoiAttachedCountRow,
  type RoiEarning,
  type RoiEarningRow,
  type RoiEventRow,
} from "../utils/bleacherEarnings";
import type { RoiLineRow } from "../utils/eventPrices";
import { roiEventCurrency } from "../utils/roiEventCurrency";

/**
 * The four local queries behind the revenue of the ROI tab, and the earnings worked out from them.
 * docs/specs/accountant-roi-02-revenue.md §2.1 and §2.3 (R1, R7),
 * docs/specs/accountant-roi-06-events-without-lines.md §2.3 (the contract amount and the count of
 * attached bleachers, for an event with no line items) and
 * docs/specs/accountant-roi-08-revenue-by-event-start.md §2.3 (the start date and the province of the
 * address; no payments are read).
 *
 * Nothing here depends on the date range, so choosing another range never runs `bleacherEarningRows`
 * again: the range only filters the earnings this returns (spec 04). The queries are PowerSync
 * watchers, so a changed start date, status, line or bleacher moves the earnings at once; a changed
 * payment moves nothing (D46).
 *
 * The rows are worked out once and handed over as they are, for the modal of the ROI tab (spec 07,
 * which also reads the name of each event), and `earnings` is made from them: the same rows without
 * those that earned 0.
 *
 * The builders are exported for the SQL test.
 */

/**
 * R1: booked events and events with unsigned changes, not deleted. The start date (R22) and the
 * province of the address (D48) come with them; the address is a left join, so an event with no
 * address is still here, with no province.
 */
export function buildRoiEventsQuery() {
  return db
    .selectFrom("Events as e")
    .leftJoin("Addresses as a", "a.id", "e.address_uuid")
    .select([
      "e.id as id",
      "e.event_name as event_name",
      "e.event_start as event_start",
      "a.state_province as address_state_province",
      "e.sales_office_uuid as sales_office_uuid",
      "e.tax_percent as tax_percent",
      "e.tax_amount_cents as tax_amount_cents",
      "e.contract_revenue_cents as contract_revenue_cents",
    ])
    .where("e.event_status", "in", ["booked", "unsigned_changes"])
    .where("e.deleted", "=", 0);
}

/** One row per live line, not a sum: the price of a type needs each line. */
export function buildRoiLinesQuery() {
  return db
    .selectFrom("EventLineItems")
    .select(["event_uuid", "bleacher_type_uuid", "quantity", "value_cents"])
    .where("deleted", "=", 0);
}

/**
 * The bleachers of an event with their type. A deleted bleacher is not in the result (D13 of the
 * plan). The bleacher id is read from `Bleachers`, which the join makes certain to exist.
 */
export function buildRoiAssignedQuery() {
  return db
    .selectFrom("BleacherEvents as be")
    .innerJoin("Bleachers as b", "b.id", "be.bleacher_uuid")
    .select([
      "be.event_uuid as event_uuid",
      "b.id as bleacher_uuid",
      "b.bleacher_type_uuid as bleacher_type_uuid",
    ])
    .where("b.deleted", "=", 0);
}

/**
 * How many distinct bleachers are attached to each event, deleted bleachers included (D29 of the
 * plan): there is no filter on `Bleachers.deleted`, and the join only leaves out an attachment whose
 * bleacher does not exist, as the assigned query does. The count is written with the `fn` of the
 * select callback: the app's `db` proxy strips the methods off `db.fn`.
 */
export function buildRoiAttachedQuery() {
  return db
    .selectFrom("BleacherEvents as be")
    .innerJoin("Bleachers as b", "b.id", "be.bleacher_uuid")
    .select(({ fn }) => [
      "be.event_uuid as event_uuid",
      fn.count<number>("be.bleacher_uuid").distinct().as("attached_count"),
    ])
    .groupBy("be.event_uuid");
}

export function useRoiRevenueData(): {
  /** Undefined while anything is loading or has failed. */
  earnings: RoiEarning[] | undefined;
  /** One row for each event and live bleacher, those that earned 0 too: what the modal lists. */
  earningRows: RoiEarningRow[] | undefined;
  isLoading: boolean;
  error: Error | undefined;
} {
  const { currencyByOfficeId, isLoading: currenciesLoading } = useOfficeCurrencies();

  const eventsCompiled = useMemo(() => buildRoiEventsQuery().compile(), []);
  const linesCompiled = useMemo(() => buildRoiLinesQuery().compile(), []);
  const assignedCompiled = useMemo(() => buildRoiAssignedQuery().compile(), []);
  const attachedCompiled = useMemo(() => buildRoiAttachedQuery().compile(), []);

  const events = useTypedQuery(eventsCompiled, expect<RoiEventRow>());
  const lines = useTypedQuery(linesCompiled, expect<RoiLineRow>());
  const assigned = useTypedQuery(assignedCompiled, expect<RoiAssignedBleacherRow>());
  const attached = useTypedQuery(attachedCompiled, expect<RoiAttachedCountRow>());

  // Until the office currencies have loaded an event with an office reads as USD, which would show
  // a Canadian one in the wrong currency, so that moment counts as loading.
  const isLoading =
    currenciesLoading ||
    events.isLoading ||
    lines.isLoading ||
    assigned.isLoading ||
    attached.isLoading;
  const error = events.error ?? lines.error ?? assigned.error ?? attached.error;

  // D48: the office of an event decides its currency; with none, the province of its address does.
  const currencyOf = useCallback(
    (event: RoiEventRow): Currency => roiEventCurrency(event, currencyByOfficeId),
    [currencyByOfficeId],
  );

  const earningRows = useMemo(() => {
    if (isLoading || error) return undefined;
    return bleacherEarningRows(
      {
        events: events.data,
        lines: lines.data,
        assigned: assigned.data,
        attachedCounts: attached.data,
      },
      currencyOf,
    );
  }, [isLoading, error, events.data, lines.data, assigned.data, attached.data, currencyOf]);

  const earnings = useMemo(
    () => (earningRows ? toEarnings(earningRows) : undefined),
    [earningRows],
  );

  return { earnings, earningRows, isLoading, error };
}
