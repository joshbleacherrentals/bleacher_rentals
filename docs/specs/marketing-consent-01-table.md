# Marketing consent 01 — the `MarketingConsents` table

Status: **IMPLEMENTED 2026-12-16** (approved the same day; SQL test 8 of 8 and 5 mutations red; the
migration is not applied to any database yet). Part 1 of 3 of
[marketing-consent-plan](marketing-consent-plan.md); the plan holds the decisions (D1 to D14) and the
facts. Nothing else of the series is needed to build this spec. One logic, one commit.

## 0. What this spec does

Adds the table that holds the proof of each marketing-email consent, with the rules that make it
append-only and readable by admin only (in RLS), and records its meaning in the data dictionary and the
permissions page. It writes no row: spec 03 does that.

## 1. Table

`public."MarketingConsents"`, one row per ticked box at a signing (plan D6, D14):

| Column                    | Type          | Rule                                                                                  |
| ------------------------- | ------------- | ------------------------------------------------------------------------------------- |
| `id`                      | `uuid`        | primary key, default `gen_random_uuid()`                                              |
| `contact_uuid`            | `uuid`        | not null, references `Contacts(id)`: the contact the page showed as client (D3)       |
| `email`                   | `text`        | not null, not blank: the contact's email at that moment, as stored on `Contacts`      |
| `consented_at`            | `timestamptz` | not null, default `now()`: the moment the server stored the record                    |
| `event_uuid`              | `uuid`        | not null, references `Events(id)`                                                     |
| `contract_signature_uuid` | `uuid`        | not null, **unique**, references `ContractSignatures(id)`: the signing it was made at |
| `language`                | `text`        | not null, `en` or `fr`: the language the customer saw (plan D4, D5)                   |
| `consent_text`            | `text`        | not null, not blank: the checkbox text exactly as shown                               |
| `sender_line`             | `text`        | not null, not blank: the sender line exactly as shown                                 |

- "From which quote or contract" is the **signature row** (`contract_signature_uuid`): consent can only
  be given on the Approve & Sign tab (D1), so the source is always a contract signing; the event is stored
  too, so a reader needs no join. There is no separate "source" column.
- The unique `contract_signature_uuid` makes a second record for the same signing impossible (D14).
- Index: `(contact_uuid, lower(btrim(email)))`, the lookup of spec 02.
- No IP address, no user agent (D8). No `updated_at`, no `deleted` (the row never changes, D9).

## 2. RLS and immutability

- `ENABLE ROW LEVEL SECURITY`.
- **One policy**, `marketing_consents_select`, `FOR SELECT TO authenticated`,
  `USING (public.get_user_roles() && '{admin}'::text[])`. It names no other table, so no subquery can run as
  the caller and be dead (see the memory note on policy subqueries). `anon` gets no policy and no grant.
- **No INSERT, UPDATE or DELETE policy.** The customer's browser never writes: the sign route does, with
  the service role. `REVOKE ALL ON "MarketingConsents" FROM anon, authenticated; GRANT SELECT TO authenticated;`
- **Immutable even for the service role:** a `BEFORE UPDATE OR DELETE` trigger raises
  `marketing consents are append-only`. `TRUNCATE` is revoked from every role the app uses. (Row-level
  security does not stop the service role; the trigger does. Correcting a wrong row therefore takes a
  migration that drops the trigger, on purpose.)
- A contact, event or signature that has consents cannot be hard-deleted (the foreign keys restrict).
  The app only soft-deletes them.
- **The Analytics MCP reads this table** (plan D10): `analytics_ro` already has default `SELECT` and
  bypasses RLS. This spec does **not** revoke it. Said once more on the permissions page (§5).

## 3. Types

- `database.types.ts` gets `MarketingConsents` (Row, Insert, Update, Relationships) through `npm run gtl`.
  **Run `git diff database.types.ts` after it** and keep only the new table's lines: the local database
  may lag and gtl overwrites the file from it.
