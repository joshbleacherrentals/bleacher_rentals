# Dashboard & Analytics 08: the block "Completed Repairs Cost Breakdown"

Status: **APPROVED and IMPLEMENTED 2026-12-04** (7 decisions of the user, D49 to D55; 0 open
decisions; built).
An addition to the series: one new block, the last one on the page. It replaces no rule.
Needs: [dashboard-analytics-04-data-numbers.md](dashboard-analytics-04-data-numbers.md) (the
figures and their locked types) and [dashboard-analytics-05-page.md](dashboard-analytics-05-page.md)
(the page and its tables). Branch: `q4-sprint-4-finance`.
Scope: one block under the vendor table: what it counts, what it shows, the one figure it adds to
the locked types, the words of the matrix and of the data dictionary, and the tests. Nothing else
on the page changes.

Amended by [maintenance-credit-card-fee.md](maintenance-credit-card-fee.md): the cost of a service has a
fifth amount, the credit card fee.

## 1. The request (user, 2026-12-04, translated)

On the page `/dashboard-analytics`, create one more table. I do not know what name to give it.
It will hold Labor, Parts, Tax and Freight counted from all line items. So if the app has ten
repairs and these ten repairs hold 47 line items, the table shows the sum of Labor, Parts, Tax and
Freight of those line items for the chosen year. Only completed repairs are counted.

## 2. Decisions taken by the user (2026-12-04)

- **D49, the name:** the block is called "Completed Repairs Cost Breakdown".
- **D50, which year a repair belongs to:** the year of its Repair from date (`event_start`), as
  every other figure of the page (D12). A repair that starts on 28 December and is completed on 3
  January belongs to the year of 28 December.
- **D51, the shape:** one row with four columns: Labor, Parts, Tax, Freight.
- **D52, the place:** at the very end of the page, after the vendor table.
- **D53, no total:** only the four columns. There is no column and no row with their sum.
- **D54, no counts:** the block does not say how many repairs or line items it counted. Only
  money.
- **D55, nothing to count:** when the chosen period holds no completed repair, the row is drawn
  with $0.00 in all four columns. There is no grey message.

## 3. Behaviour

**What the block shows.**

- **The heading** is "Completed Repairs Cost Breakdown" and the grey line at its right is "Line
  items of completed repairs" (the same place as the grey line of the other blocks).
- **The table** has four column headers, written in capitals like the other tables: Labor, Parts,
  Tax, Freight. Under them is one row of four amounts, right-aligned, written with cents
  (`$1,234.56`). No total row is drawn (D53).
- **Nothing else:** no counts (D54), no row label, no percent, no sorting (the tables of the page
  cannot be sorted, D41). The block has no button.

**What is counted.** A repair counts when all of these are true:

- it is live (not deleted);
- its status is Completed;
- its Repair from day is in the chosen period (D50): the chosen year, or every year for All time;
- when it is a CAD repair, a rate exists for its Repair from day (D6, D9).

For each such repair, the block adds the four amounts of its **live line items** (the services of
the Repairs page): all the Labor, all the Parts, all the Tax and all the Freight. The four sums of
the block are the sums over all counted repairs.

**Example.** Two completed USD repairs in 2026. Repair 1 has two line items: item 1 has Labor
$450.00, Parts $120.00, Tax $0.00, Freight $15.00; item 2 has Labor $200.00, Parts $80.50, Tax
$18.00, Freight $0.00. Repair 2 has one line item: Labor $300.00, Parts $1,000.00, Tax $130.00,
Freight $45.00. With 2026 chosen the block shows Labor $950.00, Parts $1,200.50, Tax $148.00,
Freight $60.00. (Three line items on two repairs, added the way "47 line items on ten repairs"
would be.)

**Money is in USD (D5, D6, D37).** A USD repair is added as it is. A CAD repair is converted whole
at the rate of its Repair from day: each of its four sums (all its Labor, all its Parts, all its
Tax, all its Freight) is converted to the nearest cent, and the converted sums are added. Example
at the rate 0.7 (an example rate): a CAD repair has item 1 with Labor C$100.05, Parts C$50.25, Tax
C$6.50, Freight C$12.35, and item 2 with Labor C$200.05, Parts C$0.00, Tax C$4.33, Freight C$0.00.
Its sums are Labor C$300.10, Parts C$50.25, Tax C$10.83, Freight C$12.35, and the block adds
$210.07, $35.18, $7.58 and $8.65. Converting item by item would give Labor $210.08, one cent
more; the page converts a repair whole (D37), so the block says $210.07.

**What is not counted.**

- A repair that is not Completed (Inbound, Triaged, Waiting repair, In repair, Confirm repair),
  even when it has line items.
- A deleted repair, and a line item that was deleted on its own.
- A completed repair with no line items: nothing is added, even when the repair has a stored
  total. The block counts line items only, and a repair's stored total has no split into Labor,
  Parts, Tax and Freight.
