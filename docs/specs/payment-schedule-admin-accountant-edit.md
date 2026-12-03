# Payment schedule: admin and accountant can change it, and the first installment's date

Status: **Approved** 2026-12-02 and **implemented** the same day, committed `85163961` (not
pushed; §9 lists what the build found). **Amended 2026-12-02 by D9 and D10** (the button beside the
first date is removed; a hand change of the first date voids the signature): implemented the same
day, uncommitted (§9.1). 0 open decisions (all answered, §1).
Branch: `q4-sprint-4-finance`.
Amends: [payment-first-installment-on-signing.md](payment-first-installment-on-signing.md) D4 (the
first date cannot be typed) and its §8 (no way to move the first date), for admin and accountant
only. Builds on: [percentage-payment-schedules.md](percentage-payment-schedules.md) and
[payment-does-not-invalidate-signature.md](payment-does-not-invalidate-signature.md) (what the
hash carries).

## 0. The request

The author's words (2026-12-02, translated): "I implemented earlier that in an event the first
installment of the payment schedule must always be the signing date, and nobody can change it. But
now things change. It must stay that the first payment is the signing date, but give the users with
the admin and accountant role the right to change this date to any date, and only these two
roles."

Then, answering D4 below, the author added: "The accountant can change anything in the schedule.
Both the dates and the numbers."

What does not change: the database still writes the first installment's date by itself, once, when
the event is first booked (the day of the first signature, else the booking day). Everything below
is a right to change that date afterwards, plus the accountant's right over the rest of the
schedule.

## 1. Decisions (all taken by the author)

**D1. Where the first date is changed.**

- Question: the accountant cannot open the edit page (they read quotes only). Where do admin and
  accountant change the first date?
- Options: only on the Billing tab; on the Billing tab and in the editor window.
- User's answer: **on the Billing tab and in the editor window.** On the Billing tab a small
  button next to the first row's date saves at once. In the editor window (Edit Payment Schedule,
  on `/new` and `/edit`) the admin gets a date field in the first row; it is saved with Save of the
  quote.
- **Amended by D9:** the button on the Billing tab is withdrawn; the editor window is the way.

**D2. When the date may be changed.**

- Question: before the event is ever booked the first row reads "On signing" with no date. May a
  date be set then?
- Options: only after the first booking; at any time.
- User's answer: **at any time.** A date set before booking stays: the first booking does not
  overwrite it, because the database writes only an empty date.

**D3. The Log for the first date.**

- Options: a row in the Log tab; no row.
- User's answer: **a row.** "Updated: First Installment Date", with the old and the new date and
  who changed it, from both places (the Billing tab and the editor window).

**D4. Protection in the database.**

- Question: today the lock is in the app only. An account manager does not see the field, but the
  database would let a direct write through. Keep it so, or refuse in the database too?
- Options: refuse in the database too; the app only.
- User's answer: **refuse in the database too.** The database accepts a change of this date only
  from an admin or an accountant; an account manager gets a refusal even on a direct write. The
  author added: **the accountant can change anything in the schedule, the dates and the numbers**
  (D5).

**D5. What the accountant may change.**

- Question: for the accountant the Billing tab gets an Edit schedule button that opens the same
  window and saves at once. What is allowed in it?
- Options: the dates and percentages of the existing rows; everything an admin can.
- User's answer: **everything an admin can**: dates, percentages, Add Installment, removing a
  row, Split Evenly. Two rules stay for everyone: the first row is never removed (D4 of the
  first-installment spec), and a row that holds a payment is never removed (the block that exists
  today).

**D6. A signed quote.**

- Question: the percentages and the dates of the other rows are contract material. On a signed
  quote a change voids the client's signature (for an admin this is already so). Same for the
  accountant, or only the first date after signing?
- Options: void, as for an admin; after signing only the first date.
- User's answer: **void, as for an admin.** The first date voids nothing.
- **Amended by D10:** the first date voids the signature too.
- Consequence shown before the answer: the voiding moves a booked quote to `unsigned_changes`
  until the client signs again.

**D7. The Log for the rest of the schedule.**

- Question: the first date is logged (D3). What about the other changes of the schedule that the
  accountant makes (percentages, other dates, added or removed rows)?
- Options: a row per change; only the first date.
- User's answer: **a row per change**, when the schedule is saved from the Billing tab.

