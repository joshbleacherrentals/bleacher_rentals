import { AnalyticsBlock, AnalyticsTable, type TableColumn } from "./AnalyticsBlock";
import { formatUsd } from "../utils/analyticsFormat";
import type { AnalyticsFigures } from "../utils/analyticsTypes";

// docs/specs/dashboard-analytics-08-completed-repairs-cost-breakdown.md §3 (D49 to D55). One row
// of five amounts: Labor, Parts, Tax, Freight and Credit Card Fee of the live line items of the Completed repairs of
// the period. No total row, no counts, and no empty message: with nothing to count the row is zeros.

const COLUMNS: TableColumn[] = [
  { header: "Labor", align: "right" },
  { header: "Parts", align: "right" },
  { header: "Tax", align: "right" },
  { header: "Freight", align: "right" },
  { header: "Credit Card Fee", align: "right" },
];

export function CompletedCostsTable({
  costs,
}: {
  costs: AnalyticsFigures["completedRepairCosts"];
}) {
  return (
    <AnalyticsBlock
      id="completed-costs"
      title="Completed Repairs Cost Breakdown"
      note="Line items of completed repairs"
    >
      <AnalyticsTable
        label="Labor, parts, tax, freight and credit card fee of completed repairs"
        columns={COLUMNS}
        grid="grid-cols-[repeat(5,minmax(0,1fr))]"
        rows={[
          [
            formatUsd(costs.laborCents),
            formatUsd(costs.partsCents),
            formatUsd(costs.taxCents),
            formatUsd(costs.freightCents),
            formatUsd(costs.creditCardFeeCents),
          ],
        ]}
      />
    </AnalyticsBlock>
  );
}
