# Marketing email consent (CASL) — plan

Status: **IMPLEMENTED 2026-12-16** (approved the same day; committed 2ef227b8, the French text and
this status added after; e2e written, not run; the migration is not applied to any database yet).
What differs from the text of the specs is in §6.
Specs of the series:

1. [marketing-consent-01-table](marketing-consent-01-table.md): the `MarketingConsents` table, its RLS,
   immutability, dictionary and permission-matrix entries.
2. [marketing-consent-02-checkbox-and-sender-line](marketing-consent-02-checkbox-and-sender-line.md): the
   pure functions (sender line, consent text, whether to offer the checkbox) and the checkbox on the
   Approve & Sign tab.
3. [marketing-consent-03-record-on-signing](marketing-consent-03-record-on-signing.md): the sign route writes the
   consent, and the e2e specs.

Not in this series: unsubscribing (it happens in the email tool), and the **export / sync to the
email tool** (still open, §3).

## 1. The request (user, 2026-12-16, condensed)

An optional checkbox, never ticked in advance, separate from the Terms and Conditions, on the
customer's quote and contract page:

> ☐ Yes, send me event planning tips, seating ideas and special offers from Bleacher Rentals by email. I can unsubscribe at any time.

Always next to it, a sender line that depends on the event's sales office, for example
`Bleacher Rentals, 2454 Nixon Road, Simcoe, ON N3Y 4K6 · 1-800-436-0416 · bleacherrentals.com`. When the
box is ticked, a proof is stored: which contact, their email, date and time, which event, from which
quote or contract, and the exact text the customer saw. The consent is its own record, not a yes/no
flag on the contact, and it is append-only. Signing works with or without the tick.

## 2. Decisions taken by the user (2026-12-16)

- **D1, where.** Only on the **Approve & Sign** tab, next to the signature. The Review Quote tab gets
  nothing. (The public page `/quote/[eventUUID]` is one page with three tabs; there is no Terms and
  Conditions checkbox today, signing is a typed name plus the button.)
