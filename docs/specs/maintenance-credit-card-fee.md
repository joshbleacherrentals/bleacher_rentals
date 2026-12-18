# Maintenance: Credit Card Fee on a repair service

Status: **APPROVED and IMPLEMENTED 2026-12-17, uncommitted** (5 decisions of the user, D1 to D5;
0 open decisions). What differs from the text below is in section 11.
One logic: a fifth amount on a repair service, counted wherever the cost of a repair is counted.
Precedent for the file list: commit `bccae98c` (the `welding` column of the same table).
Branch: `q4-sprint6-backlog`.

## 1. The request (user, 2026-12-17, translated)

To the Maintenance Line Item cost, add a new item, Credit Card Fee. So the table gets a new
column `credit_card_fee_cents`. Add this item to the Service window. Add it to the calculations
of the Cost of a repair and to the other calculations, such as ROI.

## 2. Decisions taken by the user (2026-12-17)

- **D1, the column:** `credit_card_fee_cents integer not null default 0`, like the other four
  amounts. Existing services get 0; an empty field in the form is saved as 0.
- **D2, the field in the form:** it stands after Freight and before Total. Its label is
  "Credit Card Fee".
- **D3, what the user types:** an amount only, like the other fields. There is no percent
  switch. The database holds only the amount.
- **D4, where it is shown on its own:** the Service window and the service rows (the list of
  services in an expanded repair and in the repair window, with their Total row), the Repairs
  table, and the Completed Repairs Cost Breakdown block of the Dashboard & Analytics page.
  Everywhere else the amount is only part of a sum (the total of a service, the cost of a
  repair, ROI, the other Dashboard & Analytics figures).
- **D5, Welding Spend:** the card and its Show statistics table count the whole total of a
  service marked Welding, so the fee is part of it.

## 3. Facts checked in the code (2026-12-17)

**F1, tax is not computed.** In the Service form Tax is an amount typed by the user
(`taxText`, a `MoneyField`); nothing is worked out from it. So the fee is a separate amount and
it is in no tax. Nothing in the code needs to change for this.

**F2, who sees and who edits.** The policies on `MaintenanceLineItems` (`rbac_select`,
`rbac_insert`, `rbac_update`, `rbac_delete`) are per table, so the fifth amount has the same
readers and writers as the other four: an administrator and a maintainer add and edit a
service, a viewer reads it, and the sync rules give each role the same rows. The matrix
`permissionPageData.ts` does not change, because no role gains or loses anything.

**F3, sync rules.** `../br_powersync/config/sync_rules.yaml` selects `"MaintenanceLineItems".*`
for every role (checked: no explicit column list for this table). Checked, not changed.

**F4, existing data.** Every existing service gets 0, so no existing sum changes: the stored
`MaintenanceEvents.cost_cents`, the ROI costs, the Dashboard & Analytics figures, the Welding
Spend card and the driver scorecard total `maintenance_cost_per_year` all stay as they are. The
migration therefore needs no backfill and no recomputing of `cost_cents`.

**F5, the formula lives in five places.** All five change; they are listed in section 5 so a
test catches a place that is forgotten.

- The SQL trigger function `maintenance_line_items_sync_cost`, which keeps
  `MaintenanceEvents.cost_cents` equal to the sum of the lines.
- `serviceFormCents` and `sumsOf` in `repairs/utils/serviceForm.ts` (the draft of the window).
- The service row in `repairs/utils/repairRows.ts` (`totalCents` of a service).
- `serviceCents` in `dashboardAnalytics/utils/buildAnalytics.ts`.
- `repairCosts` in `accountantRoi/utils/repairCosts.ts`.

## 4. Design

### 4.1 One formula on the TypeScript side

A new pure function in `src/features/repairs/utils/serviceCost.ts`:

```ts
export type ServiceAmounts = {
  laborCents: number | null;
  partsCents: number | null;
  taxCents: number | null;
  freightCents: number | null;
  creditCardFeeCents: number | null;
};

/** labor + parts + tax + freight + credit card fee; an empty amount is 0. */
export function serviceCostCents(amounts: ServiceAmounts): number;
```

`serviceFormCents`, the row builder of `repairRows.ts`, `buildAnalytics.ts` and `repairCosts.ts`
all call it, so the sum is written once in TypeScript. `repairCosts.ts` reads snake_case rows
(`credit_card_fee_cents`) and maps them to this shape before calling it. The SQL function keeps
its own copy; the test of section 6 keeps the two equal.

### 4.2 Database (one migration, not yet pushed)

File: `supabase/migrations/20261217130000_maintenance_line_items_credit_card_fee.sql`.

- A new column on `MaintenanceLineItems`, named `credit_card_fee_cents`, type `integer`, `not null`,
  `default 0` (added with `add column if not exists`), with its own check that the amount is not negative (the other
  four amounts have one, `MaintenanceLineItems_amounts_check`).
- `create or replace function public.maintenance_line_items_sync_cost()` with the fifth term in
  the sum. The trigger itself is not recreated.
- The sync rules are unchanged (F3).

If the migration is edited after a local apply, the local database needs `npx supabase db reset`
(one migration per feature while it is unpushed).

