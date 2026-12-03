# Sales office HST number

Status: **IMPLEMENTED 2026-11-30, uncommitted** (APPROVED 2026-11-30; tc and the full Vitest run
green, the SQL test 13 of 13; e2e written, not run; no live browser check). All 9 decisions D1 to
D9 are the user's answers; 0 open. What differs from the text below is in §12. One spec, one
logic, one commit. Branch: `q4-sprint-4-finance`.
It **replaces** the earlier plan and three specs `tax-number-*` (a number per province, typed on
`/quickbooks`, accountant access to that page): the accountant's answer made them unnecessary,
and they were deleted unmerged.
Builds on: [sales-office-payment-info](sales-office-payment-info.md) (the same kind of field on
the same form and document) and [quote-preferred-language](quote-preferred-language.md). Neither
is edited.

## 0. The feature in brief

**The request (user, 2026-11-30, translated).** At the stand-up Mike asked to show the company's
tax number on invoice and quote PDFs and on the customer's page, Canada only: "NO EIN number on
US invoice/quote PDFs. Just the number on everything Canadian. Nothing new on USA quotes."
The accountant's answer to the questions about provinces and taxes was: "i think english or
french it doesn't matter and only hst no other countries stuff. if address.country == 'CAD'
then display HST: 123456789RT0001. That's enough. Don't really care about other provinces yet."
The user then chose to store the number on the sales office.

- **Only an HST number.** No GST, QST, RST or PST, and nothing per province.
- It is a field of the **sales office**: one number per office, typed by an admin in the office's
  form, next to the phone.
- It is printed as `HST: 123456789RT0001` on the quote or invoice PDF, in the header under the
  phone, and on the customer's page, in the header under the phone, **when the quote is in CAD**.
- **How we work:** this spec exists twice: English in `docs/specs/`, and a full Ukrainian copy as
  an artifact (not committed). The user takes every decision; a question is asked, never guessed.
  A spec has no "readings to confirm".

## 1. Decisions taken by the user (2026-11-30)

- **D1, scope:** Canada only. A US document is not changed at all: no EIN, no new field, no new
  line, no new query.
- **D2, what:** one HST number per sales office. Nothing per province, no other tax kinds.
- **D3, where:** a new nullable text column `SalesOffices.hst_number`, synced by PowerSync, like
  `payment_info` and `phone`.
- **D4, when it is printed:** when the quote's currency is CAD and the office has a number. The
  currency is the one the document already has (the sales office's QuickBooks currency, the one
  amounts and payments use). It is **not** decided by `Addresses.country` (§2: the code is `CA`,
  not `CAD`, and it is empty for most events) and not by the venue's province.
- **D5, the format:** 9 digits, 2 uppercase letters, 4 digits (`123456789RT0001`), the rule the
  vendor's HST field already uses, kept in the database as well. An empty field means no number.
- **D6, who types it:** an admin only, in the sales office form, as every other field of the
  office. No permission changes.
- **D7, the line:** `HST: 123456789RT0001`, the same text in English and French, no space before
  the colon.
- **D8, where it is printed:** on the PDF, in the header, after the phone line (which is after
  the address). On the customer's page, in the header of the document only, under the phone and
  above the email. The "Make checks payable to" and "Questions" blocks of the payment tab are not
  touched. "The customer's page" is the public page `/quote/{id}`; Show Customer View and the
  frame on the Collections invoice page show the same document.
- **D9, the earlier plan is dropped:** the table of province tax codes, `/quickbooks`, the
  accountant's access to it and the three `tax-number-*` specs are not part of this work.

## 2. Research findings (2026-11-30)

- **Two offices exist** in the local database: Bleacher Rentals Florida LLC (USD) and Bleacher
  Rentals in Ontario (CAD). A QuickBooks connection gives each office its currency.
- **`Addresses.country` is unusable as a test.** It holds `CA` or `US`, never `CAD`; of the
  events' venues 1359 have it empty, 188 have `CA` and 349 have `US`. The office addresses have
  it empty. The province (`Ontario`, `ON`, `Québec`) is what the app recognises everywhere.