**D8. Who sees Edit schedule on the Billing tab.**

- Options: admin and accountant; only the accountant.
- User's answer: **admin and accountant.** The same two roles see the first-date field.

**D9. The button beside the first date (amends D1, 2026-12-02).**

The author's words (translated): "A change on the Billing tab through the Edit schedule window is
as it should be, all good. But the button next to the very first payment must be removed."

- Result: the button (the pencil in the first row's date cell) is removed. The first date is
  changed in the editor window only: Edit schedule on the Billing tab, and the window on `/edit`
  and `/new`. D1's first half is withdrawn; its second half and every other decision stand.

**D10. The first date and the signature (amends D6, 2026-12-02).**

The author's words (translated): "When I as accountant change the date, the contract stays signed
and does not become unsigned changes."

- Question: the database voids the signature and makes the booking `unsigned_changes` when the
  date of the second or a later installment changes (D6); only the first date voided nothing, as D6
  said. Did the author change the first date?
- Options: yes, the first date voids the signature too; no, another date was changed.
- User's answer: **yes, the first date voids the signature too.**
- Result: a hand change of a first date that is already set, by an admin or an accountant, in
  either window, voids the active signature and moves a booked quote to `unsigned_changes` until
  the client signs again. Two things still void nothing: the database's own write of the date at
  the first booking, and a correction made straight in the database. The hash is unchanged: the
  rule is a trigger of its own (§3.2).

## 2. Research findings (checked 2026-12-02 on the local database and the code)

- **The accountant reads `PaymentInstallments` and writes nothing.** The policies: select for
  admin, account manager, viewer and accountant; insert for admin and account manager; update and
  delete for admin (any row) and for an account manager on the events they created.
- **The accountant's write reaches the hash chain.** `trg_recompute_quote_hashes_child`,
  `recompute_quote_hashes` and `trg_invalidate_signature_on_contract_change` are all
  `SECURITY DEFINER`, so they run as the owner and the Events guard of the accountant does not
  stop them. The invalidation sets the status of a booked event to `unsigned_changes`.
- **The first date is outside the hash.** The marked row carries the text `on signing` in both
  quote hashes (first-installment spec §3.3). Changing its date moves no hash, so the hash alone
  voids nothing; D10 adds a trigger for a hand change. Its percentage and every other row's date
  and percentage are inside the hash.
- **The lock is in the app only.** The editor shows the first row as text, `scheduleDiff` never
  counts the marked row's date as a change and `syncPaymentInstallments` never writes it. No
  policy or trigger looks at it, so an account manager's direct write would pass.
- **The database writes only an empty date.** `fill_on_signing_installment` runs as the owner and
  touches a marked row only while its `due_date` is empty, so a date chosen by hand is never
  overwritten, before or after booking.
- **The Log accepts the accountant.** The policy `event_change_log_insert` is open. The accountant
  already writes Log rows: `recordManualPayment` writes the payment and its Log row (through
  `eventLogInsert`) in one local transaction. That is the pattern for the new writes.
- **Upload.** `BackendConnector` sends the local writes as ordinary requests under the user's
  own role. A refusal with code 42501 is unrecoverable: the connector discards the change and tells
  the user. The accountant's device already syncs the whole table (`sync_rules.yaml` selects
  `PaymentInstallments.*` for the role), so no sync rule changes.
- **The editor window is bound to the create-quote store.** `EditPaymentScheduleModal` reads and
  writes `useCreateQuoteStore`, which only `/new` and `/edit` fill. The Billing tab has no such
  store: its schedule comes from `usePaymentInstallments` and its total from the page.
- **There is no warning today** when an admin edits a signed quote's schedule. The accountant gets
  the same behaviour (D6, D10), so none is added.
- **Spec 05 of the event change log** is still a draft and builds nothing (see
  [event-change-log-05-payment-schedule-rows.md](event-change-log-05-payment-schedule-rows.md)).
  It plans the same row types for the `/edit` page. This spec builds the types for the Billing
  path and leaves 05 as it is (§8).
- **The numbers that follow the date.** Collections, the AR tab and the KPI "Days to collect" read
  `PaymentInstallments.due_date`. They follow a changed first date at once.

## 3. Design

### 3.1 One flag

