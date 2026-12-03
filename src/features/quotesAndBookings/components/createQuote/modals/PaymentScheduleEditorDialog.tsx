"use client";

import { useState, useMemo, useEffect } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { Currency, PaymentInstallment } from "../../../types/quoteTypes";
import { formatCurrency } from "../../../utils/formatCurrency";
import { buildDefaultPaymentSchedule } from "../../../utils/buildDefaultPaymentSchedule";
import { formatInstallmentDue } from "../../../utils/formatInstallmentDue";
import { ScheduleBlockedError } from "../../../utils/scheduleDiff";

import {
  markFirstInstallmentOnSigning,
  resolvePaymentSchedule,
  validatePaymentSchedule,
} from "../../../utils/resolvePaymentSchedule";

type DraftRow = PaymentInstallment & {
  /** Display string for the % input — kept separate so typing "33.3" doesn't jump. */
  pctDisplay: string;
};

/**
 * The due-date cell of one row. The first installment is due on signing: for most readers it has
 * no date input, only the text "On signing", or the day the database wrote when the event was
 * first booked. An admin or an accountant (`firstDateEditable`) gets a date input there too: they
 * may move that date to any date (docs/specs/payment-schedule-admin-accountant-edit.md D1, D2).
 * Every other row has a date input.
 */
export function InstallmentDateCell({
  index,
  installment,
  firstDateEditable = false,
  onChange,
}: {
  index: number;
  installment: DraftRow;
  firstDateEditable?: boolean;
  onChange: (value: string) => void;
}) {
  const input = (
    <input
      type="date"
      aria-label={`Installment ${index + 1} due date`}
      value={installment.dueDate}
      onChange={(e) => onChange(e.target.value)}
      className="rounded border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-greenAccent flex-1"
    />
  );

  if (installment.dueOnSigning) {
    if (firstDateEditable) {
      return (
        <div className="flex-1 min-w-0 flex flex-col">
          {input}
          {!installment.dueDate && (
            <span className="block px-1 pt-0.5 text-xs text-gray-400">
              On signing until the quote is booked
            </span>
          )}
        </div>
      );
    }
    return (
      <div className="flex-1 min-w-0 px-2 py-1.5 text-sm">
        <span className="font-medium text-gray-700">
          {formatInstallmentDue(installment.dueDate)}
        </span>
        {installment.dueDate && (
          <span className="block text-xs text-gray-400">Set when the quote was first booked</span>
        )}
      </div>
    );
  }
  return input;
}

/** The first installment is never removed, and a schedule keeps at least one row. */
export function canRemoveInstallment(draft: readonly DraftRow[], installment: DraftRow): boolean {
  return draft.length > 1 && !installment.dueOnSigning;
}

/**
 * The draft after a date was typed in one row. The date of the installment due on signing changes
 * only when the caller may move it; a cleared field stays in the draft, and the save never writes
 * an empty date.
 */
export function changeInstallmentDate(
  draft: readonly DraftRow[],
  id: string,
  value: string,
  firstDateEditable: boolean,
): DraftRow[] {
  return draft.map((i) =>
    i.id === id && (!i.dueOnSigning || firstDateEditable) ? { ...i, dueDate: value } : i,
  );
}

/**
 * The Edit Payment Schedule window: the rows, Add Installment, Split Evenly, the remaining
 * percentage and the validation. It knows nothing about where the rows live: the quote form hands
 * it the create-quote store's rows and keeps what Save returns in that store, and the Billing tab
 * hands it the stored rows and writes what Save returns at once.
 */