### 4.3 Types and the local schema

- `database.types.ts`: only the lines of the new column (Row, Insert, Update of
  `MaintenanceLineItems`), after `npm run gtl` on a freshly reset local database and a check of
  `git diff database.types.ts`.
- `src/lib/powersync/AppSchema.ts`: `credit_card_fee_cents: column.integer` in
  `MaintenanceLineItemsCols`.

### 4.4 The repair services (screens and writes)

- **Form values** (`serviceForm.ts`): `creditCardFeeText` in `ServiceFormValues`, in the list of
  compared fields, in `emptyServiceForm` (""), in `serviceFormFromRow`. `ServiceFormCents` gets
  `creditCardFeeCents`; `totalCents` is `serviceCostCents` of the five.
- **Sums of a draft** (`sumsOf`): `creditCardFeeCents` is the sum over the services, and the
  total adds it.
- **Rows** (`repairRows.ts`): `RepairService.creditCardFeeCents`, and the sum of a repair
  `RepairListRow.creditCardFeeCents` (null when the repair has no visible service, as the other
  four). `totalCents` of a repair stays the stored `cost_cents`.
- **Query** (`repairListQueries.ts`): `li.credit_card_fee_cents as creditCardFeeCents`.
- **Writes** (`serviceWrite.ts`): the insert writes `credit_card_fee_cents`; the update writes
  it only when `creditCardFeeText` changed (the changed-fields rule of D155). It never writes
  `cost_cents`.
- **Form** (`ServiceForm.tsx`): one more `MoneyField`, id `service-credit-card-fee`, label
  "Credit Card Fee", after Freight; the Total line follows it.
- **Service window** (`ServiceWindow.tsx`): one more entry in the list of amounts, after
  Freight.
- **Service rows** (`RepairServices.tsx`): a column "Credit Card Fee" between Freight and
  Total, in the list of an expanded row and in the repair window, and in the Total row; the two
  grids get one more track.
- **Repairs table** (`RepairsTable.tsx`, `repairSort.ts`): a column "Credit Card Fee" between
  Freight and Total, sortable like Freight (largest first).
- **Fixtures** (`repairRowFixture.ts`, `e2e/helpers/repairsFixtures.ts`): the new field, 0.
- **Link write** (`repairLinkWrite.ts`): only its test mentions the amounts; checked, and it
  changes only if the test builds a full service row.

### 4.5 ROI (Accountant page)

`useRoiCostData.ts` selects `credit_card_fee_cents` in `buildRoiRepairLinesQuery`;
`RoiRepairLineRow` gets the field; `repairCosts` returns `serviceCostCents`. The conversion is
unchanged, because the cost already goes through `toShownCents` with the currency of its repair,
like `freight_cents`. `RoiBreakdownModal` shows one row per repair with its total, so it needs
no new column; its total follows.

### 4.6 Dashboard & Analytics

- `analyticsQueries.ts` and `useAnalyticsData.ts` read the column (null is 0);
  `AnalyticsService.creditCardFeeCents`.
- `buildAnalytics.ts`: `serviceCents` is `serviceCostCents`. Everything built on it (the repair
  total of a service-backed repair, the zone, model and vendor tables, Welding Spend and its
  Show statistics, the reconciliation between blocks) takes the fifth amount without a change
  of its own (D5).
- `CountedRepair` gets `creditCardFeeUsd`, converted whole with the repair's rate like the other
  four. `completedRepairCosts` gets `creditCardFeeCents`.
- `CompletedCostsTable.tsx`: a fifth column "Credit Card Fee" after Freight, in the row of the
  block, with the grid `repeat(5, ...)` and the label "Labor, parts, tax, freight and credit
  card fee of completed repairs". The block still has no total (D53 of
  dashboard-analytics-08).
- `analyticsFixture.ts`, `analyticsPageFixture.ts`, `e2e/helpers/dashboardAnalyticsFixtures.ts`:
  the new field, 0.

### 4.7 Words (data dictionary and permissions)

- `analyticsMcp/dataDictionary.ts`: a note for `MaintenanceLineItems.credit_card_fee_cents`;
  the rule of `MaintenanceEvents` (cost_cents = labor + parts + tax + freight + credit card
  fee, kept by a trigger); the ROI rule, "(2) Repairs", gets the fifth term; the Dashboard &
  Analytics rule gets it in Welding Spend, in its Show statistics sums and in the Completed
  Repairs Cost Breakdown (five numbers). The line "Repair lines: ... with labor, parts, tax and
  freight cents" is updated. The snapshot
  `__snapshots__/dataDictionary.columns.txt` is accepted with
  `npx vitest run src/features/analyticsMcp/dataDictionary.columns.test.ts -u`.
- `permissionPageData.ts`: unchanged (F2).

### 4.8 Older specs

`maintenance-01-database-schema.md`, `repairs-09b1-services.md`,
`accountant-roi-03-costs.md` (R9, E9), `dashboard-analytics-04-data-numbers.md` and
`dashboard-analytics-08-completed-repairs-cost-breakdown.md` describe the four-amount formula as
it was when they were approved. Each gets one line under its status: "Amended by
maintenance-credit-card-fee.md: the cost of a service has a fifth amount, the credit card fee."
Their own text is not rewritten.

