# Marketing consent 03 — record the consent when the customer signs

Status: **IMPLEMENTED 2026-12-16** (approved the same day; e2e written, not run). Part 3 of 3 of
[marketing-consent-plan](marketing-consent-plan.md) (decisions D1 to D14 and the facts are there).
Needs specs 01 (the table) and 02 (the functions, the page's request body). No decision is open here;
the French text was added on 2026-12-16 (plan D5). One logic, one commit.

## 0. What this spec does

`POST /api/contracts/sign` stores the consent **after** the signature, in the same request, when and only
when the customer ticked the box. It also holds the e2e specs of the whole series.

## 1. The request

The body gains an optional key (spec 02 `buildSignBody`):

```ts
marketingConsent?: { language: "en" | "fr" }
```

Its presence means "the customer ticked the box". Absence means "not ticked" or "not offered": the route
writes nothing for consent. Nothing is read from the request except `language`; the contact, email,
event, signature, the text and the sender line always come from the database and the code.

## 2. What the route does (after the signature insert succeeds)

Today's route is not changed up to the signature insert. One new step is added right after the
signature row exists and before the PDF work:

1. If `marketingConsent` is absent, do nothing more here.
2. Validate: `language` is `en` or `fr`. Otherwise skip the consent (see §4).
3. Resolve the contact the page shows with `resolveShownContact(supabase, eventId)` (spec 02): the finance
   contact when set, else the contact; read its **current** `email`. Skip when the contact is deleted or
   the email is blank (the box was not offered).
4. Skip when `shouldOfferMarketingConsent` is `false` for that contact (it already has a consent for this
   email): the page would not have shown the box, so a request that says "ticked" is stale or forged, and no
   duplicate is stored.
5. Build the text: `buildSenderLine` from the event's sales office (the same query as `buildQuoteDocumentData`)
   and the label of `quoteStrings` for `language`. The server's text is the one stored (user's answer to the
   former question Q1: the page and the server cannot differ).
6. Insert one `MarketingConsents` row with the **service role**:
   `contact_uuid`, `email` (the current `Contacts.email`, as stored), `event_uuid`,
   `contract_signature_uuid` (the id just inserted), `language`, `consent_text`, `sender_line`;
   `consented_at` is the database's `now()`.
7. If the insert fails, log `console.error` and go on: the signature stays, the consent is not stored, the
   customer is not told (plan D13). The response is unchanged, so a client cannot tell.

The response body does not change.

- **No consent without a signature:** step 6 runs only after the signature insert returned its id, and the row
  needs that id (foreign key, unique).
- **No signature lost for a consent:** nothing in the new step can make the route return an error.
- **Exactly one record per ticked signing:** the unique `contract_signature_uuid` (spec 01) makes a retry or a
  double click harmless: the second insert fails and is logged. A new signing of the same event after the quote
  changed is a new signature row, so a new record, if the box is shown and ticked (plan D14).
- It is the same request as the signing, but not the same database transaction (plan D13).

## 3. Helper

`recordMarketingConsent(supabase, input)` in `src/features/marketingConsent/server/`: steps 2 to 6, returning
`{ stored: boolean; reason?: string }`, so the route stays short and the rules are unit-tested without the
PDF and email code.

## 4. Edge cases

- **Signed, consent write failed.** Signature stays, no consent, logged (D13). Staff can see no
  record; the customer is not asked again (the box will show again at their next signing, because no record exists).
- **Consent stored, but the later PDF or email step fails.** Unchanged behaviour of the route: the
  signature and the consent stay (the route already says "signature still saved").
- **Ticked, then unticked before pressing Sign.** The key is absent: nothing is written (plan D6).
- **Ticked but the signing was refused** (`400`, `404`, `409 quote_changed`, signature insert error): the route
  returns before step 6, so nothing is written.
