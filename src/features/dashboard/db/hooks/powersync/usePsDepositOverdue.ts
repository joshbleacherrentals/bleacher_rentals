"use client";
import { useEffect, useMemo, useRef } from "react";
import { sql } from "kysely";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { useTimezoneStore } from "@/lib/useTimezoneStore";
import { useOfficeCurrencies } from "@/features/quotesAndBookings/hooks/useOfficeCurrencies";
import { useToday } from "@/features/quotesAndBookings/hooks/useToday";
import { pickEventCurrency } from "@/features/quotesAndBookings/utils/eventCurrency";
import type {
  EventLineTotalRow,
  ReceivableInstallmentRow,
  ReceivablePaymentRow,
} from "@/features/quotesAndBookings/utils/accountsReceivable";
import {
  buildDepositOverdueDays,
  type DepositOverdueEventRow,
} from "@/features/accountantCollections/utils/depositOverdue";
import { hasAdminOrAccountantRole } from "@/features/userAccess/logic/hasAdminOrAccountantRole";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { useDepositOverdueStore } from "../../../state/useDepositOverdueStore";

/**
 * Which events of the Dashboard have an overdue deposit, for the coin on the event.
 *
 * Four set queries for every event at once, never one per event (the same four the Collections
 * list reads, docs/specs/slow-local-db-step1-split-watchers.md): the events, and their line totals,
 * installments and payments. The rule is `buildDepositOverdueDays`, which is the Deposits list of
 * Collections; nothing is decided here.
 *
 * The events are narrowed to booked, not deleted ones with at least one installment due today or
 * earlier. That is only a way to read fewer rows: with no installment due, nothing can be overdue,
 * and `buildDepositOverdueDays` still makes the decision for every row it is given.
 *
 * Only an admin or an accountant reads money (the Collections tab is theirs). For anyone else the
 * queries are compiled with `LIMIT 0`, so nothing is read or watched and no coin is drawn.
 */
export function compileDepositOverdueQueries(today: string, allowed: boolean) {
  const bookedWithDueInstallment = () =>
    db
      .selectFrom("Events as e")
      .where("e.event_status", "=", "booked")
      .where("e.deleted", "=", 0)
      .where("e.id", "in", (eb) =>
        eb.selectFrom("PaymentInstallments").select("event_uuid").where("due_date", "<=", today),
      );

  const events = bookedWithDueInstallment()
    .select([
      "e.id as event_uuid",
      "e.event_start as event_start",
      "e.booked_at as booked_at",
      "e.tax_percent as tax_percent",
      "e.tax_amount_cents as tax_amount_cents",
      "e.sales_office_uuid as sales_office_uuid",
    ])
    .$if(!allowed, (qb) => qb.limit(0))
    .compile();

  const candidateIds = () => bookedWithDueInstallment().select("e.id");

  const lineTotals = db
    .selectFrom("EventLineItems")
    .select([
      "event_uuid",
      sql<number>`sum(coalesce(${sql.ref("quantity")}, 1) * coalesce(${sql.ref("value_cents")}, 0))`.as(
        "line_total_cents",
      ),
    ])
    .where("deleted", "=", 0)
    .where("event_uuid", "in", candidateIds())
    .groupBy("event_uuid")
    .$if(!allowed, (qb) => qb.limit(0))
    .compile();

  const installments = db
    .selectFrom("PaymentInstallments")
    .select(["id", "event_uuid", "due_date", "percentage_bps"])
    .where("event_uuid", "in", candidateIds())
    .$if(!allowed, (qb) => qb.limit(0))
    .compile();

  const payments = db
    .selectFrom("PaymentHistory")
    .select([
      "id",
      "event_uuid",
      "installment_id",
      "amount_cents",
      "currency",
      "status",
      "paid_at",
      "created_at",
      "deleted_at",
    ])
    .where("event_uuid", "in", candidateIds())
    .$if(!allowed, (qb) => qb.limit(0))
    .compile();

  return { events, lineTotals, installments, payments };
}

/** Pushes the events with an overdue deposit into `useDepositOverdueStore`, reactively. */
export function usePsDepositOverdue() {
  const roles = usePermissionsStore((s) => s.roles);
  const allowed = hasAdminOrAccountantRole(roles);
  const timezone = useTimezoneStore((s) => s.timezone);
  // Rolls over at midnight, so a Dashboard left open moves the next day's deposits into view.
  const today = useToday(timezone);
  // Not waited for: an event is priced on its office's province, then USD, until it lands.
  const { currencyByOfficeId } = useOfficeCurrencies();

  const compiled = useMemo(() => compileDepositOverdueQueries(today, allowed), [today, allowed]);

  const events = useTypedQuery(compiled.events, expect<DepositOverdueEventRow>());
  const lineTotals = useTypedQuery(compiled.lineTotals, expect<EventLineTotalRow>());
  const installments = useTypedQuery(compiled.installments, expect<ReceivableInstallmentRow>());
  const payments = useTypedQuery(compiled.payments, expect<ReceivablePaymentRow>());

  const isLoading =
    events.isLoading || lineTotals.isLoading || installments.isLoading || payments.isLoading;

  const byEventUuid = useMemo(() => {
    if (isLoading) return null;
    return buildDepositOverdueDays(
      {
        events: events.data ?? [],
        lineTotals: lineTotals.data ?? [],
        installments: installments.data ?? [],
        payments: payments.data ?? [],
      },
      today,
      (event) => pickEventCurrency(event.sales_office_uuid, currencyByOfficeId),
    );
  }, [
    isLoading,
    events.data,
    lineTotals.data,
    installments.data,
    payments.data,
    today,
    currencyByOfficeId,
  ]);

  // Every write to the store makes the grid rebuild, so write only when the answer changed.
  const prevKeyRef = useRef("");
  useEffect(() => {
    if (!byEventUuid) return;
    const key = [...byEventUuid.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([id, days]) => `${id}:${days}`)
      .join("|");
    if (key === prevKeyRef.current) return;
    prevKeyRef.current = key;
    useDepositOverdueStore.setState({ byEventUuid });
  }, [byEventUuid]);
}