export function PaymentScheduleEditorDialog({
  open,
  onClose,
  installments,
  totalCents,
  currency,
  eventStart,
  firstDateEditable,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  /** The rows the window opens with; empty seeds the default schedule. */
  installments: PaymentInstallment[];
  totalCents: number;
  currency: Currency;
  /** Start of the event, for the default schedule's second date. */
  eventStart: string | null | undefined;
  /** An admin or an accountant: the first row has a date field. */
  firstDateEditable: boolean;
  /**
   * What Save does with the rows. The window closes when it returns; if it throws, the window stays
   * open with the draft: a refused removal shows its message here, any other error is a toast.
   */
  onSave: (rows: PaymentInstallment[]) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState<DraftRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Initialize only when opened. Price changes recalculate amounts, never reset edits.
  useEffect(() => {
    if (!open) return;
    const seed = !installments.length
      ? buildDefaultPaymentSchedule(eventStart)
      : installments[0].dueOnSigning
        ? installments
        : markFirstInstallmentOnSigning(installments);
    setDraft(seed.map((i) => ({ ...i, pctDisplay: String(i.percentageBps / 100) })));
    setSaveError(null);
  }, [open]);

  const remaining =
    10000 -
    draft.reduce((sum, i) => sum + (Number.isFinite(i.percentageBps) ? i.percentageBps : 0), 0);
  const isBalanced = remaining === 0;
  // An empty draft is only the instant before the editor seeds its rows; it is not an error.
  const validationError = draft.length ? validatePaymentSchedule(draft) : null;
  const hasMissingDates = draft.some((i) => !i.dueOnSigning && !i.dueDate);
  const canSave = draft.length > 0 && !validationError && !saving;
  const resolved = useMemo(
    () =>
      resolvePaymentSchedule(
        draft.map((i) => ({
          ...i,
          percentageBps:
            Number.isSafeInteger(i.percentageBps) && i.percentageBps >= 0 ? i.percentageBps : 0,
        })),
        Math.max(0, Math.round(totalCents)),
      ),
    [draft, totalCents],
  );

  const handleAdd = () => {
    const share = Math.max(remaining, 0);
    setDraft((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        dueDate: "",
        dueOnSigning: false,
        percentageBps: share,
        pctDisplay: String(share / 100),
      },
    ]);
  };

  const handleRemove = (id: string) => {
    setDraft((prev) => prev.filter((i) => i.id !== id || !canRemoveInstallment(prev, i)));
  };

  const handleDateChange = (id: string, value: string) => {
    // The installment due on signing is dated by the database when the event is first booked,
    // unless an admin or an accountant moves that date.
    setDraft((prev) => changeInstallmentDate(prev, id, value, firstDateEditable));
  };

  const handlePctChange = (id: string, raw: string) => {
    const share = /^\d+(\.\d{0,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : NaN;
    setDraft((prev) =>
      prev.map((i) => (i.id === id ? { ...i, pctDisplay: raw, percentageBps: share } : i)),
    );
  };

  const handleSplitEvenly = () => {
    if (!draft.length) return;
    const per = Math.floor(10000 / draft.length);
    setDraft((prev) =>
      prev.map((i, index) => {
        const share = per + (index === prev.length - 1 ? 10000 - per * prev.length : 0);
        return { ...i, percentageBps: share, pctDisplay: String(share / 100) };
      }),
    );
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(draft.map(({ pctDisplay, ...rest }) => rest));
      onClose();
    } catch (error) {
      const message = (error as Error).message || "Could not save the payment schedule.";
      if (error instanceof ScheduleBlockedError) setSaveError(message);
      else createErrorToastNoThrow([message]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit Payment Schedule</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Total reference */}
          <div className="flex justify-between text-sm bg-gray-50 rounded px-3 py-2">
            <span className="text-gray-500">Quote Total</span>
            <span className="font-bold">{formatCurrency(totalCents / 100, currency)}</span>
          </div>

          {/* Column headers */}
          <div className="flex items-center gap-2 text-xs font-medium text-gray-400 uppercase tracking-wide px-1">
            <span className="w-5 shrink-0" />
            <span className="flex-1">Due Date</span>
            <span className="w-24 text-right">%</span>
            <span className="w-28 text-right">Amount</span>
            <span className="w-6" />
          </div>

          {/* Installment rows */}
          <div className="space-y-2">
            {draft.map((inst, idx) => (
              <div key={inst.id} className="flex items-center gap-2">
                <span className="text-xs text-gray-400 w-5 shrink-0">#{idx + 1}</span>

                {/* Date */}
                <InstallmentDateCell
                  index={idx}
                  installment={inst}
                  firstDateEditable={firstDateEditable}
                  onChange={(value) => handleDateChange(inst.id, value)}
                />

                {/* Percentage */}
                <div className="relative w-24">
                  <input
                    type="number"
                    aria-label={`Installment ${idx + 1} percentage`}
                    value={inst.pctDisplay}
                    onChange={(e) => handlePctChange(inst.id, e.target.value)}
                    min="0"
                    max="100"
                    step="0.01"
                    className="w-full rounded border border-gray-300 pl-2 pr-6 py-1.5 text-sm text-right focus:outline-none focus:ring-1 focus:ring-greenAccent"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">
                    %
                  </span>
                </div>

                <output
                  className="w-28 text-right text-sm"
                  aria-label={`Installment ${idx + 1} amount`}
                >
                  {formatCurrency((resolved[idx]?.amountCents ?? 0) / 100, currency)}
                </output>

                {/* Delete */}
                <button
                  type="button"
                  aria-label={`Remove installment ${idx + 1}`}
                  onClick={() => handleRemove(inst.id)}
                  disabled={!canRemoveInstallment(draft, inst)}
                  className="p-1 text-gray-400 hover:text-red-500 transition disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Actions row */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAdd}
              className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 transition cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add Installment
            </button>
            <span className="text-gray-300">|</span>
            <button
              type="button"
              onClick={handleSplitEvenly}
              disabled={draft.length === 0}
              className="text-xs text-blue-600 hover:text-blue-800 transition cursor-pointer disabled:opacity-30"
            >
              Split Evenly
            </button>
          </div>

          {/* Remaining balance */}
          <div
            className={`flex justify-between text-sm rounded px-3 py-2 ${
              isBalanced ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
            }`}
          >
            <span>Remaining percentage</span>
            <span className="font-semibold">{remaining / 100}%</span>
          </div>
        </div>

        {(validationError || saveError) && (
          <p role="alert" className="text-sm text-red-700">
            {saveError ?? validationError}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!canSave}>
            {saving
              ? "Saving..."
              : hasMissingDates
                ? "All due dates are required"
                : isBalanced
                  ? "Save Schedule"
                  : "Percentages must total 100%"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