- **The contact's email was edited by staff between page load and signing.** Step 3 reads the current email;
  the record holds that email, and the text the customer saw is not changed. (If the new email already has a
  consent, step 4 skips.)
- **The office's address or phone changed between page load and signing.** The user said this cannot happen, so
  the stored text is the server's at signing. (If an administrator did edit the office in those seconds, the
  record would hold the new line, not the one on the customer's screen; no check exists.)
- **Language switched after the box was shown.** The page sends the language it is showing at the
  moment of pressing Sign; the server stores the text of that language, which is what the customer saw.
- **Re-signing with the box hidden** (a consent already exists): no key, no record.
- **A different contact signs** (the typed name is not linked to a contact): the consent still belongs to the
  contact the page showed (plan D3). The record proves a tick by the person at that page, not who they are.
- **Contact has several events.** Each signing with a shown, ticked box makes its own record; the box is hidden
  everywhere once the current email has one.
- **Deleting.** A signature, event or contact that has a consent cannot be hard-deleted (spec 01).

## 5. Tests (red first)

Vitest (the route test already has a fake Supabase that records writes; it is extended):

1. Sign **without** `marketingConsent`: no write to `MarketingConsents`.
2. Sign **with** it, box offered: exactly one insert, with every column: contact, email, event, the new
   signature id, language, the text snapshot, the sender line; no IP and no user agent in the payload.
3. The insert happens **after** the signature insert (order of recorded writes).
4. Refused signing (`409 quote_changed`, missing fields, signature insert error): no consent insert.
5. Consent insert fails: the response is still `200` with the same body; `console.error` was called.
6. Already has a consent for the current email: no insert. Has one for another email: insert. Contact with no
   email or deleted: no insert.
7. Finance contact set: the consent is for the finance contact and its email.
8. Invalid `language`: no insert, signature intact.
9. A `contact_uuid` or `email` in the request body is ignored (the row uses the database's values).
10. Same request twice for one signature (retry): the second insert is refused by the unique key, logged, and
    the route still returns normally.
11. The stored `consent_text` and `sender_line` are the server's, even when the body carries other strings
    (extra keys are ignored).
12. Nothing in the new code path reads `x-forwarded-for` or `user-agent` (no extra evidence, plan D8).

SQL: spec 01's tests cover the table. No new SQL.

E2E (written, **not run locally** by the user's instruction, so SKIPPED in the report). File
`src/features/quotesAndBookings/e2e/marketingConsent.public.spec.ts`, role suffix `.public` like the other
tests of the public page (model: `firstInstallmentOnSigning.public.spec.ts`):

- S1. Quote page: the Approve & Sign tab shows the box **not ticked** and the sender line next to it; the Review
  Quote tab has neither.
- S2. Sign **without** ticking: the signature is created, the page shows the signed state, **no**
  `MarketingConsents` row exists for the event.
- S3. Sign **with** the tick: the signature is created and exactly **one** row exists with the contact, their email,
  the event, the signature id, `en`, the label and the sender line of the event's office.
- S4. The sender line of an Ontario event and of a Florida event is the one of that office.
- S5. The box is not shown after S3 for the same contact on another event with the same email, and is shown
  again after the contact's email changed.
- S6. Ticking then unticking before Sign stores nothing.
- S7. The box is separate from the contract: signing works with the box shown and unticked, and the Sign
  button's enabled state does not depend on it.
- S8. French: for a contact whose language is French the French label is shown, and the stored record is French.

The helpers read the rows with the service role in the test, as the other public specs do. The e2e needs a local
database after `supabase db reset` (migration of spec 01).

## 6. Open decisions

None. (Q1, whether the text can differ between page and server, was closed by the user: "it cannot happen".)

## 7. Files

New: `marketingConsent/server/recordMarketingConsent.ts` (+ test), the e2e spec.
Changed: `api/contracts/sign/route.tsx` (+ its test).
Deploy: nothing of its own (it needs the migration of spec 01 on the database before it is released).
