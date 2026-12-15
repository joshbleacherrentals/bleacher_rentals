# Signing likelihood

Status: **APPROVED and IMPLEMENTED 2026-12-15, uncommitted** (tc, Vitest and the SQL test
green; e2e written, not run). One deviation from the text below: the matrix row gives viewer and
accountant the level `read`, not `none`, because they do see the value. All decisions D1 to D10 are the user's
answers; 0 open. One spec, one logic, one commit. Branch: `q4-sprint6-backlog`. Nothing is
committed or pushed until the user asks.

This spec exists twice: English in `docs/specs/`, and a full Ukrainian copy as an artifact
(not committed).

## 0. The feature in brief

**The request (user, 2026-12-15, translated).** The customer wants a new column on events,
"signing likelihood" (the chance the client signs, in %), shown on `/quotes-bookings/{id}` next to
the status and the other information. Clicking it lets the person change the percentage. Any
value from 0 to 100 is allowed.

## 1. Decisions taken by the user (2026-12-15)

- **D1, type and empty value:** `Events.signing_likelihood`, a nullable whole number. `NULL` means
  "not set". Every existing and every new event starts as `NULL`. No backfill.
- **D2, database limit:** a `CHECK` in the database: `NULL`, or a whole number from 0 to 100.
- **D3, where on the page:** the action row of the Contract tab, next to the status button and the
  Booked button (the header the request calls "header" holds the title only; the status lives in
  this row).
- **D4, how it is typed:** a popover with five quick buttons (0, 25, 50, 75, 100%) and, under
  them, a number field with − and + around it, for any other value; then Clear. There is no Save button (2026-12-15, user): a quick button and − / + save at once, a typed number with Enter or when the window closes.
  Added 2026-12-15 after a design review: the quick buttons, the stepper and the arrow keys
  (±1, ±10 with Shift). The field stays a plain text field, and D5 is unchanged. Clicking the
  displayed value opens it. Same click-to-edit pattern as the Booked button
  (`BookedAtButton`, commit 0155eecd).
- **D5, invalid input is rejected, never changed:** a fraction (37.5), a number below 0 or above
  100 (-1, 101), text (12abc) and an empty field with Enter all get the message
  "Enter a whole number from 0 to 100" under the field and nothing is written. Nothing is rounded or clamped.
  Clear is a separate button and sets the value back to `NULL`.
- **D6, who may change it:** the rule of Edit, Delete and the Booked button
  (`can.manageQuote`): an admin on any quote, an account manager only on their own quotes. No
  other role changes it. The accountant is already refused by the database (§3.1), so nothing
  changes there.
- **D7, who sees it:** everyone who opens the quote page: admin, account manager, accountant,
  viewer. Whoever may not change it sees plain text, not a button.
- **D8, which statuses:** shown and editable only while the event is `draft` or `quoted`. On
  `booked`, `unsigned_changes` and `lost` it is not drawn at all. A stored value stays in the
  database and comes back if the event returns to `quoted` (allowed today from `booked` and from `lost`;
  an event never returns to `draft`).
- **D9, where else:** nowhere. Only this row: not the list, not the dashboard, not the Edit page,
  not exports.
- **D10, change log:** not written. A change leaves no row in the Log tab.

**Consequences of those decisions, not separate questions:**

- A deleted quote shows the value as plain text and cannot change it (Booked is hidden on a
  deleted quote the same way).
- The look is the Booked button's: a bordered button for an editor, `Signing likelihood: 40%`,
  `Signing likelihood: —` when `NULL`. A reader sees the same words without a border or hover.
- Same value as stored: nothing is written.

## 2. Research findings (2026-12-15)

- **Page:** `QuoteDetailView.tsx`, Contract tab action row: `BookedAtButton` (booked only),
  `QuoteStatusButton`, contract total, `QuoteActionBar`. The dark header holds the title and
  `OpenApButton` only.
- **Write path:** `changeBookedAt.ts` is `typedExecute(db.updateTable("Events").set(...))` through
  PowerSync; the upload connector sends only the changed columns.
- **Read path:** `quoteDetailData.ts` reads a fixed list `EVENT_COLUMNS`, merged by
  `mergeQuoteDetail`; `fetchQuoteDetail.ts` (Edit page, one-time) has the same job, and
  `quoteDetailData.differential.test.ts` compares the two.
- **Sync rules (`../br_powersync/config/sync_rules.yaml`):** every web bucket that carries
  `Events` selects `"Events".*` (5 queries: viewer, maintainer, accountant, account manager,
  admin), so the new column syncs to the web client **without a change to
  the sync rules**. The only rule that lists columns is the mobile one (four columns:
  id, event_name, event_start, event_end), which must not carry this value. **Nothing to deploy in
  `br_powersync`.**