- A CAD repair with no rate. The amber line of D9 already says how many CAD repairs were left
  out; it counts every CAD repair of the period, not only the completed ones, and does not change.

**How it relates to the other figures.** The four amounts are not the card "Total Fleet
Maintenance Spend": the card counts every status, and for a repair with no line items it counts
the stored total. The block is the line items of the completed repairs only. The block follows
the period dropdown, as everything except Bleachers Ready and Active Open Work Orders (D11): with
a year chosen it is that year, with All time it is every year.

**The loading state is unchanged:** the grey placeholder keeps its five blocks; the new block
appears with the rest when the figures are ready.

**Narrow screens:** the table is in the same box as the other tables, at least 760 px wide, and
scrolls sideways when the screen is narrower.

**Where the data comes from.** The page reads the local database. The repairs query already reads
`status`, `event_start`, `currency` and the stored cost, and the services query already reads the
four amounts of every live service of a live repair. So there is no new query, no migration, no
sync-rule change and no change of `AppSchema.ts`.

## 4. Locked contracts (a change to §3 of spec 04)

```ts
// src/features/dashboardAnalytics/utils/analyticsTypes.ts
// A new member of AnalyticsFigures; every other member and AnalyticsInputs stay as they are.
completedRepairCosts: {
  laborCents: number;
  partsCents: number;
  taxCents: number;
  freightCents: number;
}
```

- **`buildAnalytics`** fills it from the repairs of the period that have a rate (the ones it
  already counts), keeping those whose `status` is `"completed"`. For each of them it converts
  the sum of all its services' `laborCents`, the sum of `partsCents`, of `taxCents` and of
  `freightCents` with `convertCents` at its own rate, and adds the four results to the four
  figures. A repair with no service adds 0. With no completed repair the four are 0.
  `countRepair` gets `taxUsd` and `freightUsd` next to the `laborUsd` and `partsUsd` it has.
- **`AnalyticsTable`** (`components/AnalyticsBlock.tsx`): its `total` prop becomes optional. When
  it is left out, no total row is drawn. The other four tables pass it, so they do not change.
- **`CompletedCostsTable`** (new, `components/CompletedCostsTable.tsx`):
  `({ costs }: { costs: AnalyticsFigures["completedRepairCosts"] }) => JSX.Element`. It draws an
  `AnalyticsBlock` with `id="completed-costs"` (so the test id is `completed-costs-block`), the
  title and the grey line of §3, and one `AnalyticsTable` labelled "Labor, parts, tax and freight
  of completed repairs" with the four columns and one row made with `formatUsd`.
- **`AnalyticsPageContent`** draws `CompletedCostsTable` after `VendorsTable`, as the last block.
  Its props do not change.

Component and file names beyond these are free. Changing a signature or a type above needs a
new "Approved".

## 5. Edge cases and errors

- **No completed repair in the period:** the row shows $0.00 four times (D55).
- **A completed repair with no live line items:** adds nothing.
- **A repair that is moved out of Completed (or into it) while the page is open:** the block
  follows at once; the page reads the local database reactively.
- **A repair with an unknown or empty status:** spec 04 reads it as Inbound, so it is not counted.
- **An amount that is empty in the database:** counted as 0.
- **A CAD repair older than any rate, or no rate and no internet on the first visit:** left out of
  the block, and counted in the amber line (D9), as for every other figure.
- **A year with no repair at all, or All time with no repair:** the row of zeros.
- **PowerSync offline or still syncing:** the block reads the local copy like every figure of the
  page; the page shows its grey placeholder until the local queries have answered, and the amounts
  grow as the data arrives.
- **A very large amount:** written with thousands separators; the cell wraps if it must.
- **Clerk and access:** unchanged. The page is for admin, viewer and maintainer only (spec 02),
  and the block shows the same to all three.

## 6. The permissions matrix and the data dictionary (the same commit, CLAUDE.md)

No role gains or loses anything: the page stays read only for admin, viewer and maintainer. What
changes is the words:

- **`permissionPageData.ts`**, the row "Dashboard & Analytics": the end of its description, "and
  the six vendors with the most labor and parts spend.", becomes "the six vendors with the most
  labor and parts spend; and the labor, parts, tax and freight of the completed repairs." The
  levels and the notes of the seven roles stay as they are.
- **`dataDictionary.ts`**, the rule "Repair spend (Dashboard & Analytics)": one sentence is added
  saying that the block Completed Repairs Cost Breakdown adds up `labor_cents`, `parts_cents`,
  `tax_cents` and `freight_cents` of the non-deleted `MaintenanceLineItems` of non-deleted
  `MaintenanceEvents` whose status is completed, in the year of `event_start` (every year for All
  time), in USD (a CAD repair converted whole at its `event_start` rate, and left out when it has
  no rate yet); that a completed repair with no line items adds nothing; and that repairs in any
  other status are not counted. So the four numbers differ from the Total Fleet Maintenance Spend
  card, which counts every status.

