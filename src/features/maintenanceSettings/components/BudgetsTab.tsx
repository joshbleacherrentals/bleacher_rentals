"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useBudgets } from "../hooks/useBudgets";
import { formatBudgetAmount, type BudgetRow } from "../utils/maintenanceBudgets";
import { BudgetModal } from "./BudgetModal";

/**
 * The Budget tab of Maintenance Settings: the yearly maintenance budget that Dashboard & Analytics
 * compares the spend with. An administrator and a maintainer add and edit them; a budget is never
 * deleted. There is at most one per year and currency, and the window refuses a second one.
 */
export function BudgetsTab() {
  const { budgets, isLoading } = useBudgets();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetRow | null>(null);

  const openAdd = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (budget: BudgetRow) => {
    setEditing(budget);
    setModalOpen(true);
  };

  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-sm text-gray-500">
          The yearly budget that Dashboard &amp; Analytics compares the spend with. One budget per
          year and currency. A year with both a USD and a CAD budget is shown as one, adding the CAD
          one at 1 USD = 1.37 CAD.
        </p>
        <PrimaryButton type="button" onClick={openAdd} className="shrink-0">
          + Add Budget
        </PrimaryButton>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <p className="text-gray-500">Loading budgets...</p>
        </div>
      ) : budgets.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <p className="text-gray-400">No budgets yet.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                  Year
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                  Currency
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                  Amount
                </th>
                <th className="w-32 px-4 py-3 text-right text-xs font-medium uppercase text-gray-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {budgets.map((budget) => (
                <tr key={budget.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium">{budget.year}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                      {budget.currency}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm tabular-nums">
                    {formatBudgetAmount(budget.amount_cents)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(budget)}
                        aria-label={`Edit ${budget.year} ${budget.currency} budget`}
                        title="Edit"
                        className="cursor-pointer text-gray-400 transition hover:text-darkBlue"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <BudgetModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editing={editing}
        budgets={budgets}
      />
    </section>
  );
}