## 5. Where the cost is counted, and what the test of each place proves

- **The trigger** (SQL test, `supabase/tests/maintenance_schema.test.sql`): lines with a fee
  give the invoice total with the fee, a soft-deleted line leaves the sum, a negative fee is
  refused, an invoice with no lines keeps its own `cost_cents`.
- **`serviceCost.test.ts`:** the sum of five, a null amount is 0.
- **`serviceForm.test.ts`:** the empty form has the field; a stored row fills it as "1,260.00";
  `serviceFormCents` and `sumsOf` include the fee; a change of only the fee is a changed field.
- **`serviceWrite.test.ts`:** the insert has the column; the update has it only when the field
  changed; `cost_cents` is never written.
- **`ServiceForm.test.tsx`, `ServiceWindow.test.tsx`:** the field after Freight, the Total line
  follows the typed fee, the view mode shows the amount.
- **`RepairServices.test.tsx`, `RepairsTable.test.tsx`, `repairSort.test.ts`:** the column, its
  cells, the Total row, the sort order.
- **`repairRows.test.ts`, `repairListQueries.test.ts`:** the service total and the repair sum
  include the fee; the query selects it (run on SQLite).
- **`repairCosts.test.ts`:** E1 below; a null fee is 0.
- **`useRoiCostData.test.tsx`:** the query selects the column. **`roiBreakdown.test.ts`,
  `RoiBreakdownModal.test.tsx`:** a repair row and the total include the fee.
- **`buildAnalytics.*.test.ts`:** cards, completed block, welding, vendors and above all
  reconciliation: the sums of the blocks still agree with the fee in the data.
- **`CompletedCostsTable` test and `useAnalyticsData.test.ts`:** five columns; the hook maps
  the column.
- **`dataDictionary.columns.test.ts`:** the snapshot lists the column.

## 6. Worked examples (computed with a tool on 2026-12-17; they are the first tests)

- **E1 (cost of a service).** Labor 10,000, parts 8,000, tax 1,300, freight 700 and fee 580
  cents cost 20,580 cents; with fee 0 or empty they cost 20,000, as before (E9 of
  accountant-roi-03-costs).
- **E2 (the trigger).** One line of 1,000 + 2,000 + 300 + 100 + a fee of 250, and one line of
  labor 50: the invoice is 3,700. The second line soft-deleted: 3,650.
- **E3 (Welding Spend).** A welding service of E1 adds 20,580 cents, not 20,000.
- **E4 (CAD).** A CAD repair with the service of E1 counts 20,580 cents CAD in ROI and is
  converted whole, with the rate of its day, in Dashboard & Analytics, as any other repair.

## 7. Edge cases and errors

- **Empty or invalid text** in the field is 0, as in the other fields (`amountTextToCents`).
- **Negative amount:** the form does not take a minus sign (`MoneyField`); the database check
  refuses it.
- **Offline:** the write goes through PowerSync like the other amounts. The stored
  `cost_cents` of the repair is set by the server's trigger when the write syncs, so the
  repair's total on this device lags until then, as it does today for the other four amounts;
  the Edit window shows the draft's sum meanwhile.
- **App before migration:** a device that syncs before the migration is applied has the column
  empty (null is 0), so nothing breaks. The migration is deployed first.
- **Auth errors:** none new; the write is under the same session and the same RLS.

## 8. E2E (Playwright)

Not run (the user asked not to run it locally). The fixtures are updated; a scenario is added
to the repairs spec: an administrator adds a service with a fee, and the Total of the form, the
service row and the repair total show it.

## 9. Deployment

- The migration, first. `../br_powersync` is not changed (F3).
- Then the app.

## 10. Not in this spec

- A percent input or a fee worked out from the other amounts (D3).
- A fee on anything other than a repair service.
- A permission different from the other cost amounts (F2).

## 11. What differs from the text above (found while building)

- **The vendor table does not change.** Section 4.6 said the zone, model and vendor tables take the
  fifth amount. The vendor table adds only Labor and Parts of each vendor (it leaves tax and
  freight out), so the fee is left out of it as well, with no code change. The zone and model
  tables and the category table use the total of the service and do take the fee.
- **Widths.** The new column is 124 px wide in the Repairs table, the expanded row and the repair
  window. The window's table now needs 1188 px (`WINDOW_MIN_WIDTH`), so the repair window is 1280
  px wide (`REPAIR_WINDOW_WIDTH`, it was 1152).
- **Sorting.** The sort key of the new column is `credit-card-fee`.
- **Types.** `database.types.ts` was edited by hand (three lines), not generated: a reset of the
  local database to run `gtl` would have erased the local data.
- **E2E.** Not run. The fixtures and the table, window and services scenarios check the fee
  column; no scenario types a fee into the form.
- **SQL test.** `T4g` of `supabase/tests/maintenance_schema.test.sql` (E2, the default 0 and the
  refused negative fee). It failed without the migration and passes with it.