## 7. Tests (written first, red then green)

**Vitest** (`npm run test`):

- **`buildAnalytics.completed.test.ts` (new):**
  - the example of §3: two USD completed repairs give Labor 95000, Parts 120050, Tax 14800 and
    Freight 6000 cents;
  - each of the five other statuses with line items adds nothing;
  - a completed repair of another year is not in a year, and is in All time;
  - the year is the year of `eventStart`: a repair that starts 2025-12-28 is in 2025 and not in
    2026, whatever else it holds;
  - a completed repair with no service adds nothing even with a stored cost;
  - the CAD example of §3 at the rate 0.7: Labor 21007, Parts 3518, Tax 758, Freight 865 cents,
    and a USD repair alongside is added as it is (combined with the USD example: Labor 116007,
    Parts 123568, Tax 15558, Freight 6865 cents);
  - a completed CAD repair with no rate is left out, and the amber count still counts it;
  - no completed repair gives four zeros;
  - the four figures do not change when the same repairs are given in another order.
- **`AnalyticsPageContent.test.tsx`:**
  - the block sits after the vendor block, as the last block of the page;
  - the heading, the grey line, the four column headers and one row of four amounts of the page
    fixture, and no total row;
  - an empty year draws the row of four `$0.00` and no empty message;
  - All time adds every year;
  - the block has no button and no `aria-sort`, like the other tables;
  - the other four tables still draw their total rows.
- **`DashboardAnalyticsPage.test.tsx`:** the list of blocks gains `completed-costs-block`.
- **`analyticsPageFixture.ts` and `analyticsFixture.ts`:** the page fixture gets completed
  repairs with line items (one of them CAD) and one open repair with line items, so the block
  differs from the card total. Its expected cells are worked out with a script and written in the
  test, not computed by the code under test.

**Playwright** (written, not run; the report marks it SKIPPED). In
`dashboardAnalytics.admin.spec.ts`, with a DB oracle in `helpers/dashboardAnalyticsFixtures.ts`
(`expectedCompletedCostCents`, written out on purpose and not sharing the code under test):

- **S17:** in a year no real repair is in, a completed USD repair with two line items, an open
  repair with a line item, and a completed CAD repair (the API stand-in answers a fixed rate) give
  the four cells of the block exactly the oracle's numbers. The open repair adds nothing. Choosing
  All time shows at least those amounts.
- `helpers/analyticsPage.ts`: `TABLE_NAMES` gets the fifth table, and `expectWholePage` also
  expects `completed-costs-block`, so the viewer and maintainer scenarios (S11, S13) cover it.

## 8. Files

New, in `src/features/dashboardAnalytics/`:

- `components/CompletedCostsTable.tsx`
- `utils/buildAnalytics.completed.test.ts`

Changed, in `src/features/dashboardAnalytics/`:

- `utils/analyticsTypes.ts`, `utils/buildAnalytics.ts`
- `components/AnalyticsBlock.tsx`, `components/AnalyticsPageContent.tsx`
- `utils/analyticsFixture.ts`, `utils/analyticsPageFixture.ts`
- `components/AnalyticsPageContent.test.tsx`, `components/DashboardAnalyticsPage.test.tsx`
- `e2e/dashboardAnalytics.admin.spec.ts`, `e2e/helpers/analyticsPage.ts`,
  `e2e/helpers/dashboardAnalyticsFixtures.ts`

Changed elsewhere:

- `src/features/userAccess/permissionPageData.ts` and `permissionPageData.test.ts` if it pins the
  words (§6)
- `src/features/analyticsMcp/dataDictionary.ts` (§6)
- `docs/specs/`: one line in the plan §1 (after the vendor bullet), in spec 04 §3 (the new
  member of `AnalyticsFigures`) and in spec 05 §2.5 (the new block), saying that spec 08 adds it.

Counted files (tests, the spec, fixtures and the matrix do not count): 5, of which 1 is new:
`analyticsTypes.ts`, `buildAnalytics.ts`, `AnalyticsBlock.tsx`, `AnalyticsPageContent.tsx` and
`CompletedCostsTable.tsx`.

Not changed: the database, `AppSchema.ts`, the sync rules, the queries and `useAnalyticsData`, the
access rule and the sidebar, the Repairs page, the converter, the five cards, the other four
tables, the chart, the period dropdown, the notes and the loading placeholder. The canvas
`docs/design/dashboard-analytics/` is not redrawn: the block is built from the same table
component as the others.

## 9. Definition of done

- Every test of §7 written first, seen red, then green.
- `npm run tc` and `npm run test` pass; `npx prettier --check` on the touched files is clean
  (format only the touched files).
- Playwright written and not run: the report says SKIPPED. Claude does not open the page in the
  Claude browser pane (it cannot run PowerSync); the user looks at it in their own browser.
- The final report of CLAUDE.md, with the real tail of each command.
- The user's "Approved" on this spec before any code; a commit only when the user asks.