- **No** `AppSchema.ts` row, no `PowerSyncDB` entry, no sync rules change (D11).
- A TypeScript type for a row's insert lives with spec 03 (`recordMarketingConsent`).

## 4. Data dictionary

[`dataDictionary.ts`](../../src/features/analyticsMcp/dataDictionary.ts):

- `MarketingConsents` (a new table without an entry breaks `npm run tc`):
  - `purpose`: "Proof that a customer ticked the optional marketing-email box (CASL) when signing. One
    row per ticked box, never edited or deleted. Not a flag on the contact."
  - `columns.email`: "The contact's email at the time of the tick; later changes of the contact's email do not touch it."
  - `columns.contract_signature_uuid`: "The signing the box was ticked at; the source of the consent."
  - `columns.language`: "en or fr: the language of consent_text and sender_line."
  - `columns.consent_text`, `columns.sender_line`: "Exactly what the customer saw."
  - `columns.consented_at`: "When the server stored the tick (UTC)."
- One entry in `BUSINESS_RULES` (topic "Marketing email consent"), with `source` naming files that exist:
  "A contact has consented to marketing email when MarketingConsents has a row for that contact_uuid with the
  contact's current Contacts.email (compared in lower case, trimmed). A row for an older email does not
  count. Rows are never changed, so an unsubscribe is not recorded here. Nobody ticks for a contact whose
  email is empty." `source`: the migration of this spec and the helper of spec 02.
- Run `npx vitest run src/features/analyticsMcp/dataDictionary.columns.test.ts -u` to accept the new columns.

## 5. Permissions page

[`permissionPageData.ts`](../../src/features/userAccess/permissionPageData.ts), a new entry in the category
"Data Access" (next to "Ask Claude About Our Data"), label **Marketing Email Consents**:

- description: when a customer signs they may tick an optional box to receive marketing email; the page
  records the proof; no page of the app shows it yet.
- admin: `read` (the database lets an administrator read the records; there is no screen); account manager,
  accountant, viewer, developer, maintainer, driver: `none` in the app, with the note that anyone who connects Claude
  to our data can still read the records, as every other table (this is what the user chose, plan D10).
- Nobody can add, change or delete a consent from the app; the customer adds one by ticking the box when signing.
- The existing note `ANALYTICS_DATA_NOTE` stays true (it lists only QuickBooks connection and the log as exceptions).

## 6. Tests (red first)

SQL, run through docker `psql` inside `BEGIN … ROLLBACK` (no host psql, no pgTAP):

1. A row with every column inserts as the service role.
2. A second row for the same `contract_signature_uuid` fails (unique).
3. `UPDATE` and `DELETE` fail for the service role (trigger) and for `postgres`.
4. As `authenticated` with the `admin` role the row is visible; with `account_manager`, `accountant`,
   `viewer`, `developer`, `maintainer`, `driver` and as `anon` there are zero rows.
5. `authenticated` and `anon` cannot `INSERT`, `UPDATE`, `DELETE`.
6. A blank `email`, `consent_text` or `sender_line`, and a `language` other than `en`/`fr`, fail.
7. Mutation checks: remove the trigger, then the unique index, then change the policy to `true`; each makes
   one of the tests above fail.

Vitest: the dictionary tests of §4 stay green; `npm run tc` is the check for the entry.

## 7. Edge cases

- **Local database behind.** `gtl` may drop columns of other tables: check the diff (§3).
- **An old migration already pushed?** None here: the migration is new and unpushed, so changes to it are
  edited in place (one migration for the feature), then `supabase db reset`.
- **Contact later soft-deleted.** The row stays (it is proof). The page of spec 02 will not offer a box to a
  deleted contact because the event no longer shows them.
- **Same contact, two emails.** Two rows over time; each is true for its own email.

## 8. Files

New: one migration `supabase/migrations/2026121…_marketing_consents.sql`, its SQL test, the entries above.
Changed: `database.types.ts`, `dataDictionary.ts` (+ its columns snapshot), `permissionPageData.ts`.
Deploy: the migration only. `../br_powersync` unchanged.
