import { validatePaymentSchedule } from "../utils/resolvePaymentSchedule";
import { db } from "@/components/providers/SystemProvider";
import type { CompiledQuery } from "kysely";
import { typedExecuteBatch, typedGetAll, expect } from "@/lib/powersync/typedQuery";
import { PaymentInstallment } from "../types/quoteTypes";
import { Currency } from "../types/quoteTypes";
import {
  diffSchedule,
  describeBlockedRemovals,
  ScheduleBlockedError,
  type ExistingInstallment,
  type ScheduleDiff,
} from "../utils/scheduleDiff";
import { buildFirstDateRows, buildScheduleRows } from "../utils/scheduleLog";
import { eventLogInsert } from "./eventLogInsert";

type StoredInstallmentRow = {
  id: string;
  due_date: string | null;
  percentage_bps: number | null;
  currency: string | null;
  due_on_signing: number | null;
};

type StoredPaymentRow = {
  installment_id: string | null;
  amount_cents: number | null;
  status: string | null;
};

async function loadExisting(eventUuid: string): Promise<ExistingInstallment[]> {
  const rows = await typedGetAll(
    db
      .selectFrom("PaymentInstallments")
      .select(["id", "due_date", "percentage_bps", "currency", "due_on_signing"])
      .where("event_uuid", "=", eventUuid)
      .compile(),
    expect<StoredInstallmentRow>(),
  );

  return rows.map((r) => ({
    id: r.id,
    dueDate: r.due_date ?? "",
    percentageBps: r.percentage_bps ?? 0,
    currency: r.currency,
    dueOnSigning: !!r.due_on_signing,
  }));
}

export type ScheduleSaveOptions = {
  /**
   * The caller is an admin or an accountant and may move the date of the installment due on
   * signing. Without it that date is the database's alone and is never written
   * (docs/specs/payment-schedule-admin-accountant-edit.md §3.3).
   */
  firstDateEditable?: boolean;
  /**
   * Write the Log rows of the change in the same transaction as the schedule: `first-date` is the
   * one row of a moved first date (the edit page), `all` adds a row for every installment added,
   * removed or changed (the Billing window).
   */
  log?: { changedByUserUuid: string | null; rows: "first-date" | "all" };
};

/** The writes of a diff, as statements for one transaction: deletes, updates, then inserts. */
function scheduleStatements(
  eventUuid: string,
  diff: ScheduleDiff,
  existing: readonly ExistingInstallment[],
  currency: Currency,
  firstDateEditable: boolean,
): CompiledQuery<unknown>[] {
  const before = new Map(existing.map((row) => [row.id, row]));
  const statements: CompiledQuery<unknown>[] = [];

  if (diff.toDelete.length > 0) {
    statements.push(
      db.deleteFrom("PaymentInstallments").where("id", "in", diff.toDelete).compile(),
    );
  }

  for (const inst of diff.toUpdate) {
    // The date of the installment due on signing is the database's to write, unless an admin or an
    // accountant moved it to a date.
    const writeDate =
      !inst.dueOnSigning ||
      (firstDateEditable && !!inst.dueDate && inst.dueDate !== before.get(inst.id)?.dueDate);
    statements.push(
      db
        .updateTable("PaymentInstallments")
        .set({
          ...(writeDate ? { due_date: inst.dueDate || null } : {}),
          percentage_bps: inst.percentageBps,
          currency: currency,
          due_on_signing: inst.dueOnSigning ? 1 : 0,
        })
        .where("id", "=", inst.id)
        .compile(),
    );
  }

  for (const inst of diff.toInsert) {
    statements.push(
      db
        .insertInto("PaymentInstallments")
        .values({
          id: inst.id,
          event_uuid: eventUuid,
          due_date: inst.dueDate || null,
          percentage_bps: inst.percentageBps,
          currency: currency,
          due_on_signing: inst.dueOnSigning ? 1 : 0,
          created_at: new Date().toISOString(),
        })
        .compile(),
    );
  }

  return statements;
}

/**
 * Sync payment installments for an event via PowerSync.
 *
 * A save writes only what actually changed, in ONE transaction together with its Log rows (when
 * the caller asks for them): the upload connector discards a whole transaction it is refused, so a
 * schedule can never be left without its Log row, or the reverse. It used to delete every
 * installment and re-insert the set, which broke the payments pointing at those rows. Removing an
 * installment that has money against it is refused outright — see
 * docs/specs/payment-accounting-truth.md §4.
 *
 * @throws {ScheduleBlockedError} when a removal would orphan recorded money.
 *   The message is written for the person saving the quote and shown as-is.
 */
export async function syncPaymentInstallments(
  eventUuid: string,
  installments: PaymentInstallment[],
  currency: Currency,
  options: ScheduleSaveOptions = {},
): Promise<void> {
  const firstDateEditable = !!options.firstDateEditable;
  const error = validatePaymentSchedule(installments);
  if (error) throw new Error(error);
  const existing = await loadExisting(eventUuid);
  const diff = diffSchedule(existing, installments, currency, { firstDateEditable });

  if (diff.toDelete.length > 0) {
    const payments = await typedGetAll(
      db
        .selectFrom("PaymentHistory")
        .select(["installment_id", "amount_cents", "status"])
        .where("event_uuid", "=", eventUuid)
        .compile(),
      expect<StoredPaymentRow>(),
    );

    // Refuse here rather than letting the database refuse on upload, where a
    // rejected write stalls the PowerSync queue instead of reaching anyone.
    const blocked = describeBlockedRemovals(
      diff.toDelete,
      existing,
      payments.map((p) => ({
        installmentId: p.installment_id,
        amountCents: p.amount_cents ?? 0,
        status: p.status ?? "",
      })),
      currency,
    );
    if (blocked) throw new ScheduleBlockedError(blocked);
  }

  const statements = scheduleStatements(eventUuid, diff, existing, currency, firstDateEditable);
  if (statements.length === 0) return;

  if (options.log) {
    const input = {
      eventId: eventUuid,
      changedByUserUuid: options.log.changedByUserUuid,
      existing,
      diff,
      firstDateEditable,
    };
    const rows = [
      ...buildFirstDateRows(input),
      ...(options.log.rows === "all" ? buildScheduleRows(input) : []),
    ];
    statements.push(...rows.map(eventLogInsert));
  }

  await typedExecuteBatch(statements);
}

type InstallmentRow = {
  id: string;
  due_date: string | null;
  percentage_bps: number | null;
  due_on_signing: number | null;
};

/**
 * Fetch payment installments for an event (one-time, non-reactive read).
 */
export async function fetchPaymentInstallments(eventUuid: string): Promise<PaymentInstallment[]> {
  const compiled = db
    .selectFrom("PaymentInstallments")
    .select(["id", "due_date", "percentage_bps", "due_on_signing"])
    .where("event_uuid", "=", eventUuid)
    .orderBy("due_on_signing", "desc")
    .orderBy("due_date", "asc")
    .compile();

  const rows = await typedGetAll(compiled, expect<InstallmentRow>());

  return rows.map((r) => ({
    id: r.id,
    dueDate: r.due_date ?? "",
    percentageBps: r.percentage_bps ?? 0,
    dueOnSigning: !!r.due_on_signing,
  }));
}
