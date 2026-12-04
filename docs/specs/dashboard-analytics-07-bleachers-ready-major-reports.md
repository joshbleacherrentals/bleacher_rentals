# Dashboard & Analytics 07: Bleachers Ready counts bleachers with no open major damage report

Status: **APPROVED and IMPLEMENTED 2026-12-04** (2 decisions of the user, D47 and D48; 0 open
decisions; built).
An amendment to the series: it replaces D16 and the Bleachers Ready rule of specs 04 and 05.
Needs: [dashboard-analytics-04-data-numbers.md](dashboard-analytics-04-data-numbers.md) (the
figures and their locked types), [dashboard-analytics-05-page.md](dashboard-analytics-05-page.md)
(the cards) and [dashboard-analytics-06-open-damage-reports-card.md](dashboard-analytics-06-open-damage-reports-card.md)
(the damage reports query it extends). Branch: `q4-sprint-4-finance`.
Scope: one card, Bleachers Ready: what makes a bleacher not ready, the columns the damage reports
query must also read, the locked types it changes, the words of the matrix and of the data
dictionary, and the tests. Nothing else on the page changes.

## 1. The request (user, 2026-12-04, translated)

On the page `/dashboard-analytics`, replace the logic in Bleachers Ready. Instead of counting how
many bleachers are in repairs, it must show how many bleachers have no open damage report of the
type major. For example, the system has 100 bleachers and 53 open reports, but only 3 bleachers
have major damage: Bleachers Ready shows 97 of 100 ready.

## 2. Decisions taken by the user (2026-12-04)

- **D47:** "major" is the rule the app already uses (`src/lib/damageReportSeverity.ts`, the same
  rule as the Damage Reports page and the dashboard overlay). A report is major when its seat
  damage or its haul damage is major. When a column says none, the old flag of that side decides:
  `is_safe_to_sit` or `is_safe_to_haul` not true means major for that side. Minor and none
  reports never make a bleacher not ready.
- **D48:** a report whose photos are still uploading (`photos_uploaded = 0`) is not counted. It is
  the rule of the card Active Open Work Orders (D46), so the two cards read the same set of open
  reports.

## 3. Behaviour

**What the card shows.**

- **The value** is the percent of live bleachers that are ready.
- **The line under it** stays "{ready} of {total} ready to go". With 100 bleachers, 53 open
  reports and major damage on 3 bleachers it is "97 of 100 ready to go" and 97.0%.
- **The card name** stays "Bleachers Ready". The card is still about today and never moves with
  the period dropdown (D16 keeps that part).

**Which bleachers are ready.** A live bleacher is **not ready** when at least one open damage
report on it is major (D47). Every other live bleacher is ready. A bleacher with three major
reports is not ready once. `total` is still the number of live bleachers (D13).

**What an open report is:** the definition of spec 06 (`deleted = 0`, `resolved_at` empty and
`photos_uploaded = 1`, D48). A report that a driver marked fixed is still open until a manager
resolves it. A report that a repair holds is open too, until it is resolved. A report on a
bleacher that is not live, or with no bleacher, blocks nothing.

**What changes because repairs no longer decide it** (all follow from the request):

- A bleacher in a repair that is not Completed is ready when it has no open major report.
- A bleacher with an open major report is not ready even when it is in no repair, and even when
  its repair is Completed.
- A major report that is resolved makes its bleacher ready again, whatever its repair says.
- The status of a repair and the rate of a CAD repair play no part in the card.

**What does not change.** The card Active Open Work Orders, the "Work Orders" columns of the
zone and the vendor tables, the CAD note and the amber "no rate" line, the other three cards, the
four tables and the chart. The canvas `docs/design/dashboard-analytics/` is not redrawn.

**Where the data comes from.** The page reads the local database. `DamageReports` is already in
the web sync streams of admin, viewer and maintainer (spec 06), and the four severity columns are
already in `AppSchema.ts` (`seat_damage`, `haul_damage`, `is_safe_to_sit`, `is_safe_to_haul`), so
there is no sync-rule change, no migration and no change of `AppSchema.ts`. No new query: the
damage reports query of spec 06 reads four more columns.

## 4. Locked contracts (changes to §3 of spec 04 and to spec 06)

- **`AnalyticsDamageReport` becomes** `{ id: string; bleacherId: string; isMajor: boolean }`.
  `isMajor` is true when the report is major in the sense of D47.
- **`AnalyticsFigures.cards.ready` keeps its type** `{ ready: number; total: number; ratio: number }`.
  `cards.openWorkOrders` keeps its type.
- **`buildAnalytics`** counts the different `bleacherId` of the `damageReports` that have
  `isMajor` true and whose bleacher is in the list of live bleachers; `ready` is `total` minus
  that number and `ratio` is `ready / total` (0 for no bleacher). The repairs, the list of
  bleachers of a repair, the `period` and the `rateFor` function are not used for it.
- **`RawAnalyticsDamageReport` gets** `seatDamage`, `haulDamage`, `isSafeToSit` and
  `isSafeToHaul` (each may be null in the local type).
- **`buildAnalyticsDamageReportsQuery`** also selects `dr.seat_damage`, `dr.haul_damage`,
  `dr.is_safe_to_sit` and `dr.is_safe_to_haul`. Its three conditions do not change.
- **`buildAnalyticsInputs`** sets `isMajor` with `computeDamageOverlaySeverity` of
  `src/lib/damageReportSeverity.ts` (it is `"major"`), so the rule lives in one place. That file
  does not change.

## 5. Edge cases and errors