`QuotesBookingsCapabilities` gets `editPaymentSchedule`: an admin or an accountant, on any quote,
not tied to the owner and not to `manageQuote`. It is drawn when true and not drawn when false (no
disabled state), like `recordPayment`. One flag gates the Edit schedule button and the first-date
field of the editor window, because D1 and D8 give both to the same two roles. The form of `/new` and `/edit` reads it from the same function and gives it to the
window. Roles are additive.

### 3.2 The database (one migration)

`supabase/migrations/20261202120000_payment_schedule_admin_accountant.sql`:

- **Policies.** `payment_installments_insert` names admin, account manager and accountant.
  `payment_installments_update` and `payment_installments_delete` gain "or an accountant, on any
  event". The account manager's own-event rule is unchanged.
- **The guard** `guard_payment_installments_first_date`, `BEFORE INSERT OR UPDATE`, per row. It
  checks only a request made as a signed-in app user (`current_user = 'authenticated'`), as
  `guard_events_accountant_columns` does, so the owner, migrations and `SECURITY DEFINER`
  functions (the fill of the first date among them) pass. A caller who holds admin or accountant
  passes. Any other caller is refused with code 42501, as an RLS refusal is, when:
  - an INSERT writes a marked row (`due_on_signing`) with a date; or
  - an UPDATE changes the date of a row that is marked before or after it; or
  - an UPDATE turns a marked row into an unmarked one.

  Message: "Only an admin or an accountant can set the date of the first installment". An account
  manager still changes the percentage of the marked row, and the date of any other row, as today.

- Nothing else changes: not the Events guard, not the hash functions, not the fill trigger, not
  `sync_rules.yaml`, not `database.types.ts`.

- **The voiding trigger** (D10) `void_signature_on_first_date_change`, `AFTER UPDATE OF due_date`, per
  row, when the row was and is marked, its old date is not empty and the date differs. Its
  `SECURITY DEFINER` function acts only for a signed-in app user (the `role` setting is
  `authenticated`): it invalidates the active signature and, when it did, sets a booked event to
  `unsigned_changes`, as `trg_invalidate_signature_on_contract_change` does. It never fires for the
  fill of the first date (the old date is empty), for the first marking of a row (the old row was
  not marked), or for the owner and the migrations (a correction made in the database voids
  nothing). It lives in the same migration file as the rest, at the author's instruction.

### 3.3 The write path

- **`diffSchedule(existing, next, currency, options)`** gets `options.firstDateEditable`. When it
  is true, a marked row whose date is not empty and differs from the stored one is an update. An
  empty date is never a change, so clearing the field writes nothing. Without the option the
  function behaves as today.
- **`syncPaymentInstallments(eventUuid, installments, currency, options)`** gets the same option,
  plus an optional `log` (author). It writes the marked row's date only when the diff says it
  changed, and when the date changed it adds the first-date Log row (§3.5) to the same local
  transaction as the schedule writes (`typedExecuteBatch`, §9). `updateQuoteEvent` passes
  `firstDateEditable` from the caller's capability and the author.
- **`saveScheduleFromBilling` (new)** is the Billing tab's save: validates with
  `validatePaymentSchedule`, reads the stored rows, diffs with `firstDateEditable: true`, refuses
  a removal that holds money (`ScheduleBlockedError`, as today), then writes the deletes, updates,
  inserts and every Log row in one `typedExecuteBatch`. It writes the event's currency on
  each row, as `syncPaymentInstallments` does. Nothing changed writes nothing.

### 3.4 The windows and the button

- **The window is split in two.** `PaymentScheduleEditorDialog` (new) holds today's editor: the
  rows, Add Installment, Split Evenly, the remaining percentage, the validation. Its inputs are
  the rows, the total, the currency, `firstDateEditable`, and what Save does.
  `EditPaymentScheduleModal` stays the wrapper bound to the create-quote store for `/new` and
  `/edit`; the Billing tab is the second wrapper. Nothing else about the window changes.
- **The first row in the window.** With `firstDateEditable` the first row has a date field (empty
  when the row has no date, with the text "On signing until the quote is booked" under it). Without
  it the row is as today: the text, or the date with "Set when the quote was first booked". The
  first row's delete button stays off for everyone.