- **Database rights:** `events_update` is open to admin, account_manager, accountant. A trigger,
  `guard_events_accountant_columns` (migration 20261202130000), refuses an accountant any column
  but `is_qbo`, `hide_lead_alert` and the status columns (42501). The new column is therefore
  refused to an accountant **without touching that trigger** ("the whole row but the allowed
  columns"). A viewer, driver, developer and maintainer are refused by RLS.
- **Upload errors:** `BackendConnector.ts` treats 42501 and 23514 (CHECK violation) as fatal: the
  change is discarded and the person is told. The UI validates first, so 23514 cannot happen from
  the page.
- **Hashes:** `recompute_quote_hashes` builds `content_hash` and `contract_hash` from named
  columns, not the whole row, so the new column does not make a quote look "changed".
- **Local database:** 212 migrations applied, 212 files in `supabase/migrations/`: in step. Adding
  this migration makes it one behind until it is applied (§3.1).

## 3. Design

### 3.1 Database

New migration `supabase/migrations/20261215120000_events_signing_likelihood.sql` (one migration
for this feature; if it is not pushed, edit it in place):

```sql
ALTER TABLE public."Events"
  ADD COLUMN signing_likelihood integer
  CONSTRAINT events_signing_likelihood_range
  CHECK (signing_likelihood BETWEEN 0 AND 100);
```

`NULL` passes a `CHECK`, so "not set" needs no extra clause. No default, no backfill, no RLS or
trigger change. Deploy: this migration, then the app.

**Local database.** `database.types.ts` is regenerated with `npm run gtl` only after the migration
is applied to the local database, and `git diff database.types.ts` is read after it (`gtl`
overwrites the file from whatever the local database has). Applying the migration to the user's
local database (`supabase migration up`, or `db reset`, which would reload `seed.sql`) is the
user's call; until then the `Events` block of `database.types.ts` is edited by hand exactly as the
generator writes it (`signing_likelihood: number | null` in Row, `?: number | null` in Insert and
Update).

### 3.2 PowerSync

- `src/lib/powersync/AppSchema.ts`: `Events` gets `signing_likelihood: column.integer`.
  (`satisfies PowerSyncColsFor<...>` fails to compile without it.)
- No sync rule change (§2). No registry entry: no new table.
- Read back as `number | null`.

### 3.3 Types and code

New files:

- `src/features/quotesAndBookings/utils/signingLikelihood.ts`
  - `parseSigningLikelihood(text: string): { ok: true; value: number } | { ok: false }`: trims;
    accepts only digits, whole value 0 to 100 (`007` reads as 7); an empty string, a sign, a
    decimal point, an exponent and any other character are `{ ok: false }`.
  - `formatSigningLikelihood(value: number | null): string`: `40%`, `—` for `null`.
  - `SIGNING_LIKELIHOOD_STATUSES = ["draft", "quoted"] as const` and
    `showsSigningLikelihood(status)`: the D8 rule in one place.
  - `SIGNING_LIKELIHOOD_ERROR = "Enter a whole number from 0 to 100"`.
- `src/features/quotesAndBookings/db/changeSigningLikelihood.ts`:
  `changeSigningLikelihood(params): Promise<boolean>`, where `params` is `eventId`, `from`
  (`number | null`) and `to` (`number | null`). Equal `from` and `to` write nothing and return
  `false`; otherwise a `typedExecute` of a Kysely `updateTable("Events")` that sets
  `signing_likelihood` to `to` for this event id. It throws if `to` is not `null` or a whole number 0 to 100. No Log row
  (D10), no Supabase call.
- `src/features/quotesAndBookings/components/quoteDetail/SigningLikelihoodButton.tsx`:
  props `{ eventId: string; value: number | null; canEdit: boolean }`.
  - `canEdit` false: a `<span>` with `Signing likelihood: 40%`.
  - `canEdit` true: a `Popover` like `BookedAtButton`. Content (`SigningLikelihoodForm`, drawn
    from props so that a test can render it): the five quick buttons from
    `SIGNING_LIKELIHOOD_PRESETS`, the one equal to the field is `aria-pressed`; `stepSigningLikelihood`
    behind − and + and the arrow keys; a text input
    (`inputMode="numeric"`, not `type="number"`, so that `12abc` and `37.5` stay visible and
    can be rejected with the message), Clear, the error text. No Save button. Enter saves and closes;
    a quick button saves and closes; − and + (and the arrow keys) save at once and stay open; a valid
    typed number not yet saved is saved when the window closes (`typedSigningLikelihoodChange`).
    Writes compare against the last stored value held in a ref, so two quick clicks never compare
    against a stale page value. What was just saved is shown on the button at once
    (`shownSigningLikelihood`), without waiting for the page to read it back from the local
    database, which takes about a second on a slow machine; the page's older value does not take
    over, and the saved value is let go when the page holds the same number
    (`signingLikelihoodCaughtUp`). The field is pre-filled with the shown value; Clear is disabled
    while the value is `NULL`. On a failed
    write: an error toast, the popover stays open. No success toast.

Changed files:

- `QuoteDetailView.tsx`: draws `SigningLikelihoodButton` in the Contract action row, before the
  Booked button, when `showsSigningLikelihood` is true for the status; `canEdit` is
  `can.manageQuote` and the quote is not deleted.
- `quoteDetailData.ts`: `"signing_likelihood"` in `EVENT_COLUMNS`; `mergeQuoteDetail` returns
  `signingLikelihood: number | null`. `fetchQuoteDetail.ts`: same column and field, so
  `QuoteDetail` and the differential test stay equal.
- `database.types.ts`, `AppSchema.ts` (§3.1, §3.2).
- `src/features/userAccess/permissionPageData.ts`: a new row "Signing Likelihood" (same commit):
  admin full; account manager custom (own quotes only, like Edit); viewer and accountant read with
  the note that they can see it but not change it; developer, driver, maintainer none (no access
  to the page). Its test (`permissionPageData.test.ts`) gets the matching case.
- `src/features/analyticsMcp/dataDictionary.ts`: `Events.columns.signing_likelihood`: "Salesperson's
  estimate that the client signs, a whole number 0–100 (percent). NULL = not set (the default for
  every event). Typed by hand on the quote page, only while the event is draft or quoted; the
  value is kept, not cleared, when the event later becomes booked or lost, so do not read it as a
  forecast for booked or lost events." Then
  `npx vitest run src/features/analyticsMcp/dataDictionary.columns.test.ts -u`, after the note is
  written.

## 4. Tests (written first, red before green)

Unit and component (Vitest):

- `utils/signingLikelihood.test.ts`: `parse` accepts `0`, `100`, `37`, `50` (with spaces around it), `007`;
  rejects `-1`, `101`, `37.5`, `12abc`, `1e2`, `+5`, `NaN`, an empty string and only spaces;
  `format` gives `40%`, `0%` and `—`; `showsSigningLikelihood` is true for `draft` and `quoted`,
  false for `booked`, `unsigned_changes` and `lost`.
- `db/changeSigningLikelihood.test.ts`: writes `UPDATE "Events" SET signing_likelihood` with
  `0`, `100`, `null`; the same value writes nothing; `-1`, `101`, `37.5` throw and write nothing;
  no Supabase client is used.
- `SigningLikelihoodButton.test.tsx`: value shown as `40%` and `—`; a reader gets text, no
  button; there is no Save; Enter with a valid value calls the write; invalid input shows the message;
  an empty field with Enter is refused; Clear writes `null`; a failed write shows an
  error toast and stays open.
- `QuoteDetailView.test.tsx`: drawn for `draft` and `quoted`; not drawn for `booked`,
  `unsigned_changes`, `lost`; clickable for an admin and for an account manager on their own
  quote; plain text for an account manager on another's quote, a viewer, an accountant, and on a
  deleted quote.
- `quoteDetailData.test.ts` and `quoteDetailData.differential.test.ts`: the new field.
- `permissionPageData.test.ts`; `dataDictionary.columns.test.ts` (snapshot, `-u` after the note).

SQL (`supabase/tests/events_signing_likelihood.test.sql`, run through the container's `psql` in a
rolled-back transaction, no pgTAP on the host):

- the column exists, is `integer`, nullable, no default, constraint `events_signing_likelihood_range`;
- `NULL`, `0`, `100` accepted; `-1` and `101` fail with 23514;
- an admin and an account manager update it; an accountant-only user is refused with 42501; a
  viewer changes nothing (RLS);
- `content_hash` is unchanged by an update of this column.

E2E (Playwright, **written, not run**, by the user's instruction; reported as SKIPPED):

- `signingLikelihood.admin.spec.ts`: on a quoted quote the value shows `—`; the admin sets 40, it
  reads `40%` and survives a reload; 0 and 100 are accepted; `101`, `-1`, `37.5`, `abc` and an
  empty Enter show the message and write nothing; a quick button, − and +, and Escape after typing save; Clear brings back `—`; on a booked quote the element is absent.
- `signingLikelihood.am.spec.ts`: an account manager edits on their own quote and sees plain text
  on another's.
- `signingLikelihood.viewer.spec.ts` and `signingLikelihood.accountant.spec.ts`: the value is
  visible, there is no button.

## 5. Edge cases and error handling

- **Offline:** the write is local (PowerSync) and uploads later; the page shows the new value at
  once. A refused upload (42501, 23514) is discarded and reported by the connector, as for every
  other column.
- **Clerk session expired:** the page is not reachable; the local write itself needs no session,
  the upload waits for sign-in, as for every other local edit.
- **Status changes while the popover is open** (another tab or person moves the quote to
  booked): the element leaves the page and the open popover goes with it, nothing is saved.
- **Two people edit at once:** the last uploaded write wins (the column is uploaded alone).
- **A stored value on a `booked` or `lost` quote:** kept, not shown, not cleared.
- **An old client** (a stale tab without the column) never sends it, so it cannot overwrite it.
- **Mobile app:** its sync rule lists columns and does not carry it. Unchanged.

## 6. What is deployed separately

- The migration `20261215120000_events_signing_likelihood.sql`, **before** the app.
- `../br_powersync`: **nothing** (web buckets select `"Events".*`).
- No new environment variable, no new route.

## 7. Definition of done

`npm run tc`; `npx vitest run` (new and related files, then the full run if it fits);
`npx prettier --check` on the changed files only (not `npm run format`); the SQL test through the
container; E2E written and SKIPPED. Nothing is committed or pushed until the user asks.
