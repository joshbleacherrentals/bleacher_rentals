# Dashboard & Analytics 06: Active Open Work Orders counts bleachers with open damage reports

Status: **APPROVED and IMPLEMENTED 2026-12-04** (4 decisions of the user, D43 to D46; 0 open
decisions; built). An amendment to the series: it replaces D17 and the card text of specs 04 and 05.
Needs: [dashboard-analytics-04-data-numbers.md](dashboard-analytics-04-data-numbers.md) (the
figures and their locked types) and [dashboard-analytics-05-page.md](dashboard-analytics-05-page.md)
(the cards). Branch: `q4-sprint-4-finance`.
Scope: one card, Active Open Work Orders: what its number counts, what its caption says, the
ninth local query it needs, the locked types it changes, the words of the matrix and of the data
dictionary, and the tests. Nothing else on the page changes.

## 1. The request (user, 2026-12-04, translated)

On the page `/dashboard-analytics`, replace the logic in Active Open Work Orders. Instead of
counting repairs, it must show how many bleachers have open damage reports. For example, 53
reports are open, but some bleachers have more than one open report, and the reports belong to 37
unique bleachers. Active Open Work Orders must show 37.

## 2. Decisions taken by the user (2026-12-04)

- **D43:** the number is about today. It does not change with the period dropdown, as Bleachers
  Ready does not (D16). The year of the report plays no part.
- **D44:** under the number the card shows how many open reports there are: "53 open reports"
  (singular "1 open report"). With none it shows "No open damage reports". The five repair
  statuses are no longer shown on this card.
- **D45:** only live bleachers are counted. A report on a bleacher that was deleted is left out
  of the number and of the caption, as a deleted bleacher is left out of Bleachers Ready (D16).
- **D46:** a report whose photos are still uploading (`photos_uploaded = 0`) is not counted. The
  Damage Reports page hides such reports by default, and the card agrees with that page.

## 3. Behaviour

**What the card shows.**

- **The value** is the number of different live bleachers that have at least one open damage
  report. A bleacher with three open reports counts once.
- **The caption** is the number of those open reports, in the words of D44. The reports of the
  caption are the reports of the value: with 53 open reports on live bleachers that belong to 37
  bleachers, the card shows "37" and "53 open reports".
- **The card name** stays "Active Open Work Orders".

**What an open report is** (the definition of `dataDictionary.ts`, plus D46): a row of
`DamageReports` with `deleted = 0`, `resolved_at` empty and `photos_uploaded = 1`. A report that a
driver marked fixed (`fixed_by_driver`) is still open until a manager resolves it. A report that a
repair holds (`maintenance_event_uuid`) is open too, until it is resolved. A report with no
bleacher is not counted.

**What does not change.**

- Bleachers Ready still comes from repairs (D16): a bleacher is not ready while it is in a live
  repair that is not Completed.
- The "Work Orders" columns of the zone and the vendor tables still count repairs.
- The CAD note and the amber "no rate" line still count repairs. The new number needs no rate,
  so a repair that has no rate does not change it.
- The canvas `docs/design/dashboard-analytics/` is not redrawn; this spec replaces its card text.

**Where the data comes from.** The page reads the local database. `DamageReports` is already in
the web sync streams of admin, viewer and maintainer (`../br_powersync/config/sync_rules.yaml`,
checked 2026-12-04), so there is no sync-rule change, no migration and no change of
`AppSchema.ts`.

## 4. Locked contracts (changes to §3 of spec 04)

- **New input type:** `AnalyticsDamageReport = { id: string; bleacherId: string }`.
- **`AnalyticsInputs` gets** `damageReports: AnalyticsDamageReport[]`: the reports that are open
  in the sense of §3 (not deleted, not resolved, photos uploaded), each with a bleacher.
- **`cards.openWorkOrders` becomes** `{ bleachers: number; reports: number }`. The field keeps its
  name because the card keeps its name. `bleachers` is the value and `reports` is the caption.
- **`OpenStatus` is removed** (nothing else uses it; `RepairStatus` stays).
- **`buildAnalytics`** counts, among `damageReports`, the ones whose `bleacherId` is in the list
  of live bleachers; `reports` is their number and `bleachers` is the number of different
  `bleacherId` among them. The `period` and the `rateFor` function are not used for it.

The ninth local query, in `db/analyticsQueries.ts`:

- **`buildAnalyticsDamageReportsQuery`** selects `dr.id` and `dr.bleacher_uuid` from
  `DamageReports as dr` where `dr.deleted = 0`, `dr.resolved_at is null` and
  `dr.photos_uploaded = 1`. Its row type is `RawAnalyticsDamageReport` (`bleacherUuid` may be
  null). `useAnalyticsData` ties it to its type with `expect<T>()`, and `isLoading` stays true
  until all nine queries have answered. A row with no bleacher is dropped by
  `buildAnalyticsInputs`.

## 5. Edge cases and errors

- **No open report:** the value is `0` and the caption is "No open damage reports".
- **One report:** "1 open report" under the value `1`.
- **Many reports on one bleacher:** the value counts the bleacher once, the caption counts every
  report.