- **Billing tab.** A header above the schedule table with the Edit schedule button, drawn when
  `editPaymentSchedule`. It opens the window with the stored rows and saves at once through
  `saveScheduleFromBilling`. A refused removal shows its message in the window and keeps the
  draft; any other error is a toast and the window stays open. When the event has no schedule
  the empty state keeps its text and gains a Set up schedule button for the same roles; the window
  then starts from the default schedule, as on `/edit`.

### 3.5 The Log

Two kinds of rows, one row per fact that changed.

- **The first date.** Action `update`, `field_name` `first_installment_date`, label "First
  Installment Date" (the line reads "Updated: First Installment Date"). The previous value is the
  old day as "Nov 26, 2026", or "On signing" when the row had no date; the next value is the new
  day. Written by the Billing window and by the `/edit` save.
- **The rest of the schedule, from the Billing window only.** Actions `schedule_add`,
  `schedule_remove`, `schedule_change`, `field_name` `payment_schedule`, label "Payment Schedule",
  titles "Installment Added", "Installment Removed", "Installment Changed". An installment is
  written as "Due Aug 31, 2026 · 50%", or "Due on signing · 50%" when it has no date; the
  percentage has up to two decimals. An added row has its text in the next value, a removed one in
  the previous value, a changed one has the text before and after, matched by id. A change that
  does not alter the text (only the stored currency) writes no row. A change of only the first
  row's date is the first-date row and no other; a change of its percentage is an "Installment
  Changed" row; both changes make both rows.

`ActionType` and `FIELD_LABELS` in `logEventChanges.ts` gain the new names; `LogTab.tsx` draws the
three titles like the line item rows. The author is the current user, or empty when there is none,
as in the other rows.

### 3.6 Documents

- **`permissionPageData.ts`.** A new matrix row, "Payment Schedule":
  - Admin: full. May change the schedule and the first date, on the edit page and on the Billing
    tab.
  - Account manager: custom. Changes the schedule on the edit page of the quotes they may edit;
    cannot set the first date, and the database refuses it.
  - Developer: none. Viewer: read, the schedule on the Billing tab. Driver and maintainer: none.
  - Accountant: full. Edit schedule on the Billing tab, with the first row's date field; everything
    an admin can, except that the first row is never removed.
  - The sentences of the Events row that say nobody can set or change the first date by hand are
    reworded: only an admin or an accountant can, to any date at any time. The sentences that say
    an accountant changes nothing on a quote but payments, the QuickBooks flag and invoice get
    "and the payment schedule". `permissionPageData.test.ts` gets "Payment Schedule" in its list
    of what the accountant is granted, on purpose.
- **`dataDictionary.ts`.** The rule "Paid, balance and amount due", `PaymentInstallments.due_date`
  and `due_on_signing` say the date "never moves"; they now say: written once by the database,
  and afterwards changed only by an admin or an accountant, to any date. The new schedule Log
  rows are not a table, so the column snapshot does not change.
- **The first-installment spec.** A one-line amendment note under its D4 and in its §8 pointing
  here.

## 4. Behaviour scenarios (Playwright, written, not run)

- **S1 (accountant).** Billing shows Edit schedule. A 50 / 50 schedule becomes 30 / 70 and Save
  closes the window; the table shows 30 / 70 and the Log has two "Installment Changed" rows.
- **S2 (accountant).** In the Edit schedule window the first row's date is set to Dec 15 and the
  table shows it. The Log has "Updated: First Installment Date". On a signed quote the signature
  is voided (D10).
- **S3 (admin).** On `/edit` the first row has a date field. Set a date and Save the quote;
  Billing shows it and the Log has the first-date row.
- **S4 (account manager).** On `/edit` the first row is the text; Billing shows no Edit
  schedule.
- **S5 (admin, a quote never booked).** Set a date on a quote that reads "On signing", then set
  the status to Booked: the date is the one chosen.
- **S6 (accountant, signed booked quote).** Change a percentage: the signature is void, the
  status is `unsigned_changes`.
- **S7 (viewer).** The schedule is read-only on Billing: no Edit schedule.
- **S8 (accountant, an event with no schedule).** Billing shows Set up schedule; Save creates the
  rows and the first row is marked.

## 5. Tests

Written first (red, then green). Vitest:

- `getQuotesBookingsCapabilities`: `editPaymentSchedule` for admin, accountant, both, account
  manager, viewer, developer, driver, maintainer, an unknown role.
