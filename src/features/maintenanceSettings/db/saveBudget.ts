import { checkBudget, type BudgetField, type BudgetRow } from "../utils/maintenanceBudgets";
import { createBudget, updateBudget } from "./maintenanceBudgetsDb";

export type SaveBudgetResult = { ok: true } | { ok: false; field: BudgetField; message: string };

/**
 * What the window's Save does: checks the three fields, then adds the budget or rewrites the one
 * being edited. Nothing is written when a field is refused, so a repeated (year, currency) never
 * reaches the upload queue (the server would reject it with a unique violation, and the connector
 * would discard it).
 */
export async function saveBudget(params: {
  /** What the window holds, as typed. */
  values: { year: string; currency: string; amount: string };
  /** The budget being edited; null when adding a new one. */
  editingId: string | null;
  /** Every stored budget: the year and currency are compared with all of them. */
  budgets: readonly BudgetRow[];
}): Promise<SaveBudgetResult> {
  const check = checkBudget(params.values, params.budgets, params.editingId);
  if (!check.ok) return check;

  const values = { year: check.year, currency: check.currency, amountCents: check.amountCents };
  if (params.editingId) {
    await updateBudget(params.editingId, values);
  } else {
    await createBudget(values);
  }
  return { ok: true };
}