- **No open report:** every live bleacher is ready; 100 of 100 and 100.0%.
- **Only minor reports:** every bleacher is ready.
- **One bleacher with a major and a minor report:** not ready, once.
- **A major report that is not live, deleted, resolved or still uploading:** blocks nothing.
- **No bleacher:** 0 of 0 with ratio 0.
- **A year chosen in the dropdown, or All time:** the card does not move.
- **PowerSync offline or still syncing:** the card reads the local copy, as every figure of the
  page; it shows the page skeleton while a query has not answered and updates by itself when a
  report is opened or resolved on another device.
- **Clerk and access:** unchanged. The page is for admin, viewer and maintainer only (spec 02).

## 6. The permissions matrix and the data dictionary (the same commit, CLAUDE.md)

No role gains or loses anything: the page stays read only for admin, viewer and maintainer. What
changes is the words:

- **`permissionPageData.ts`**, the row "Dashboard & Analytics": the phrase "the share of bleachers
  that are not in an open repair" becomes "the share of bleachers with no open major damage
  report". The levels and notes of the seven roles stay as they are.
- **`dataDictionary.ts`**, the rule "Repair spend (Dashboard & Analytics)": the sentence "Open
  repairs = status not completed (the Bleachers Ready card uses it: a bleacher is not ready while
  it is in a live open repair)." is replaced by a sentence that the Bleachers Ready card is the
  share of live bleachers that have no open major damage report (DamageReports deleted = false,
  resolved_at empty, photos_uploaded true, severity major by the Damage report severity rule),
  as of today whatever the year, and that repairs do not decide it.

## 7. Tests (written first, red then green)

**Vitest** (`npm run test`):

- **`buildAnalytics.cards.test.ts`:** the block "Bleachers Ready (D16, D36)" is replaced. The
  cases: the request's example (100 bleachers, 53 open reports, major on 3 bleachers) gives
  `{ ready: 97, total: 100, ratio: 0.97 }`; two major reports on one bleacher count it once;
  only minor reports leave everyone ready; a major report on a bleacher that is not in
  `bleachers` blocks nothing; no report gives all ready; no bleacher gives 0 of 0 with ratio 0;
  the year, All time and a rate function that returns nothing give the same number; open,
  completed and CAD repairs in the input change nothing, whether or not they hold the bleacher.
- **`analyticsQueries.test.ts`:** the query selects `id`, `bleacher_uuid`, `seat_damage`,
  `haul_damage`, `is_safe_to_sit` and `is_safe_to_haul`, with the same three conditions.
- **`useAnalyticsData.test.ts`:** `buildAnalyticsInputs` sets `isMajor` for: seat major, haul
  major, both minor (false), both none with the flags true (false), a none side with its flag
  false (true), and a minor side with its flag false (false, the column wins).
- **`analyticsFixture.ts` and `analyticsPageFixture.ts`:** `damageReport` gets an `isMajor`
  argument (false by default); the page fixture marks reports so that the card differs from
  today's repair-based number.
- **`AnalyticsPageContent.test.tsx` and `DashboardAnalyticsPage.test.tsx`:** the card shows the
  percent and "{ready} of {total} ready to go" from the new rule, and it does not move with the
  period.

**Playwright** (written, not run; the report marks it SKIPPED). In
`dashboardAnalytics.admin.spec.ts`, with a DB oracle in `helpers/dashboardAnalyticsFixtures.ts`
(`expectedReady` reads the open major reports instead of the repairs) because the e2e database is
shared and runs in parallel:

- **S8 (rewritten):** a fresh live bleacher is ready; an open minor report on it changes nothing;
  an open major report makes the card one lower and the period dropdown does not move it; after
  the report is resolved the card is back.

## 8. Files

Changed, in `src/features/dashboardAnalytics/`:

- `utils/analyticsTypes.ts`, `utils/buildAnalytics.ts`, `utils/analyticsFixture.ts`,
  `utils/analyticsPageFixture.ts`, `utils/buildAnalytics.cards.test.ts`
- `db/analyticsQueries.ts` and `db/analyticsQueries.test.ts`
- `hooks/useAnalyticsData.ts` and `hooks/useAnalyticsData.test.ts`
- `components/AnalyticsPageContent.test.tsx` and `components/DashboardAnalyticsPage.test.tsx`
- `e2e/dashboardAnalytics.admin.spec.ts` and `e2e/helpers/dashboardAnalyticsFixtures.ts`

Changed elsewhere:

- `src/features/userAccess/permissionPageData.ts` and `permissionPageData.test.ts` (§6)
- `src/features/analyticsMcp/dataDictionary.ts` (§6)
- `docs/specs/`: one line after D16 in the plan and in specs 01 to 05, after the Bleachers Ready
  bullet in spec 04 §2.4 and spec 05 §2.4, after the "CAD repair with no rate" edge case of spec
  04 and after S8 of spec 05, saying that spec 07 replaces it.

Not changed: the database, `AppSchema.ts`, the sync rules, `src/lib/damageReportSeverity.ts`, the
access rule and the sidebar, the Repairs page, the other three cards, the four tables and the
chart. The component `AnalyticsCards.tsx` needs no change: the card keeps its fields and text.

## 9. Definition of done

- Every test of §7 written first, seen red, then green.
- `npm run tc` and `npm run test` pass; `npx prettier --check` on the touched files is clean
  (format only the touched files).
- Playwright written and not run: the report says SKIPPED. Claude does not open the page in the
  Claude browser pane (it cannot run PowerSync); the user looks at it in their own browser.
- The final report of CLAUDE.md, with the real tail of each command.
- The user's "Approved" on this spec before any code; a commit only when the user asks.
