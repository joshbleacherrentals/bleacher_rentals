"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createErrorToast } from "@/components/toasts/ErrorToast";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import { saveBudget } from "../db/saveBudget";
import {
  BUDGET_CURRENCIES,
  centsToAmountInput,
  DEFAULT_BUDGET_CURRENCY,
  type BudgetField,
  type BudgetRow,
} from "../utils/maintenanceBudgets";

type Props = {
  open: boolean;
  onClose: () => void;
  /** The budget being edited; null opens the window to add a new one. */
  editing: BudgetRow | null;
  /** Every stored budget: the year and currency are compared with all of them. */
  budgets: readonly BudgetRow[];
};

type FieldErrors = Partial<Record<BudgetField, string>>;

const INPUT_CLASS = "h-[40px] w-full rounded border px-3 text-sm";
const LABEL_CLASS = "mb-1 block text-sm font-medium text-gray-700";

/** The window to add a maintenance budget or edit one: a year, a currency and an amount. */
export function BudgetModal({ open, onClose, editing, budgets }: Props) {
  const [year, setYear] = useState("");
  const [currency, setCurrency] = useState<string>(DEFAULT_BUDGET_CURRENCY);
  const [amount, setAmount] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  // Every opening starts from the stored values (or empty, in USD), with no old message.
  useEffect(() => {
    if (!open) return;
    setYear(editing?.year != null ? String(editing.year) : "");
    setCurrency(editing?.currency ?? DEFAULT_BUDGET_CURRENCY);
    setAmount(centsToAmountInput(editing?.amount_cents ?? null));
    setErrors({});
  }, [open, editing]);

  const clearError = (field: BudgetField) => setErrors((e) => ({ ...e, [field]: undefined }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const result = await saveBudget({
        values: { year, currency, amount },
        editingId: editing?.id ?? null,
        budgets,
      });
      if (!result.ok) {
        setErrors({ [result.field]: result.message });
        return;
      }
      createSuccessToast([editing ? "Budget updated." : "Budget added."]);
      onClose();
    } catch (e) {
      createErrorToast(["Failed to save the budget.", String(e)]);
    } finally {
      setSaving(false);
    }
  };

  const error = (field: BudgetField) =>
    errors[field] ? (
      <p role="alert" className="mt-1 text-xs text-red-600">
        {errors[field]}
      </p>
    ) : null;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit Budget" : "Add Budget"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          <div>
            <label htmlFor="budget-year" className={LABEL_CLASS}>
              Year *
            </label>
            <input
              id="budget-year"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                clearError("year");
              }}
              placeholder={String(new Date().getFullYear())}
              autoFocus
              aria-invalid={errors.year ? true : undefined}
              className={INPUT_CLASS}
            />
            {error("year")}
          </div>

          <div>
            <label htmlFor="budget-currency" className={LABEL_CLASS}>
              Currency *
            </label>
            <select
              id="budget-currency"
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                clearError("currency");
                clearError("year");
              }}
              aria-invalid={errors.currency ? true : undefined}
              className={`${INPUT_CLASS} bg-white`}
            >
              {BUDGET_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {error("currency")}
          </div>

          <div>
            <label htmlFor="budget-amount" className={LABEL_CLASS}>
              Amount *
            </label>
            <input
              id="budget-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                clearError("amount");
              }}
              placeholder="10000.00"
              aria-invalid={errors.amount ? true : undefined}
              className={INPUT_CLASS}
            />
            {error("amount")}
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-sm border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={year.trim() === "" || amount.trim() === "" || saving}
              className="cursor-pointer rounded-sm bg-darkBlue px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-lightBlue disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : editing ? "Save Changes" : "Add Budget"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
