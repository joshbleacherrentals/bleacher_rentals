import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";
import type { BudgetValues } from "../utils/maintenanceBudgets";

// Local-first: every write goes to the local PowerSync database and is uploaded from there. The
// database lets only an administrator and a maintainer add or change a budget, keeps one budget per
// (year, currency), and has no delete policy at all, so a budget is only ever added or edited
// (docs/specs/maintenance-01-database-schema.md §3, D15, D18).

/** Every budget; the table puts them in order itself. */
export function buildBudgetsQuery() {
  return db
    .selectFrom("MaintenanceBudgets")
    .select(["id as id", "year as year", "currency as currency", "amount_cents as amount_cents"])
    .compile();
}

/** Adds a budget. The values are already checked by `saveBudget`. */
export async function createBudget(values: BudgetValues): Promise<string> {
  const id = crypto.randomUUID();
  await typedExecute(
    db
      .insertInto("MaintenanceBudgets")
      .values({
        id,
        year: values.year,
        currency: values.currency,
        amount_cents: values.amountCents,
        created_at: new Date().toISOString(),
      })
      .compile(),
  );
  return id;
}

/** Rewrites the year, the currency and the amount of one budget. */
export async function updateBudget(id: string, values: BudgetValues): Promise<void> {
  await typedExecute(
    db
      .updateTable("MaintenanceBudgets")
      .set({ year: values.year, currency: values.currency, amount_cents: values.amountCents })
      .where("id", "=", id)
      .compile(),
  );
}