- **A report on a deleted bleacher, or with no bleacher:** left out of both numbers.
- **A resolved, deleted or still-uploading report:** left out.
- **A year chosen in the dropdown, or All time:** the card does not move.
- **PowerSync offline or still syncing:** the card reads the local copy, as every figure of the
  page; it shows the page skeleton while a query has not answered and updates by itself when a
  report is opened or resolved on another device.
- **Clerk and access:** unchanged. The page is for admin, viewer and maintainer only (spec 02).

## 6. The permissions matrix and the data dictionary (the same commit, CLAUDE.md)

No role gains or loses anything: the page stays read only for admin, viewer and maintainer. What
changes is the words the roles read:

- **`permissionPageData.ts`**, the row "Dashboard & Analytics": the phrase "the open repairs by
  status" becomes "the bleachers that have an open damage report". The levels and notes of the
  seven roles stay as they are.
- **`dataDictionary.ts`**, the rule "Repair spend (Dashboard & Analytics)": the sentence "Open
  repairs = status not completed." says that this is what the Bleachers Ready card uses, and a
  new sentence says that the Active Open Work Orders card is the number of different live
  bleachers with at least one open damage report (`deleted = false`, `resolved_at` empty,
  `photos_uploaded` true), counted for today whatever the year, and that its caption is the number
  of those reports.
- **`dataDictionary.ts`**, the table `DamageReports`: a note for `photos_uploaded`: false while
  the photos are still uploading; the Damage Reports page and the card hide those reports.

## 7. Tests (written first, red then green)

**Vitest** (`npm run test`):

- **`buildAnalytics.cards.test.ts`:** the block "Active Open Work Orders (D15, D17)" is replaced.
  The cases: two reports on one bleacher and one on another give `{ bleachers: 2, reports: 3 }`;
  a report on a bleacher that is not in `bleachers` is left out of both; no report gives
  `{ bleachers: 0, reports: 0 }`; the year and All time and a rate function that returns nothing
  give the same number; open and completed repairs in the input change nothing.
- **`analyticsQueries.test.ts`:** the new query compiles to the table `DamageReports`, with
  `deleted = 0`, `resolved_at is null` and `photos_uploaded = 1`, and selects `id` and
  `bleacher_uuid` only.
- **`useAnalyticsData.test.ts`:** the stub answers the ninth table; `buildAnalyticsInputs` turns
  the rows into `damageReports` and drops a row with no bleacher; `isLoading` stays true while
  that table has not answered.
- **`analyticsFixture.ts` and `analyticsPageFixture.ts`:** gain `damageReports`; the page fixture
  has reports so that the card shows a number different from the number of its reports.
- **`AnalyticsPageContent.test.tsx` and `DashboardAnalyticsPage.test.tsx`:** the card shows the
  value of D43 and the caption of D44 ("N open reports", "1 open report", "No open damage
  reports"), does not move when the period changes, and does not print the five statuses.
- **`permissionPageData.test.ts`:** the expected description and its list of named blocks use the
  new phrase.
- **`dataDictionary` tests:** they still pass; the new text is checked where the file's tests
  already read the rules.

**Playwright** (written, not run; the report marks it SKIPPED). In
`dashboardAnalytics.admin.spec.ts`, with a DB oracle in `helpers/dashboardAnalyticsFixtures.ts`
because the e2e database is shared and runs in parallel:

- **S14:** a fresh live bleacher with two open reports makes the value one higher and the caption
  two higher than before; the value and the caption do not change when the period changes.
- **S15:** a resolved report, a deleted report and a report with `photos_uploaded = 0` on that
  bleacher change neither number.
- **S16:** after the two open reports are resolved, the value and the caption are back to where
  they were.

## 8. Files

Changed, in `src/features/dashboardAnalytics/`:

- `utils/analyticsTypes.ts`, `utils/buildAnalytics.ts`, `utils/analyticsFixture.ts`,
  `utils/analyticsPageFixture.ts`, `utils/buildAnalytics.cards.test.ts`
- `db/analyticsQueries.ts` and `db/analyticsQueries.test.ts`
- `hooks/useAnalyticsData.ts` and `hooks/useAnalyticsData.test.ts`
- `components/AnalyticsCards.tsx`, `components/AnalyticsPageContent.test.tsx`,
  `components/DashboardAnalyticsPage.test.tsx`
- `e2e/dashboardAnalytics.admin.spec.ts` and `e2e/helpers/dashboardAnalyticsFixtures.ts`

Changed elsewhere:

- `src/features/userAccess/permissionPageData.ts` and `permissionPageData.test.ts` (§6)
- `src/features/analyticsMcp/dataDictionary.ts` (§6)
- `docs/specs/`: one line after D17 in the plan and in specs 01 to 05, and after the card bullet
  in spec 04 §2.4 and spec 05 §2.4, saying that spec 06 replaces them.

Not changed: the database, `AppSchema.ts`, the sync rules, the access rule and the sidebar, the
Repairs page, the other four cards, the four tables and the chart.

## 9. Definition of done

- Every test of §7 written first, seen red, then green.
- `npm run tc` and `npm run test` pass; `npx prettier --check` on the touched files is clean
  (format only the touched files).
- Playwright written and not run: the report says SKIPPED. Claude does not open the page in the
  Claude browser pane (it cannot run PowerSync); the user looks at it in their own browser.
- The final report of CLAUDE.md, with the real tail of each command.
- The user's "Approved" on this spec before any code; a commit only when the user asks.