- `scheduleDiff`: with `firstDateEditable`, a changed non-empty date on the marked row is an
  update, an empty date is not, an unchanged date is not; without the option nothing changes.
- `scheduleLog` (new, pure): the texts, add, remove, change, a currency-only change, no date,
  fractional percentages, and the three cases of the first row (date, percentage, both).
- `saveScheduleFromBilling`: one transaction for the writes and the rows, a blocked removal writes
  nothing, nothing changed writes nothing.
- The editor window: the first-row date field only with `firstDateEditable`, an empty field is
  never written, the delete button of the first row is always off.
- `BillingTab`: Edit schedule by capability, nothing beside the first date for anyone; Set up
  schedule in the empty state.
- `LogTab`: titles and details of the new rows. `permissionPageData.test.ts`: the new row.

SQL test `supabase/tests/payment_schedule_admin_accountant.test.sql`, through `docker psql` in a
rolled-back transaction with a mutation check on the guard, the policies and the voiding trigger:

- an accountant-only user inserts, updates and deletes installments of any event; an account
  manager still does so only on their own events; a viewer and a maintainer do not;
- the guard: an account manager is refused (42501) the date of a marked row, an insert of a marked
  row with a date, and unmarking; the same account manager changes a percentage and another row's
  date; admin and accountant change the date; a user who is account manager and accountant passes;
  the fill of the first date (a `SECURITY DEFINER` path) is not refused;
- a first-date change moves neither hash but voids the active signature and moves the booked event
  to `unsigned_changes`, for an accountant and an admin, as a percentage or another date does; the
  fill at the first booking and a correction made straight in the database void nothing;
- the accountant's Log row is accepted;
- the older SQL tests that touch schedules, hashes and signatures still pass.

## 6. Files

Counted (14, over the cap of 10 because the rule is one logic, as agreed for earlier specs):

- `supabase/migrations/20261202120000_payment_schedule_admin_accountant.sql`
- `src/features/userAccess/logic/getQuotesBookingsCapabilities.ts`
- under `src/features/quotesAndBookings/`: `utils/scheduleDiff.ts`, `utils/scheduleLog.ts` (new),
  `db/paymentInstallments.ts`, `db/saveScheduleFromBilling.ts` (new),
  `db/logEventChanges.ts`, `db/updateQuoteEvent.ts`,
  `components/createQuote/modals/PaymentScheduleEditorDialog.tsx` (new),
  `components/createQuote/modals/EditPaymentScheduleModal.tsx`,
  `components/createQuote/CreateQuoteForm.tsx`, `components/quoteDetail/tabs/BillingTab.tsx`,
  `components/quoteDetail/tabs/BillingScheduleDialog.tsx` (new),
  `components/quoteDetail/tabs/LogTab.tsx`.

Not counted: this spec, the tests, the e2e files, `permissionPageData.ts`, `dataDictionary.ts`, the
amendment note. `database.types.ts`, `AppSchema.ts`, the seed and `sync_rules.yaml` are not edited.

## 7. Edge cases and error handling

- **Any date.** Any valid date is accepted: in the past, after the event, earlier than the second
  installment's date (D3 of the first-installment spec already allows that order).
- **An empty date is never written.** Clearing the field changes nothing. There is no way back to
  "On signing" once a row has a date, other than choosing another date.
- **A date set before booking stays** (D2), and the first booking writes nothing.
- **The numbers move at once.** A changed first date moves Collections, AR and the KPI as the
  data says. An earlier date can make an unpaid first payment due now and open a Collections task;
  a later one can close it.
- **Signed quotes.** An accountant's or admin's change of a percentage or of another date voids the
  active signature and moves a booked quote to `unsigned_changes` until the client signs again;
  no email is sent and no warning is shown (as for an admin today). The first date voids it too
  (D10); the day the database writes at the first booking, and a correction made straight in the
  database, void nothing.
- **A paid installment.** Nothing stops a change of the percentage of a row that already holds a
  payment, as for an admin today; the payments are allocated by date as they are now.
- **Offline.** The schedule and its Log rows are saved locally and uploaded together.
- **Upload refused.** If the database refuses (an old device of an account manager, a role removed
  meanwhile), the connector discards the change and tells the user.