- **The currency is already in the document.** `buildQuoteDocumentData` computes it with
  `resolveEventCurrency` from the event's sales office and puts it in `currency`; the office is
  already read for `name`, `phone`, `payment_info` and its address. So printing needs one more
  column in a query that exists, and **no new query**.
- **The precedent is `payment_info`** (spec `sales-office-payment-info`, migration
  `20260923130000`): the column; the entry in `AppSchema.ts` (`SalesOfficesCols`); the row type,
  the select and the insert and update in `salesOfficesDb.ts`; a field in `AddOfficeModal.tsx`;
  the line in the document builder and its renderers; the sample quote; the data dictionary.
- **It syncs by itself.** All four rules in `../br_powersync` that mention `SalesOffices` select
  `"SalesOffices".*`, so a new column needs no sync-rule change.
- **The database.** Policies: insert and update admin only; select admin, account manager,
  viewer and accountant. The Sales Offices page is opened by admin, account manager and viewer.
  No matrix row names the Sales Offices page (adding `payment_info` changed none).
- **The vendor's HST** has the pattern in `manageTeam/utils/vendorForm.ts`, the input component
  `manageTeam/components/inputs/HstInput.tsx` (uppercases, caps at 15 characters, warns while the
  text is incomplete) and a check `hst_formatting` on `Vendors`. The component is reused; the
  pattern is written once more in the sales office code (§4), and the vendor code is not
  touched.
