import type { LineItemCategory } from "@/features/quotesAndBookings/types/quoteTypes";

/**
 * The row `inferCategory` reads. It lives here, with the function, so a pure module can sort a
 * line without importing `fetchLineItems.ts`, which imports the database provider.
 */
export type CategorisableLineRow = {
  id: string;
  header: string | null;
  bleacher_type_uuid: string | null;
  quantity: number | null;
  value_cents: number | null;
};

/**
 * A line is a bleacher line when it has a type, a discount when it has none and is negative, and a
 * custom service otherwise. Moved unchanged from `quotesAndBookings/db/fetchLineItems.ts`, which
 * re-exports it (docs/specs/accountant-roi-02-revenue.md §2.2).
 */
export function inferCategory(row: CategorisableLineRow): LineItemCategory {
  if (row.bleacher_type_uuid) return "bleachers";
  const cents = row.value_cents ?? 0;
  if (cents < 0) return "discounts";
  return "custom_service";
}
