# Work tracker closing: a week with a QuickBooks bill is locked

Status: **Approved** 2026-12-21 and **implemented**; D20 to D24 were added 2026-12-22 after the
production-readiness check (§9 lists what the build found). 0 open decisions (all answered, §1).
Branch: `q4-sprint6-backlog`.
Builds on: [accountant-work-trackers.md](accountant-work-trackers.md) (the accountant reads
trackers, marks weeks Ready for Payment and creates the bill),
[repair-work-tracker.md](repair-work-tracker.md) (the maintainer's trackers),
[work-tracker-line-item-qty-decimal.md](work-tracker-line-item-qty-decimal.md) (line items).

## 0. The request

The task, "Closing a work tracker" (author's words, translated): "After the invoice for a work
tracker about completed work is issued, the possibility of editing it must be blocked."

The accountant's note: "If this is not possible or management feels they should be able to edit
after, can a notification be sent to finance@bleacherrentals.com?"

The accountant then answered two questions (relayed by the author, 2026-12-21):

- Should the accountant also be able to unlock and edit a billed tracker? **No**, only admins.
- Is the bill the right moment to lock? **Yes**, "locking when the bill is created is perfect".

What "the invoice" is in the code: the QuickBooks **bill** of a driver's week, stored as
`WorkTrackerGroups.qbo_bill_id`. A group is one driver's pay for one Monday to Sunday week. The
bill is made of every work tracker of that driver in that week, of any status.

**The rule, in one paragraph.** From the moment a week has a bill, every work tracker of that week
is locked: nobody edits, deletes, releases or changes the status of it, and nobody adds a tracker
to that week or moves one into it. An administrator can unlock one tracker for one Save by giving
a reason. Every such Save is recorded in the database and emailed to finance@bleacherrentals.com,
and the week is marked **Bill needs update** if the change touches what the bill holds, until the
accountant updates the bill.

## 1. Decisions (all taken by the author)

**D1. Who may unlock.**

- User's answer: **administrators only.** The accountant, account managers, maintainers and
  drivers cannot (the accountant's own answer, §0).

**D2. When a week becomes locked.**

- User's answer: **when the bill is created.** Not at Ready for Payment, not at Paid.
- Consequence recorded: the key is "the group has a `qbo_bill_id`", not its `status`. After a
  failed Update Bill the status is `qbo_bill_error` but the bill still exists in QuickBooks, so
  the week stays locked.

**D3. What is blocked in a locked tracker.**

- Options: everything; only what changes the bill (pay, date, driver, type, addresses, line
  items, delete) while notes, driver status, Release and inspections stay free.
- User's answer: **everything, without exception** (one exception was added by D8).
- Consequence shown before the answer was fixed: the driver in the mobile app cannot change the
  status of a tracker of a billed week, because the database refuses the write. **Amended by D25:
  the driver of the tracker can.**

**D4. Weeks without a QuickBooks bill** (a driver with no vendor; status Ready for Payment with
no bill).

- Options: not locked; locked from Ready for Payment as well.
- User's answer: **not locked, only a week with a bill.**

**D5. Weeks that already have a bill on the day of the release.**

- Options: all lock at once; only weeks billed after the release (needs a column with the date
  of closing and a data copy).
- User's answer: **all at once.** The rule is derived from `qbo_bill_id`, so there is no data
  copy and nothing to add to `supabase/seed.sql`.

**D6. How an administrator unlocks.**

- Options: a button on the tracker; a button on the week; no button, a reason asked at Save.
- User's answer: **a button on the tracker**, "Unlock to edit". The author then said what it
  does: the button is "purely front end"; when the admin presses Save the database opens for
  that write only and closes right after it.

**D7. How long an unlock lasts.**

- User's answer: **one Save.** There is no standing unlock in the database and no time limit.
  The record that opens the write is made inside the Save and closed at its end (§3.2, §3.3).

**D8. Bill of Lading.**

- Printing a BOL writes `bol_number` and `updated_at` into the tracker.
- Options: allow only that write; lock it too.
- User's answer: **allow only the BOL write**, for every role that can print it today.

**D9. A tracker added to a billed week, or moved into or out of one** (including a drag on the
Dashboard).

- Options: refuse everyone; an administrator may, with a reason.
- User's answer: **refuse everyone.** Moving a tracker out of a billed week is an edit of a
  locked tracker, so it needs the unlock (an administrator, with a reason). Moving one into a
  billed week is refused even to an unlocked administrator.

**D10. When the week gets "Bill needs update".**

- Options: after any unlocked edit; only after an edit that changes what the bill holds.
- User's answer: **only an edit that changes the bill.** The email to finance is sent after
  every unlocked Save, whatever it changed.

**D11. Addresses of the tracker.**

- Pickup and drop-off addresses are rows in `Addresses`, edited in place by a Save, and they are
  printed in the bill's line text.
- Options: guard `Addresses` too; guard only `WorkTrackers` (and its line items).
- User's answer: **only `WorkTrackers`.** `Addresses` is not touched (§7 lists what this leaves).
- Replaced on 2026-12-22 by D17 and D18, after the review showed the changes this left unrecorded.

**D12. How the email to finance is started and sent.**

- Options asked: a database trigger; the browser after Save; a daily cron. The author asked for
  "the simplest" and said the project is moving to the Google API instead of Postmark.
- User's answer: **the simplest**, which is the browser after Save: the app waits until its
  upload queue is empty and then calls one server route (the pattern of
  `requestInvoiceCheck`). It needs no address or secret in the database. The email is sent
  through the **Gmail API**.
- Sender, User's answer: **from the administrator who edited**, from their own mailbox.
- What this gives up, said before the answer: if the tab is closed before the upload ends, no
  email is sent; the record stays in the table with `emailed_at` empty (§7).

**D13. What the email says.** Told to the accountant, and not changed here: who changed what
(was → now) and why.

**D14. Try Again and Create on a week that already has a bill** (added 2026-12-22, after the
review of the build). After a failed Update Bill the week window shows both buttons; they called
the route with no bill id, so QuickBooks got a second bill, and its id could no longer be saved.

- Options: update the same bill (the route reads its current version from QuickBooks); refuse
  ("the week already has a bill"), leaving the bill to be fixed by hand in QuickBooks.
- User's answer: **update the same bill.**

**D15. The maintainer's window** (added 2026-12-22, after the second review). A maintainer
cannot read `WorkTrackerGroups`, so their window showed a billed tracker unlocked and the
database refused the Save only at upload.

- Options: sync the billed weeks to the maintainer; leave it to the database's refusal.
- User's answer: **the maintainer sees the week's bill, so their window locks too.**
- Built as one query in `../br_powersync/config/sync_rules.yaml`: the groups whose
  `qbo_bill_id` is set, whole rows. No policy or migration changes: the app reads the week from
  the local database, and Postgres still refuses a maintainer's read of the table.

**D17. An address the tracker shares** (added 2026-12-22, after the third review). Auto Generate
gives a tracker the event's own address row.

- Options: the billed tracker keeps the old address while the event changes; the event's address
  cannot be changed while a billed tracker uses it.
- User's answer: **the tracker keeps the old address.**
- Built as copy-on-write: when the text of a shared row changes, each billed tracker on it first
  gets a copy of the row as it was. Nothing is copied ahead of time, so there is no backfill.

**D18. The tracker's own address** (added 2026-12-22). A change of it was neither refused without an
unlock nor recorded after one, and the email then said the bill was not affected.

- User's request: fix both, and name addresses in the email, never by their id.
- Built: it is locked like the tracker. A row only a billed tracker uses changes only under an
  open unlock; the change is recorded and marks the week. An address is compared and recorded by
  its line of text (street, city, state, zip), so a Save that copies a shared row without changing
  it records nothing. Coordinates, place id and country are not locked.

**D19. A billed week with no work trackers left** (added 2026-12-22). Update Bill answered "No work
trackers found", so the bill and the flag stayed.

- Options: the same bill becomes $0; the bill is deleted in QuickBooks and the week unlocks.
- User's answer: **the same bill becomes $0.**
- Built: one $0 line, "No work trackers this week", on the account, tax code and class of the line
  the bill already has. The week stays billed and locked.

**D20. A tracker changed while the bill is being made or updated** (added 2026-12-22). The route
read the trackers, waited for QuickBooks and then cleared "Bill needs update": a Save made in
between was on neither.

- User's request: fix it.
- Built: before reading the trackers the route takes a snapshot of what the bill holds
  (`work_tracker_bill_snapshot`: each tracker's id, pay, type and the two address lines). After it
  has saved the bill, `settle_work_tracker_bill` locks the group and sets the flag to "the week
  differs from the snapshot". Both functions are for the server only. When they differ the window
  says to press Update Bill; when the check itself fails the route answers 500 and says the same.

**D21. An email the browser did not send** (added 2026-12-22; replaces "no daily retry" of D12).

- Options: a daily job; refusing to close the window until the email is out; leaving it.
- User's answer: **a daily job.** The browser still sends at once. Once a day
  `GET /api/cron/locked-edit-notices` sends every record with changes and no `emailed_at`, from the
  mailbox of the administrator who made it. A delay of up to 24 hours is accepted.

**D22. How long an unlock lasts at most** (added 2026-12-22; amends D7).

- Options: two minutes from the moment it reaches the server; no limit, as before.
- User's answer: **two minutes.** Offline work keeps working, because the two minutes start at the
  server. Within them a direct request can write more than once; every write is recorded and is in
  the email.

**D23. Clearing "Bill needs update"** (added 2026-12-22). An account manager could clear it with a
direct request.

- User's request: fix it.
- Built: no user changes the flag in either direction. Only the database sets it and only the
  settlement of D20 clears it.

**D24. A tracker saved before line items existed** (added 2026-12-22). It has pay and no lines, and
a Save writes the lines' total as the pay, so an unlocked Save zeroed it.

- User's request: fix it.
- Built: such a tracker opens with its pay as one Custom line, "Pay saved without line items".
  Setup and Teardown it already asks for get $0 lines, so nothing is added on top. It applies to
  every tracker, locked or not. Save waits until the lines have loaded.

**D25. The driver's own writes in a billed week** (added 2026-12-23, after the pre-release
review; amends D3).

- Found: the mobile app uploads up to 500 queued writes as one batch and drops the whole batch on
  a refusal, so the refusal of D3 could silently lose inspections, photo rows and damage reports
  queued after it. On that day billed weeks held 56 unfinished trackers of 12 drivers.
- Options: the database lets the driver write what the app writes; the app is changed to drop only
  the refused write (installed versions would keep the old behaviour).
- User's answer: **the database lets it through.** The driver of the tracker changes the status
  and its moments, links the inspections, sets the bleacher actually taken and its reason, and
  writes the Bill of Lading number. None of it is on the bill. Everything else, and everybody
  else, is judged as in D3.
- Migration: `20261224150000_work_tracker_billed_week_driver_status.sql`.

## 2. Research findings (checked 2026-12-21 on the code and the migrations)

**The bill.** [create-bill/route.ts](../../src/app/api/quickbooks/create-bill/route.ts) reads
`WorkTrackers` by `driver_uuid` and `date` in the week, with no filter on status. It sums
`pay_cents`, prints each line as "From <pickup> to <drop-off>" (street and city from `Addresses`),
takes the QuickBooks account from the tracker's type and the class from the drop-off state. It
writes `qbo_bill_id` and `status = qbo_bill_created` on the group afterwards. Update Bill is the
same route with `billId` and `syncToken`, and only the accountant, an admin or an account manager
presses it (button in `WorkTrackerGroupModal`, shown when the status is `qbo_bill_created`). So
the bill depends on: `pay_cents`, the type, the two addresses, and which trackers are in the week
(driver and date). A tracker's notes, status, bleacher and line items by themselves do not reach
it (the line items reach it through `pay_cents`, which the modal overwrites on Save).

**The group.** `WorkTrackerGroups` has `qbo_bill_id`, `status`, `is_paid`. Its update policy
(`rbac_update`) lets admin, account manager and accountant change any column, so today anyone of
them can set `status` back to `draft`, and nothing stops a delete of a group that has a bill once
its trackers are gone. A tracker is assigned to its group by the trigger
`assign_worktracker_to_group` from `driver_uuid` and `date`. Nothing in the app clears
`qbo_bill_id`.

**The trackers.** The policies of `WorkTrackers` (since `20260617200000`) check only the role:
admin and account manager write; a driver updates their own; a maintainer writes the type
Repair / Maintenance (`20261211120000`). The zone and author limits of
[canEditWorkTracker.ts](../../src/features/userAccess/logic/canEditWorkTracker.ts) are in the
app only. The paths that write a tracker: the modal Save, the modal Delete, a Dashboard drag
(`moveWorkTracker`), Release All, the Bill of Lading button, Auto Generate (insert, and a bulk
delete of its drafts), and the driver's mobile app. The server writes (delivery proof, the
daily cron) use the service role.

**One Save is several writes.** `saveWorkTracker` (addresses, tracker, a notification) is one
local transaction; `syncWorkTrackerLineItems` (delete all lines, insert them again) is another.
Delete is a notification insert and then the tracker delete; the lines go with it by cascade.

**How writes reach Supabase.** [BackendConnector.ts](../../src/lib/powersync/BackendConnector.ts)
sends each statement as its own request, in order. So the database cannot see "one Save" as one
transaction. A refusal that is fatal (`42501`) discards the **rest of that local transaction** and
shows a toast; the transactions after it still upload.

**Guards that exist.** `guard_work_tracker_is_paid` (`20261003120000`) is the pattern: a trigger
that checks only `current_user = 'authenticated'`, so migrations, the service role and the
backfills pass. A policy or trigger subquery runs with the caller's rights, so a guard that reads a
table the role cannot read is dead: it must call a `SECURITY DEFINER` helper (the lesson of
`20261211120000`).

**Email.** `FINANCE_EMAIL` is already a constant in
[sendTriggerEmail.ts](../../src/features/automaticEmails/server/sendTriggerEmail.ts). The route
[gmail/send](../../src/app/api/gmail/send/route.ts) sends from the signed-in user's mailbox
through domain-wide delegation (`getDelegatedAccessToken`, `buildRawMessage`, `sendRawMessage`)
and applies the development allowlist (`guardEmailRecipients`).
[requestInvoiceCheck.ts](../../src/features/quotesAndBookings/utils/requestInvoiceCheck.ts)
has `waitForEmptyUploadQueue`, the wait that precedes a server call after a Save.

## 3. Design

### 3.1 The lock, defined once

A tracker is **locked** when it has a `driver_uuid` and a `date` and the group of that driver for
the Monday of that date has a non-empty `qbo_bill_id`. The same test is written twice, because
the database is the gate and the app only shows it: a SQL helper (§3.2) and a TypeScript function
(§3.3). Both read only `driver_uuid`, `date` and the group's `qbo_bill_id`.

### 3.2 Database: `supabase/migrations/20261224130000_work_tracker_billed_week_lock.sql`

One migration (numbered after the newest one on `main`; renumber if `develop` moves). No data copy.

**New table `WorkTrackerLockedEdits`: one row per unlocked Save.**

- `id` (uuid, primary key), `created_at`.
- `work_tracker_uuid` (uuid, no foreign key: the Save may delete the tracker).
- `worktracker_group_uuid` (uuid, foreign key to the group, `on delete restrict`).
- `edited_by_user_uuid` (foreign key to `Users`), `reason` (text, not empty after trimming).
- `changes` (jsonb, default `[]`): written by the database, §below.
- `bill_changed` (boolean, default false): true when a change touched what the bill holds.
- `closed_at` (null while the Save is running), `emailed_at` (null until the email is sent).
- Row level security on. Admin only: select; insert with `edited_by_user_uuid` equal to
  `get_current_user_uuid()`; update of his own row while `closed_at` is null. No delete policy.
  The server (service role) sets `emailed_at`.
- A guard trigger on the table, for `authenticated`: an insert must come from an admin, with
  `closed_at`, `emailed_at` and `bill_changed` empty, `changes = []`, and a group that is the
  billed group of that tracker; an update may only fill `closed_at`, nothing else.

**New columns on `WorkTrackerGroups`:** `bill_needs_update boolean not null default false`.

**Helpers (`SECURITY DEFINER`, `set search_path = public`):**

- `work_tracker_week_is_billed(driver, date)`: true when the group of that driver and week has a
  `qbo_bill_id`; false for a null driver or date.
- `work_tracker_open_unlock(tracker)`: the id of the caller's open row for that tracker, if the
  caller is an admin and a row with `closed_at is null` and `edited_by_user_uuid` equal to the
  caller exists; else null.
- `record_locked_edit(unlock, change jsonb, bill_changed boolean)`: appends the change to the
  row; when `bill_changed`, sets the row's `bill_changed` and the group's `bill_needs_update`.
  It refuses a direct call (`pg_trigger_depth() = 0`), from anyone: only the guards write the
  record. The grant cannot be revoked instead, because the guards run with the caller's rights.

**The guard on `WorkTrackers`** (`BEFORE INSERT OR UPDATE OR DELETE`, per row, not
`SECURITY DEFINER`, skipped when `current_user <> 'authenticated'`, error code `42501`):

- **Insert:** the week of `NEW` is billed: refuse (message A).
- **Update:**
  - only `bol_number` and `updated_at` differ: allow (D8).
  - the week of `NEW` is billed and it is not the same driver and week as `OLD`: refuse
    (message A). This is a move into a billed week.
  - the week of `OLD` is billed: allow only with an open unlock (`work_tracker_open_unlock`),
    else refuse (message B). When allowed, call `record_locked_edit` with
    `{"table":"WorkTrackers","op":"update","fields":{col:{from,to}}}` for each changed column
    except `updated_at`, `status_changed_at`, `pickup_time`, `dropoff_time` and
    `worktracker_group_uuid`.
  - The two address columns are recorded as `pickup_address` / `dropoff_address`, the line of
    text before and after, and only when the text differs (D18).
  - `bill_changed` is true when `pay_cents`, `work_tracker_type_uuid` or the text of an address
    changed, or the driver or the week changed (the tracker leaves the bill).
- **Delete:** the week of `OLD` is billed: allowed only with an open unlock; recorded as
  `{"table":"WorkTrackers","op":"delete","row":{...}}` with `date`, `driver_uuid`, `pay_cents`,
  `work_tracker_type_uuid`, `status`, `bleacher_uuid`; `bill_changed` is true.
- Message A: "A work tracker cannot be added to or moved into a week that already has a
  QuickBooks bill."
- Message B: "This work tracker is locked: its week already has a QuickBooks bill. An
  administrator can unlock it."

The guard calculates the week from `driver_uuid` and `date` itself, so it does not depend on the
order of the triggers that assign the group.

**The guard on `WorkTrackerLineItems`** (insert, update, delete; same skip rule): the tracker's
week is billed and the caller has no open unlock for it: refuse (message B); with one, record
`{"table":"WorkTrackerLineItems","op":...,"row":{type,qty_decimal,unit_amt_cents,description}}`,
and for an update also `"was"` with the same four fields (so the email can show before and after).
A line item whose tracker does not exist is allowed: that is the cascade of a delete that the
tracker's own guard already judged. The line items do not set `bill_changed`; their sum reaches
the bill through `pay_cents`.

**The guard on `WorkTrackerGroups`** (for `authenticated`): a group with a `qbo_bill_id` cannot
be deleted; `qbo_bill_id` cannot be changed once set (setting it from empty, or writing the same
value, is allowed: that is what Create and Update Bill do); its `driver_uuid` and `week_start`
cannot change either, because the lock is found by those two; `bill_needs_update` cannot be changed
by a user at all (D23). These close the ways round the lock that the group's open policy gives
today.

**Settling a bill (D20):** `work_tracker_bill_snapshot(group)` and
`settle_work_tracker_bill(group, billed)`, both `SECURITY DEFINER` and executable by the service
role only.

**The unlock expires (D22):** `work_tracker_open_unlock` ignores a row older than two minutes, and
the guard on `WorkTrackerLockedEdits` sets `created_at` itself.

### 3.3 App

**One function says whether a tracker is billed.**
`src/features/workTrackers/logic/workTrackerBilledWeek.ts`: the Monday of a date, and
`workTrackerLockState({ billed, isAdmin, unlocked })` returning `open`, `locked` or `unlockable`.
`src/features/workTrackers/hooks/useWorkTrackerWeekBilled.ts` reads `WorkTrackerGroups` with
`useTypedQuery` for a driver and a date, so the window reacts when the bill appears.

**The modal** ([WorkTrackerModal.tsx](../../src/features/workTrackers/components/WorkTrackerModal.tsx)):

- `canEdit` becomes: what it is today, and not locked (unlocked by the administrator counts as
  not locked). Every field, the Line Items tab, Save, Delete and Release follow `canEdit` as they
  do now, so they are read-only for every role.
- A banner on a locked tracker: "This week has a QuickBooks bill, so this work tracker is
  locked."
- For an administrator the banner has the button **Unlock to edit**. It opens a small dialog:
  "Its week already has a QuickBooks bill. Your change will be recorded with your reason and
  emailed to finance@bleacherrentals.com. The unlock lasts for one Save." with a required
  Reason field and the buttons Unlock and Cancel. Unlock writes nothing: it keeps the reason in
  the window's state and makes the fields editable. Closing the window drops it.
- The banner then reads "Unlocked by you for one Save. Reason: …".
- The tracker's **new** driver and date are also looked up: when that driver's week already
  has a bill and it is not the tracker's own week, Save is disabled with "<driver>'s week of
  <Monday> already has a QuickBooks bill, so a work tracker cannot be added to it or moved into
  it." This covers a new tracker as well.

**Save and Delete under an unlock** go through `withLockedEdit(reason, trackerId, fn)` in
`src/features/workTrackers/db/workTrackerLockedEdit.ts`:

1. A local transaction inserts the `WorkTrackerLockedEdits` row (the reason, the user, the
   tracker, its group).
2. `fn` runs: the existing `saveWorkTracker` and `syncWorkTrackerLineItems` (or the existing
   delete), unchanged.
3. In a `finally`, a local transaction sets `closed_at`, even if `fn` threw.
4. After the Save succeeded, `notifyFinanceOfLockedEdit(id)` waits with
   `waitForEmptyUploadQueue` and calls the route of §3.4. A failure of the call shows a toast:
   "The change was saved, but the email to finance could not be sent." and changes nothing else.

The queue uploads these transactions in order, so the open row exists in Supabase before the
tracker write reaches the guard, and the close comes last.

**Where else a locked tracker must be handled** (because the database refuses everyone, the app
has to stop offering it, or a whole local transaction would be discarded):

- **Dashboard drag** (`moveWorkTracker`, `WorkTrackerDragManager`): a locked tracker cannot be
  dragged (toast "This work tracker is locked: its week has a QuickBooks bill."), and a drop
  into a day that falls in a billed week of the tracker's driver is refused the same way.
  `canEditWorkTrackerByUuid` returns false for a billed tracker for everyone, administrators
  included, because a drag carries no reason.
- **Release All** (`releaseAllDraftWorkTrackers`): trackers of a billed week are left out. On the
  driver's week page the button is disabled for such a week, with the reason as its tooltip.
- **Auto Generate:** `writePlan` does not insert a trip into a billed driver-week, and the bulk
  delete of the model's drafts leaves the drafts of a billed week in place. Both count the
  trackers they skipped.
- **The mobile app** is not in this repository: the database refuses a driver's write to a
  tracker of a billed week (D3), except what D25 lists.

**"Bill needs update".**

- `AppSchema.ts` gets `bill_needs_update` on `WorkTrackerGroups` and the new table (as a
  written table). `useDriversForWeek` and `DriverWithMeta` carry the flag.
- [PaymentStatusButton.tsx](../../src/features/workTrackers/components/PaymentStatusButton.tsx):
  when the flag is set, the label is **Bill needs update** (amber), whatever the week's status,
  except `qbo_bill_creating` (changed 2026-12-22, §9: Mark as Draft, Ready for Payment and a
  failed update hid it, while the bill still did not match).
- `WorkTrackerGroupModal`: a line above Update Bill: "A work tracker of this week was changed
  after the bill was made. Press Update Bill so the bill matches."
- The create-bill route, after saving `qbo_bill_id` and the status, settles the flag (D20).
- The create-bill route reads the week's `qbo_bill_id` by driver and week, never from the
  request. A week that has one is only ever updated (D14): when the request brings no version of
  that bill (Try Again, Create), the route reads its `SyncToken` from QuickBooks first; when
  QuickBooks cannot give the bill back, nothing is sent and the week gets `qbo_bill_error`. The
  response says `updated`, the window's button reads "Update QuickBooks Bill" and the toast says
  the bill was updated.

### 3.4 The email

Route `src/app/api/work-trackers/locked-edit-notice/route.ts`, body `{ "unlockId": uuid }`:

1. Signed in, and an administrator (the same resolution as `requireEmailSender`, then the admin
   check); a company mailbox (as in `gmail/send`).
2. Read the row with the service role. Refuse (404) when it is missing, when it is not the
   caller's, when `closed_at` is empty (409), or when `emailed_at` is already set (409).
3. Claim it: `update ... set emailed_at = now() where id = ? and emailed_at is null`. If no row
   changed, answer 409 (a second tab or a retry must not send twice).
4. Build the message in `src/features/workTrackers/logic/buildLockedEditEmail.ts` (pure): the
   subject "Work tracker changed after billing: <driver>, week of <Monday>"; the body with who
   (name and email), when (America/Toronto), the driver, the week, the tracker, the reason, each
   changed field as "was → now" (driver, type and bleacher shown by name, read by the route;
   addresses come from the record as text), the line items before and after (the rows removed and the rows added), the
   total pay before and after, and the sentence "The week is marked Bill needs update." when
   `bill_changed` is true, or "This change does not alter the bill." when it is false. When
   `changes` is empty the body says so.
5. Recipients: only `FINANCE_EMAIL`, through `guardEmailRecipients` (in development it must be
   on the allowed list).
6. Send from the administrator's mailbox: `getDelegatedAccessToken` with the send scope and
   `sendRawMessage`. On a failure, set `emailed_at` back to null and answer 502, so the next
   Save or a retry can send it.

### 3.5 Permissions matrix and data dictionary (same commit)

`src/features/userAccess/permissionPageData.ts`:

- **Work Trackers:** the description gains the rule of §0 in two sentences; admin: "in a week
  with a QuickBooks bill can unlock one tracker for one Save with a reason; the change is
  emailed to finance"; account manager, maintainer, driver: "cannot change, delete, release or
  move a tracker of a week with a QuickBooks bill"; accountant and viewer unchanged (read-only).
- **Driver Payments & QuickBooks Bills:** a sentence for admin, account manager and accountant:
  a week shows "Bill needs update" after an administrator changes a locked tracker, and Update
  Bill clears it.

`src/features/analyticsMcp/dataDictionary.ts`:

- `WorkTrackerGroups`: the rule gains "A week is billed (and its work trackers are locked) when
  `qbo_bill_id` is set, whatever the status"; `bill_needs_update` is described.
- New entry `WorkTrackerLockedEdits` (required by `npm run tc`): what a row is, that `changes`
  and `bill_changed` are written by the database, and that rows with `emailed_at` empty were
  never emailed. Run
  `npx vitest run src/features/analyticsMcp/dataDictionary.columns.test.ts -u` for the columns.

**The daily job (D21).** `src/app/api/cron/locked-edit-notices/route.ts`, `GET` with
`Bearer CRON_SECRET`, scheduled in `vercel.json` at 12:00 UTC. It takes the records with
`emailed_at` empty and `changes` not empty that are closed, or older than two minutes; for each it
claims, sends and releases on failure, as steps 3 to 6 above. A record whose editor has no company
mailbox is logged and left.

## 4. Behaviour scenarios (Playwright, written, not run: 1 to 3 only, §9)

The admin session does not run locally, so the specs follow the `*.admin.spec.ts` and
`*.am.spec.ts` names and are written, not run.

1. **Locked for an account manager.** A tracker in a week with a bill opens read-only with the
   banner, no Unlock button, no Save, no Delete.
2. **Admin unlocks and saves.** The admin presses Unlock to edit, gives a reason, changes the
   pay, saves. The week then shows Bill needs update.
3. **Admin unlocks and cancels.** Closing the window after Unlock writes nothing; the tracker is
   locked again on reopening.
4. **Add into a billed week.** A new tracker for that driver on a day of that week cannot be
   saved: the message of §3.3 is shown, for the admin too.
5. **Dashboard drag.** A locked tracker does not drag; a drop into a billed week is refused.

## 5. Tests

**SQL** (`supabase/tests/work_tracker_billed_week_lock.test.sql`, run through docker `psql` inside
a rollback, in the shape of `accountant_work_trackers.test.sql`), each as the real role:

- admin without an unlock, account manager, accountant, viewer, driver, maintainer (a Repair /
  Maintenance tracker): update and delete refused in a billed week; allowed in an unbilled one.
- admin with an open unlock: update allowed, `changes` filled, `bill_changed` right for each of
  `pay_cents`, type, a drop-off address, a date inside the week (false), a date outside it (true).
- insert into a billed week refused for the admin; a move into one refused; a move out needs the
  unlock.
- `bol_number` and `updated_at` only: allowed for an account manager.
- line items: refused without an unlock, recorded with one; the cascade of a delete is allowed.
- the group: delete with a bill refused; `qbo_bill_id` cannot change or clear; a billed group
  cannot move to another driver or week; `bill_needs_update` cannot be set by a user, can be
  cleared by an account manager.
- `record_locked_edit` cannot be called directly: by the unlock's admin, a driver or `anon`.
- the unlock row: inserted only by an admin for himself; cannot be closed by another admin; only
  `closed_at` can change.
- the service role and a plain session (`postgres`) write freely.
- the helper `work_tracker_week_is_billed` answers for a driver who cannot read the groups.

**Vitest:** `workTrackerBilledWeek.test.ts` (the Monday of a date, the three lock states);
`workTrackerLockedEdit.test.ts` (open, then the work, then close, in order, and the close runs when
the work throws); `buildLockedEditEmail.test.ts` (every field type, empty changes, both
sentences); the route (not an admin, not the caller's row, open row, already emailed, development
allowlist, a failed send resets `emailed_at`); Release All and `writePlan` skip a billed week;
`canEditWorkTrackerByUuid` is false for a billed tracker; the matrix tests
(`permissionPageData.test.ts`) still pass.

Order: the SQL tests first (red), then the migration, then the logic and the app, as TDD.

## 6. Files

Counted: 14, over the usual 10, because the lock, its unlock record and its email are one logic
that cannot be cut without leaving a hole (the same reason as in the earlier specs).

1. `supabase/migrations/20261224130000_work_tracker_billed_week_lock.sql`
2. `src/features/workTrackers/logic/workTrackerBilledWeek.ts` (new)
3. `src/features/workTrackers/hooks/useWorkTrackerWeekBilled.ts` (new)
4. `src/features/workTrackers/db/workTrackerLockedEdit.ts` (new)
5. `src/features/workTrackers/components/WorkTrackerModal.tsx`
6. `src/features/workTrackers/db/workTrackerEditAccess.ts`
7. `src/features/dashboard/db/client/db.ts` and `src/features/dashboard/util/WorkTrackerDragManager.ts`
   (one change: the drag)
8. `src/features/workTrackers/db/releaseAllDraftWorkTrackers.ts`
9. `src/features/autoWorkTrackers/planner/writePlan.ts` and
   `src/features/autoWorkTrackers/db/modelTrackers.ts` (one change: skip billed weeks)
10. `src/features/workTrackers/components/PaymentStatusButton.tsx`
11. `src/features/workTrackers/components/WorkTrackerGroupModal.tsx`
12. `src/features/workTrackers/hooks/useDriversForWeek.ts`
13. `src/app/api/quickbooks/create-bill/route.ts`
14. `src/app/api/work-trackers/locked-edit-notice/route.ts` and
    `src/features/workTrackers/logic/buildLockedEditEmail.ts` (new, one change: the email)

Not counted: the spec, the tests, `database.types.ts` (`npm run gtl`, only when the local
database is current: a stale one would overwrite it), `AppSchema.ts`, `permissionPageData.ts`,
`dataDictionary.ts`. No change to `sync_rules.yaml` is expected: the group sync selects the whole
row, and nothing in the app reads the new table; check it with the bucket check before release.

## 7. Edge cases and error handling

- **A write is refused.** The upload connector discards the rest of that local transaction and
  shows its toast (§2). The app avoids offering the writes that would be refused (§3.3); the
  toast is the net.
- **The tab is closed before the upload ends, or the upload takes longer than the wait.**
  `waitForEmptyUploadQueue` polls every half second and gives up after 10 seconds (offline, a
  slow connection). The record and the writes upload later, but no email is sent: `emailed_at`
  stays empty. The toast of §3.3 is shown when the wait gives up, and the daily job sends it (D21).
- **A crash between the open and the close.** The row stays open and works for two minutes (D22),
  and every write under it is recorded. The daily job emails what it recorded.
- **The upload of one Save stops half way for more than two minutes.** The writes that arrive later
  are refused: the connector discards them and shows its toast, and the administrator unlocks and
  saves again.
- **Addresses** (D17, D18). An edit from another screen of a row an event or venue also uses goes
  through, and the billed tracker keeps its copy. Of a row only the tracker uses it is refused:
  the address window of Auto Generate says so before saving, and the database refuses it anyway.
  The server and migrations may correct such a row.
- **Two administrators.** Each unlock row belongs to one administrator and one tracker; neither
  opens the other's.
- **Bill creation in progress.** The lock starts when `qbo_bill_id` is saved, a few seconds after
  the request starts (`qbo_bill_creating`). A tracker edited in that window is found by the
  settlement of D20 and the week shows Bill needs update.
- **Update Bill after an error.** After a failed update (`qbo_bill_error`) the week stays locked
  and flagged; Try Again and "Update QuickBooks Bill" update the same bill (D14).
- **The bill is deleted in QuickBooks itself.** The route cannot read it, so nothing is sent, and
  the week cannot get a new bill from the app: `qbo_bill_id` can be cleared only in the database.
- **An administrator who is also an account manager** is judged as an administrator.
- **Development.** The email is blocked unless finance@bleacherrentals.com is on the allowed
  list; the toast of §3.3 then appears and the record stays.
- **No Gmail permission for the administrator's mailbox.** The route answers 502 with the
  message of `gmail/send` and resets `emailed_at`.

## 8. Out of scope

- A screen that lists the unlocked Saves: the table is read through the database and the
  analytics MCP only.
- Locking a week without a bill, or at Ready for Payment or Paid (D2, D4).
- The accountant, account managers or maintainers unlocking (D1).
- Changing the mobile app.

## 9. What the build found, and how it differs from the text above

Built 2026-12-21. Checks run: the SQL test file (63 assertions, all green; each of the four guards
was removed in turn and the file went red, so none of it is vacuous), `npm run tc`, the whole
Vitest suite (857 files, 12763 tests), Prettier on the touched files. Not run: Playwright (the
admin session does not run locally), and nothing was looked at in a browser.

- **Migration applied to the local database and `database.types.ts` regenerated** (`npm run gtl`
  on a database that was at the latest migration; the diff is only this feature's).
- **Line item updates carry `was`** (§3.2 above was amended): an updated line is both a "before"
  and an "after" row in the email.
- **A driver with trackers cannot be deleted**: the trackers' foreign key refuses it. A driver
  whose billed week has no tracker left can be, and the week goes with it: the cascade runs as the
  table's owner, so the group guard does not see it (checked 2026-12-22; an earlier version of this
  line said otherwise). A driver is made inactive, not deleted, so the app never does this.
- **Auto Generate:** `PlanWeekResult` gained an optional `inBilledWeeks` (trips left out), shown as
  one line under the result when it is above zero; runs made before have none. The bulk delete of
  the model's drafts keeps the drafts of a billed week (its SQL now excludes them; its test says
  so). Both are in `autoWorkTrackers`, so the count in §6 is 16 files rather than 14.
- **Release All** leaves out the drafts of billed weeks (`fetchBilledWeekKeys`).
- **Playwright:** scenarios 1, 2 and 3 are written
  (`billedWeekLock.admin.spec.ts`, `billedWeekLock.am.spec.ts`, with
  `helpers/billedWeekFixtures.ts`). Scenario 4 (add into a billed week) and 5 (the Dashboard
  drag) are not: the drag is a PixiJS canvas and the add starts from a Dashboard cell. Their rules
  are covered by the SQL test, by `billedWeekDragBlock` / `movesIntoBilledWeek` unit tests and by
  `canEditWorkTrackerByUuid` returning false for a billed tracker.
- **`sync_rules.yaml` unchanged**, as expected; the bucket check was not run (the rules live in
  `../br_powersync`).
- **The email's sender name** is the administrator's name from `Users`; the route refuses a
  non-company address, as `gmail/send` does. The email was not sent anywhere: the route's decision
  logic is tested with fakes, and Gmail and the allowlist were not exercised.
- **Review fixes, 2026-12-22:** the group guard now keeps a billed group's driver and week;
  `record_locked_edit` refuses a direct call; the create-bill route updates a week's existing bill
  instead of making a second one (D14). The SQL file has 69 assertions, all green, and the six new
  ones failed first. The route is tested with a fake QuickBooks
  (`route.existingBill.test.ts`); it was not run against the real one.
- **Fixes after the second review, 2026-12-22:**
  - _One bill per week._ The create-bill route records the bill on the week's own group even when
    the request names none, and refuses a week that has no group (409). A create carries a
    QuickBooks `requestid` made from the group id, so two requests at once make one bill (the
    second is retried while QuickBooks answers 425). The bill's private memo holds
    `Dash bill <group id>`, and before a create the route looks for a bill of that number and
    date carrying it, so a bill made but never saved here is updated, not made again. A bill that
    could not be saved answers 500 instead of success.
  - _Dashboard._ The window reads the tracker's stored driver and date itself, by id
    (`useWorkTrackerLock`): the Dashboard hands it only the bleacher and date, so it showed a
    billed tracker unlocked. Nothing is editable until the lock is known.
  - _"Bill needs update"_ shows in every week status but `qbo_bill_creating`.
  - A tracker with no date or driver can no longer be put into the group of a billed week.
  - Release All's preview counts only the drafts it will release; the driver's week page reads the
    week again when the synced group changes; the email says "(empty)" for an address with nothing
    in it, not its id.
  - Auto Generate neither offers to delete nor reports as deleted a draft of a billed week; Mark
    as Draft and Ready for Payment report a refusal instead of success for a role that may not
    change the week.
  - The maintainer gets the billed weeks through the sync rules (D15), which replaces
    "`sync_rules.yaml` unchanged" above. The rules must be deployed for it to work.
- **Fixes after the third review, 2026-12-22:** D17, D18 and D19. New SQL tests are in
  `supabase/tests/work_tracker_billed_week_address.test.sql`. Checked in the browser with Gmail
  and the QuickBooks sandbox: an unlocked change of both addresses emailed them in words; the
  tracker's own address was refused in Auto Generate while a venue's changed and left the tracker
  as it was; after its only tracker was deleted, Update Bill brought the same bill to $0.
  **Still open:** an admin, account manager or accountant can write a bill id onto a week that has
  none by a direct request.
- **Fixes after the production-readiness check, 2026-12-22:** D20 to D24, Release All disabled on a
  billed week, and the driver's line on `/permissions` (no inspection forms on a billed week). The
  SQL file of the lock has 84 assertions.