- **Percentages that do not add to 100.** The window's own validation runs first, as today.
- **Stale window.** Two people editing the same row: the last save wins per row, as today.
- **Two roles at once.** An account manager who is also an accountant has both; the guard lets
  them through.

## 8. Out of scope

- The account manager's rights: unchanged, and the first date stays closed to them.
- Spec 05 of the event change log (schedule rows on `/edit` for the other fields). It is still a
  draft; when it is approved it reuses the types and the text built here.
- A way to clear the first date back to "On signing".
- Any change to `booked_at`, the Booked date button, the sign route, the hash formula, the fill
  rule, Stripe, QuickBooks, or the other roles (developer, viewer, driver, maintainer).
- A warning before a change voids a signature.
- Moving an installment to another event, and any column of `PaymentInstallments` other than the
  date, the percentage, the currency and the mark.

## 9. What the build found, and how it differs from the text above

Found while building, and handled inside the approved decisions (none of them moves a choice the
author made):

- **One batch, not `typedWriteTransaction`.** The writes of the schedule and its Log rows are
  known in advance, so they go through `typedExecuteBatch`, the helper `recordManualPayment`
  already uses: one write transaction, all or nothing, as §3.3 wants. `syncPaymentInstallments`
  used to write the schedule one statement at a time; it is now one batch for every caller, so
  the edit page and quote creation also save a schedule atomically.
- **`QuoteDetailView.tsx` is not touched.** It already hands the whole capability object to the
  Billing tab, so the new flag arrives by itself; the tab's `can` type names it.
- **`BillingScheduleDialog.tsx` is a new thin wrapper** (§3.4 said "the Billing tab is the second
  wrapper"): it feeds the stored rows to the shared editor and writes with
  `saveScheduleFromBilling`. It is loaded only when Edit schedule is clicked.
- **Edit schedule is held back until the event's currency is known.** The Billing tab already
  tracks that for payments (`currencyResolved`); the save writes the currency on every row, so the
  button is disabled until it is. Not hidden, so the layout does not jump.
- **The empty state keeps its text** ("No payment schedule set. Edit the quote to add
  installments.") and gains the Set up schedule button for the two roles, as §3.4 says; the text
  still names an action only an admin can take on the edit page. Left as it was.
- **The date cell held the pencil** (removed by D9, §9.1): its accessible name was the date followed
  by the button's name, so four locators of `firstInstallmentOnSigning.admin.spec.ts` matched the
  date only. They are back to the whole name.
- **An old SQL test asserted the old rule.** `accountant_receivables.test.sql` had four
  assertions that an accountant cannot create, update or delete an installment; they are replaced
  by a pointer to this spec's test, and its plan is 40.
- **The window seeds its rows when it opens**, not on every change of its inputs: on the Billing
  tab the stored rows arrive from a live query, and re-seeding on each sync would erase what the
  accountant is typing.
- **The edit page logs only the first date** (D3, D7): `updateQuoteEvent` asks for the
  `first-date` rows, the Billing window for `all`.

### 9.1 Amendments of 2026-12-02 (D9, D10)

- **D9 removes code the commit `85163961` had added.** `FirstInstallmentDateButton` and
  `changeFirstInstallmentDate`, each with its test, and the pencil in `BillingTab` are deleted; nothing
  else used them. The first date's Log row is still written, by the Billing window and by the `/edit`
  save. The e2e scenarios S2 and S5 now go through the window.
- **D10 is in the same migration file as the rest.** The author wants everything in
  `20261202120000_payment_schedule_admin_accountant.sql`, which exists only in this checkout and in
  the unpushed commit `85163961`, so the file is edited in place and no second one exists. A local
  database that already applied the earlier text does not re-run an edited file: `npx supabase db reset`
  applies the whole file.
- **D10 reaches existing data in no way.** The trigger acts on a change made from now on; no signature
  is touched by the migration.
- **The SQL test** builds its signed events with a helper; it has 52 assertions (was 42) and is
  mutation-checked with three breaks of the new trigger (a no-op, no role check, no check that the
  date was set) as well as the earlier breaks of the guard and the policies.
- **The hash did not change.** The first date is still outside both quote hashes, so a first-date
  change moves neither; the voiding is the trigger's, which is why a signature made again afterwards
  is valid against the same hash.