- **D2, the sender line comes from the data already on the page** (`QuoteDocumentData.company`: the
  sales office's name, address, phone), plus **one constant website** `https://bleacherrentals.com/` for
  every office. Address and phone are printed exactly as the office has them (the page header prints the
  same address text). Phone is `SalesOffices.phone` as stored. Only the parts that exist are printed.
- **D3, whose consent.** The contact the page shows as the client: the finance contact when the event
  has one, otherwise the event's contact (`financeContact ?? contact`). The email is that contact's
  current email. The signer's typed name is not linked to any contact.
- **D4, the proof keeps the full text.** Every record stores a full snapshot of the checkbox text and
  the sender line, exactly as the customer saw them, plus the language they saw them in.
- **D5, language.** The text depends on the language the customer picked (English or French). The
  English text is the one above. The French text was first left to the user; on 2026-12-16 the user
  asked Claude to translate it and use it: _Oui, envoyez-moi par courriel des conseils de planification d'événements, des idées d'aménagement des places assises et des offres spéciales de Bleacher Rentals. Je peux me désabonner en tout temps._ (Canadian French). It is a translation, not
  reviewed by a French speaker or a lawyer; the user took it as it is.
- **D6, when a record is made.** Only when the customer ticks the box and then signs. Unticking before
  signing writes nothing. A tick without a signature never writes anything.
- **D7, when the checkbox is hidden.** It is not shown when (a) the shown contact already has a consent
  record for the contact's current email, or (b) the contact has no email. A consent for an older email
  does not count (the box shows again), and a contact who never ticked sees the box again. When it is
  hidden, the page shows nothing in its place (neither checkbox nor sender line).
- **D8, no extra proof.** No IP address and no user agent are stored.
- **D9, immutable.** A record is never edited or deleted by any role. Later edits of the contact's email
  or name do not change an old record.
- **D10, who reads.** The row-level policy lets **admin** read. The Analytics MCP, however, reads every
  table for every active account, bypassing RLS, and the user chose to **let it read this table too**:
  so in practice anyone with the connector can read consents. The permissions page must say so.
- **D11, no screen yet.** Nothing in the staff app shows the status ("Opted in · date"); the data is only
  stored. No PowerSync table, no sync rules change, no `AppSchema.ts` row. A screen later needs its own
  spec (it would add the table to PowerSync and `../br_powersync`).
- **D12, empty sales office fields.** Print only what exists. With no office on the event the page
  already falls back to the name `Bleacher Rentals`, so the line is then `Bleacher Rentals · bleacherrentals.com`.
- **D13, a failed consent write.** The signature stays, the consent is not stored, the error is logged.
  The customer is not told.
- **D15, who builds the stored text.** The server, at signing, from the database and the code. The page
  sends only the tick and its language. The user closed the question "what if the page's text and the
  server's differ" with "this cannot happen"; no comparison is made.
- **D14, one record per signature.** A tick on a signing makes exactly one record, tied to that
  signature row. Signing the same event again (after the quote changed) with the box shown and ticked
  makes a new record (the old signature is `invalidated`, the old record stays).

## 3. Still open

- **Export or sync to the email tool.** Which tool, and what is needed (a CSV button, a server route, a
  sync). Not decided, **not built**. Nothing in the series depends on it. Because only the database holds
  the consents (D11), the first answer is probably a read-only route or a query; the user decides.
- **Closed 2026-12-16 (user):** the French text (D5); **retention**: records are kept forever (so no
  deletion job is ever built, and the append-only rule stands); **unsubscribe**: it happens by email in
  a different program; this app only stores the data (so the unsubscribe link is not this app's work,
  and nothing here records an unsubscribe).
- **Still a question, never put in code:** who proves the consent when the contact's email is typed by
  staff and not by the customer (the record proves only that the customer ticked while signing).

## 4. Facts found in the code (2026-12-16)

- The public page `/quote/[eventUUID]` has no sign-in. The event UUID is the address. PowerSync does not
  run there. Signing is `POST /api/contracts/sign` ([route.tsx](../../src/app/api/contracts/sign/route.tsx)),
  with the Supabase service role. So the consent is written by the same route (spec 03).
- The tabs and the signing form are in [QuotePublicTabs.tsx](../../src/features/quotesAndBookings/pdf/QuotePublicTabs.tsx) and
  [SignContractTab.tsx](../../src/features/quotesAndBookings/pdf/SignContractTab.tsx). Every word on the page
  comes from `quoteStrings.ts` (English and French), and `noHardcodedText.test.ts` fails on a literal.
- The page's client contact is resolved in `buildQuoteDocumentData` (`financeContact ?? contact`); the
  page language comes from the **event's** contact (`Contacts.preferred_language`), not from the finance
  contact, and the customer can switch it in the browser.
- `Contacts.email` is one column. `Events.sales_office_uuid` links the office; `SalesOffices` has
  `name`, `phone`, `hst_number` and an address in `Addresses` (street holds the whole
  Google-style text, for example `2454 Nixon Road, Simcoe, ON, Canada`).
- `analytics_ro` has `SELECT` on every table, now and later, with `BYPASSRLS`
  ([migration](../../supabase/migrations/20261117120000_analytics_mcp.sql)).
- Seen, not in scope: the 2026-06 policies on `ContractSignatures` let `anon` read every row
  (`USING (true)`). The new table does not copy them.

## 5. Deploy list (nothing is deployed by this work)

- The migration (spec 01), applied with the usual release.
- No change in `../br_powersync` (D11).
- Local databases need `supabase db reset` after the migration.

## 6. What differs between the specs and the code

- The checkbox text (English and French) lives in `src/features/marketingConsent/consentText.ts`, not in
  `quoteStrings.ts` (spec 02 §3): the stored proof must be the exact string, and a language without text
  would mean no box and no record.
- `database.types.ts` was edited by hand for the new table (the local database lags, so `gtl` was unsafe).
- The e2e cannot delete an event that has a consent (append-only); it hides the event instead.
- `MarketingConsentField` was restyled after the first commit (a card in the page's blue, the whole card
  clickable); its tests look for `checked=""`, because the style classes contain the word "checked".