- **The form** (`AddOfficeModal.tsx`) has Phone ("Printed under the office's address on its
  quotes and invoices"), the QuickBooks connection with its currency, the Stripe connection and
  Payment Info. Its Save calls `createSalesOffice` or `updateSalesOffice` and shows a toast on
  failure.
- **The document.** The PDF header (`QuotePdfDocument.tsx`) has the company name, the address
  text and the phone text in its left block. The page header (`QuotePublicView.tsx`) has the
  logo, name, address, phone, email and website in its left column. Every phrase a customer
  reads comes from `pdf/quoteStrings.ts`; `noHardcodedText.test.ts` fails on a literal.
- **The PDF bytes** differ between two renders of one document (the file carries its creation
  date) unless the clock is pinned; with a pinned clock they are equal (checked 2026-11-30).
- **The sample quote** that drives the office form's live preview (`buildSampleQuoteData`) is a
  US quote.

## 3. Database: `supabase/migrations/20261130130000_sales_office_hst_number.sql`

(After `20261130120000`, the latest on the branch. `origin/main`, `origin/develop` and
`origin/staging` end at `20261128120000`, so there is no collision today.)

```sql
ALTER TABLE public."SalesOffices"
  ADD COLUMN IF NOT EXISTS hst_number text;

ALTER TABLE public."SalesOffices"
  ADD CONSTRAINT SalesOffices_hst_number_check
  CHECK (hst_number IS NULL OR hst_number ~ '^\d{9}[A-Z]{2}\d{4}$');

COMMENT ON COLUMN public."SalesOffices".hst_number IS
  'HST registration number, printed as HST: ... on a quote or invoice in CAD; null prints nothing.';
```

- The policies are not changed (admin writes, as today). Existing rows get null, which the check
  allows.
- **SQL test** `supabase/tests/sales_office_hst_number.test.sql` (through the local container, in
  a rolled-back transaction, like the other SQL tests):
  - T1: an admin writes `123456789RT0001` and reads it back.
  - T2: null is accepted.
  - T3: lowercase letters (`123456789rt0001`), 14 characters, 16 characters, a letter in the
    digits, an empty string and a value with a space are each refused (23514).
  - T4: an account manager's update of the office changes nothing (the policy holds).

## 4. Types and contracts

- **`database.types.ts`, by hand, only the table `SalesOffices`:** `Row` gets
  `"hst_number": string | null`; `Insert` and `Update` get `"hst_number"?: string | null`. The
  columns stay in the file's alphabetical order, so it sits after `deleted`. The local database
  lags the migrations, so `npm run gtl` is not used to regenerate the file; CI compares the file
  with the generated types, so the hand edit must be exactly what `gtl` would write.
- **`src/lib/powersync/AppSchema.ts`:** `hst_number: column.text` in `SalesOfficesCols`, after
  `deleted`.
- **`src/features/salesOffices/utils/hstNumber.ts` (new):**

```ts
export const HST_NUMBER_PATTERN = /^\d{9}[A-Z]{2}\d{4}$/;
/** Trims and upper-cases; an empty result is null. */
export function normalizeHstNumber(raw: string | null | undefined): string | null;
/** True for null and for a value that matches the pattern. */
export function isValidHstNumber(value: string | null): boolean;
```

- **`salesOfficesDb.ts`:** the row type gets `hst_number: string | null`; the list query selects
  `so.hst_number as hst_number`; the create and update params get `hstNumber: string | null`.
  Both writers run `normalizeHstNumber` on it and, when the result is not null and not valid,
  throw `Invalid HST number` **before any write**; otherwise they write the normalised value
  (null for empty).
- **`QuoteDocumentData["company"]`** gains one required field:

```ts
hstNumber: string | null;
```

It is the office's number when the document's `currency` is `CAD`, and `null` otherwise.

## 5. Design

**The form** (`AddOfficeModal.tsx`). A new state `hstNumber`, filled from `editing.hst_number`
when editing and empty when creating, like `phone`. The field sits **right after Phone**: the
existing `HstInput` (its label reads `HST Number (Canadian businesses)`, it uppercases, stops at
15 characters and warns while the text is incomplete), with a helper line under it in the
form's own style. The helper text is:
`Optional. Printed under the phone on quotes and invoices in CAD.`

Save is refused when the field is not empty and not valid. The refusal is an error toast titled
`Invalid HST number`, with the text
`HST must be 9 digits, 2 letters, then 4 digits (e.g. 123456789RT0001)`, and nothing is written.
The saved value travels the way `paymentInfo` does: the payload gets `hstNumber`, and the
database layer normalises it. The field is shown for every office,
whatever its currency; for a USD office it simply prints nothing. The form's live preview is not
changed (§8).

**The builder** (`buildQuoteDocumentData`). The office query also selects `hst_number`. The
company block gets `hstNumber = currency === "CAD" ? (office.hst_number ?? null) : null`. Nothing
else in the builder changes, and no query is added. An event with no sales office (older events)
has the built-in company block, USD, and so `hstNumber` null.

**The PDF** (`QuotePdfDocument.tsx`), in the left header block, right after the phone text:

```tsx
<View>
  {/* the company name, the address text and the phone text, as today */}
  {data.company.hstNumber ? (
    <Text style={styles.infoText}>{s.hstNumberLine(data.company.hstNumber)}</Text>
  ) : null}
</View>
```

It has the phone line's style. By its place it follows the phone; with no phone it follows the
address; with no address it follows the name. With `null` nothing is drawn, so the element tree
is today's.

**The customer's page** (`QuotePublicView.tsx`), in the left column between the phone paragraph
and the email paragraph:

```tsx
<div>
  {/* the phone paragraph, as today */}
  {data.company.hstNumber && (
    <p className="text-xs text-gray-600 break-words">{s.hstNumberLine(data.company.hstNumber)}</p>
  )}
  {/* the email paragraph, as today */}
</div>
```

The same component is drawn by Show Customer View and the Collections frame, so they show it
too.

**The string** `hstNumberLine` is added to `quoteStrings.ts`, one function per language, both
giving `HST: ` and the number. They are written separately, as every entry is, though equal (D7).

## 6. A US document does not change (D1)

Three guards, written first and green on the untouched code (step zero of the implementation),
then still green after it:

- **The builder.** For a quote whose currency is USD, `company.hstNumber` is null **even when
  the office row holds a number**. The new field is the only thing read in addition.
- **The PDF bytes.** A test `quotePdf.usUnchanged.test.tsx` runs in the node environment with the
  real `@react-pdf/renderer` and only the clock faked (`vi.useFakeTimers` with
  `toFake: ["Date"]`, then `vi.setSystemTime`). It renders the US sample quote with
  `renderToBuffer` in English and in French and compares the SHA-256 of each result with a
  constant. The two constants are recorded **from the unchanged code, before any other change of
  this spec**. After the change the same digests must come out: the US PDF is the same file, byte
  for byte. A digest is re-recorded only by a deliberate change of the document's layout in
  another spec; the comment in the test says so.
- **The page markup.** A test `QuotePublicView.usUnchanged.test.tsx` renders the same sample with
  `renderToStaticMarkup` and compares it with a file snapshot recorded the same way, before the
  change.

A CAD quote whose office has no number is covered by the same rule: `hstNumber` null draws nothing.

## 7. User scenarios (Playwright, written, not run locally: project rule)

Two files. The admin project cannot run locally (the E2E admin user has no `Users` row locally);
the specs are written for the pipeline.

**`src/features/salesOffices/e2e/salesOfficeHst.admin.spec.ts`:**

- **S1.** On Sales Offices, Edit on the Ontario office shows the HST field after Phone. Typing
  `123456789rt0001` shows it upper-cased; Save stores `123456789RT0001`; after a reload the
  field shows it and the row in the database has it.
- **S2.** An incomplete number (`12345`): Save is refused with the `Invalid HST number` toast,
  and nothing is written.
- **S3.** Clearing the field and saving stores null.

**`src/features/quotesAndBookings/e2e/hstNumber.spec.ts`** (the customer's page is public, so
it needs no role) with a fixtures file `hstNumberFixtures.ts` beside it. The fixtures create, with
the service role as the other fixtures do, a CAD test office with a number, a USD test office with
a number, and a booking (from the Collections fixtures) moved to each; everything is removed
afterwards.

- **S4.** A booking on the CAD office: the customer's page shows `HST: 123456789RT0001` in the
  header, under the phone and above the email.
- **S5.** A booking on the USD office, although that office holds a number: no HST line.
- **S6.** A booking on the CAD office whose number is empty: no HST line.
- **S7.** The same CAD booking with a venue in the US: the line still shows (D4: the quote's
  currency decides).
- **S8.** A booking whose contact prefers French shows the same text, `HST: 123456789RT0001`.
- **S9.** Changing the number in the office form and reloading the customer's page shows the new
  number (nothing is cached).
- **S10.** The PDF route answers 200 with a PDF for the CAD booking (its text is checked by the
  unit tests: the file's streams are compressed).

## 8. Edge cases and errors

- **Auth.** Only an admin can write an office (RLS); the form's Save by anyone else fails as it
  does today for every field. The PDF route and the customer's page are public, so there is no
  new auth error; the number is the company's own registration number, shown on documents on
  purpose.
- **Offline / PowerSync.** The office is a synced table: the form reads and writes the local
  database, and the change uploads when online, like `payment_info`. The document builder runs on
  the server and reads the database directly.
- **A USD office with a number** stores it and prints nothing while its quotes are in USD.
- **A CAD quote with a US venue** prints the line: the currency, not the venue, decides (D4).
- **An event with no sales office** (older events): USD, nothing printed.
- **A bad value** cannot reach the table: the form refuses it, the database layer throws, and the
  check is the last net. A write that the check refuses is never queued by PowerSync because the
  database layer throws first.
- **Signatures and staleness.** The number is not part of the event, so `content_hash` and
  `contract_hash` do not change and nobody is asked to refresh or sign again.
- **A number changed later.** The customer's page and any PDF made after the change show the new
  number; a PDF file already sent keeps what it carried.
- **The form's live preview** (Payment Info focus) uses the US sample quote, so it does not show
  the HST line; the number is checked on the real customer's page.
- **A long value** cannot exist: the pattern is exactly 15 characters.

## 9. Tests

Test first: the three guards of §6 (green on the untouched code), then red tests for the rest.
Vitest:

- `hstNumber.test.ts` (new): `normalizeHstNumber` trims, upper-cases, and turns empty, whitespace
  and null into null; `isValidHstNumber` accepts null and `123456789RT0001`, and refuses
  lowercase, 14 and 16 characters, a letter among the digits, a digit among the letters and a
  value with a space.
- `salesOfficesDb.test.ts` (extended): the list select includes `hst_number`; create and update
  write the normalised value, and null for empty; an invalid value throws `Invalid HST number`
  and writes nothing.
- `AddOfficeModal` test (new if none exists, else extended): the field is filled when editing
  and empty when creating; typed lowercase shows upper-cased; Save with an incomplete number
  shows the toast and does not call the writer; Save with a valid number passes it; Save with an
  empty field passes null.
- `quoteDocumentData.salesOffice.test.ts` (extended): a CAD quote with a number has
  `company.hstNumber`; a CAD quote with a null number has null; a USD quote has null even with a
  number on the office; an event with no sales office has null; no query is added (the list of
  tables asked for is as before).
- `QuotePdfDocument.test.tsx` (extended): the line shows after the phone and before the `Bill To`
  block; with no phone it follows the address; with neither, the name; the French document shows
  the same text; it is absent for null.
- `QuotePublicView.test.tsx` (extended): the line sits between the phone and the email, in both
  languages, and is absent for null.
- `quoteStrings.test.ts`: `hstNumberLine` gives `HST: 123456789RT0001` in both languages.
- `noHardcodedText.test.ts` passes unchanged.
- `sampleQuoteData.test.ts`: the sample has `hstNumber` null.
- The guards of §6.

Every other place that builds a `QuoteDocumentData` gets `hstNumber: null`; `npm run tc` finds
them. SQL: §3. Playwright: §7.

## 10. The same-commit updates

- **`dataDictionary.ts`:** a note on `SalesOffices.hst_number`: the office's HST registration
  number (9 digits, 2 letters, 4 digits); printed as `HST: ...` in the header of a quote or
  invoice PDF and of the customer's page only when the quote is in CAD; null prints nothing. The
  new column fails `dataDictionary.columns.test.ts` until it is accepted with
  `npx vitest run src/features/analyticsMcp/dataDictionary.columns.test.ts -u`.
- **`permissionPageData.ts`:** no change. An admin already manages sales offices, no role gains an
  ability, and no matrix row names the Sales Offices page (adding `payment_info` changed none).

Final report (Definition of Done): `npm run tc`, `npm run test`, Prettier `--check` on the touched
files only (never `npm run format`: it rewrites about 120 unrelated files), the SQL test, and e2e
`SKIPPED` (not run locally by the user's rule). The local database needs `supabase db reset` to
take the migration.

## 11. Not in this spec

Any tax number other than HST; a number per province or on `/quickbooks`; the accountant typing
the number (an admin does, D6); a number on a US document; the email body, the contract pages of
the PDF and the payment tab's blocks; the form's live preview; the vendor's own copy of the HST
rule.

## 12. What differs from the text above (implementation, 2026-11-30)

- **The form's logic is two plain functions, not a component test (§9).** The repository has no
  DOM test setup (no testing-library, no jsdom), so `AddOfficeModal` cannot be rendered in
  Vitest. What the form decides is in `hstNumberError` (the save check and the toast text) and
  `hstNumberFieldValue` (the starting text of the field), both in `utils/hstNumber.ts` and both
  tested there. The wiring of the field to the form is covered by `tsc` and by scenarios S1 to S3
  (written, not run).
- **The public spec is `hstNumber.public.spec.ts`,** not `hstNumber.spec.ts` (§7): the `anon`
  Playwright project only matches `*.public.spec.ts`. The fixtures are in
  `helpers/hstNumberFixtures.ts` beside it, and the admin spec imports them.
- **One more guard test (§6).** `quotePdf.usUnchanged.test.tsx` also proves it can see the line:
  the same quote with an HST number renders a different file than the recorded US digest.
- **No fixture needed `hstNumber: null` by hand (§9).** `npm run tc` found no other place that
  builds a `QuoteDocumentData` literal besides the sample quote and the customer page test.
- **The migration was not applied to the local database.** The SQL test ran in a rolled-back
  transaction (13 of 13; with a permissive policy added, the account manager check goes red). The
  local database still needs `supabase db reset` to take it.
