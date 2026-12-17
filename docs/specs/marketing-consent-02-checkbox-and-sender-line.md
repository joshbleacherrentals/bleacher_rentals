# Marketing consent 02 — the checkbox and the sender line

Status: **IMPLEMENTED 2026-12-16** (approved the same day). Part 2 of 3 of
[marketing-consent-plan](marketing-consent-plan.md) (decisions D1 to D14 and the facts are there).
Needs nothing from spec 01 to be built (it only reads the table, which spec 01 creates; the offer
check is tested with a fake). The French text of the checkbox was added on 2026-12-16 (plan D5). One logic, one commit.

## 0. What this spec does

Shows the optional box and the sender line on the Approve & Sign tab, decides when to show it, and
sends the customer's tick to the sign route. It stores nothing: spec 03 does.

## 1. Pure functions (new folder `src/features/marketingConsent/logic/`)

### `buildSenderLine(office)`: `senderLine.ts`

```ts
type SenderOffice = { name: string; street: string; zip: string; phone: string };
buildSenderLine(office: SenderOffice): string
```

- `office` is `QuoteDocumentData["company"]` (name, street, zip, phone): the data the page already has
  (plan D2). A missing office never reaches here: `buildQuoteDocumentData` already falls back to the
  name `Bleacher Rentals` and empty strings.
- Address part: the same text the page header prints, `street` then `, zip` (the rule of the header's
  `companyFullAddress`, §3).
- Result: the parts that are not blank, in this order, joined by `" · "`:
  1. `name` and the address, joined by `", "` (either may be missing);
  2. `phone`, exactly as stored (no reformatting, plan D2);
  3. the website: the host of the constant `MARKETING_WEBSITE_URL = "https://bleacherrentals.com/"`, so
     `bleacherrentals.com`.
- The website is always there, so the line is never empty.
- Examples (the data of the local database; production data may print differently):
  - Ontario: `Bleacher Rentals, 2454 Nixon Road, Simcoe, ON, Canada, N3Y 4K6 · 800-436-0416 · bleacherrentals.com`
  - Florida (phone empty): `Bleacher Rentals Florida LLC, 7901 4th Street North, St. Petersburg, FL, USA, 33702 · bleacherrentals.com`
  - No office: `Bleacher Rentals · bleacherrentals.com`
- These differ from the customer's example (`Simcoe, ON N3Y 4K6`, `1-800-…`, `Ste 300`) because the data
  differs; the user chose to print the office data as it is (plan D2). Changing the text means changing the
  office's data (this also changes the quote's header), not this code.

### `shouldOfferMarketingConsent(input)`: `offerRule.ts`

```ts
shouldOfferMarketingConsent(input: {
  email: string | null;               // the shown contact's current Contacts.email
  consentEmails: readonly string[];   // email of every MarketingConsents row of THAT contact
}): boolean
```

- `false` when `email` is null or blank (plan D7 b).
- Otherwise `false` when some `consentEmails` entry equals `email` after `trim()` and lower-casing
  (plan D7 a); else `true`.
- So: never consented → `true`; consented for this email → `false`; consented for another email → `true`.
- Lower-casing and trimming matches the database index (`lower(btrim(email))`, spec 01). It is the
  one reading the user did not state; it is listed in the closing message of the series.

### `buildSignBody(...)`: `signBody.ts` (the request the page sends)

```ts
buildSignBody(args: {
  eventId, termsAndConditionsUuid, signerName, expectedContractHash,
  offered: boolean; ticked: boolean; language: "en" | "fr";
}): SignRequestBody
```

- Adds `marketingConsent: { language }` **only when `offered && ticked`**. In every other case the key is
  absent: an untick, or a box that was never shown, sends nothing.
- The page does **not** send the text or the sender line: the server builds both itself (plan D4, spec 03).
  The user closed the "text differs between page and server" question with "it cannot happen".

## 2. Server: whether to offer

`GET /api/contracts/[eventId]` ([route.ts](../../src/app/api/contracts/[eventId]/route.ts)) already feeds
the sign tab. It adds one field, `marketingConsentOffered: boolean`:

1. Read the event's `contact_uuid` and `finance_contact_uuid`; the shown contact is the finance contact
   when set, else the contact (plan D3), the same rule as `buildQuoteDocumentData`.
2. Read that contact's `email` (the contact must not be `deleted`; a deleted contact gives `false`).
3. Read the `email` of every `MarketingConsents` row with that `contact_uuid`, then
   `shouldOfferMarketingConsent`.
4. Any error gives `false` (the box simply is not shown; signing is untouched).

The route returns only the boolean, never an email or a consent row. (The event UUID is the page's only
credential, as for the rest of the quote; anyone who holds it learns whether the box is shown, nothing
more.) The one place that resolves the contact lives in a small server helper
`resolveShownContact(supabase, eventId)` that spec 03 reuses.

## 3. Page

- **Where:** `SignContractTab`, in the unsigned part, **below the name preview and above the Sign
  button**, inside its own bordered block, visually separate from the contract's HTML (the Terms and
  Conditions). It is not shown once signed, nor when `marketingConsentOffered` is not `true`.
- **A new presentational component** `MarketingConsentField` (`checked`, `onChange`, `label`,
  `senderLine`). The checkbox is a real `<input type="checkbox">`; the tab keeps `useState(false)`; there is
  no `defaultChecked` and `checked` is never `true` at the start (a rule of the user). The sender line is
  always rendered in the same block, right under the label, in a `<p>` that is visible whenever the
  checkbox is.
- **Not tied to signing:** the Sign button's `disabled` rule is untouched (still only the typed name and
  `signing`). The tick is read only when the button is pressed.
- **Text:** a `marketingConsentLabel(language)` in `marketingConsent/consentText.ts` (not in
  `quoteStrings.ts`, so the stored proof is the exact string) with
  `en: "Yes, send me event planning tips, seating ideas and special offers from Bleacher Rentals by email. I can unsubscribe at any time."`
  and the French translation of plan D5. The sender line has no translatable words
  (name, address, phone, host), so it needs no key. `noHardcodedText.test.ts` must stay green (no literal
  in the markup).
- **Language switch:** the label follows `data.language`, as the other strings do; a switch while the box
  is ticked keeps the tick.
- **409 (quote changed) or any failed sign:** the tick stays as it was; nothing was stored.
- `buildSignBody` is used in `handleSign`; it sends only the tick and the language the page is showing.
- **Header's address helper:** the private `companyFullAddress` of `QuotePublicView` moves to
  `quoteFormat.ts` and is imported by both, so the header and the sender line cannot drift.

## 4. Tests (red first)

Vitest, plain functions and `renderToStaticMarkup` (the repo has no DOM test setup):

1. `buildSenderLine`: Ontario and Florida fixtures of §1; blank phone omitted; blank street omitted;
   blank zip omitted; blank name; no office; the website is always last; no double separators.
2. `companyFullAddress` still gives the header's old strings (the existing snapshots stay green).
3. `shouldOfferMarketingConsent`: no email, blank email; no consents; same email; same email with other
   case and spaces; only a different email; several consents with one match.
4. `buildSignBody`: no `marketingConsent` key when not ticked, when not offered, and when both false;
   the key with `language` only when offered and ticked.
5. `MarketingConsentField` markup: with `checked={false}` the checkbox has no `checked` attribute; the label
   and the sender line are both present; the sender line is inside the same block; the field has no
   terms-and-conditions text.
6. `GET /api/contracts/[eventId]`: `marketingConsentOffered` is `true` for a contact with no consent, `false`
   with a consent for the current email, `true` with a consent for an older email, `false` with no email,
   `false` for a deleted contact, `false` when a query errors; the finance contact is used when set; the
   response holds no email.
7. `consentText` tests: the exact English text and the French text; each language has one.
8. `noHardcodedText` stays green.

E2E, written in spec 03 (they need the write).

## 5. Edge cases

- **Contact changed after the page loaded.** The box was offered for the email at load time; spec 03
  re-checks on the server at signing.
- **Finance contact set but the language comes from the event's contact.** Unchanged; the label follows the
  language the page shows.
- **Phone with a leading `1-` or not.** Printed as stored (plan D2).
- **Contract with no template** (`termsHtml` empty): the tab shows "no contract template" and no box.
- **Embedded invoice view** (`?embed=1`, the accountant's frame): the page already records nothing for it;
  the box appears in the same tab, but nothing is ever sent from there because no one signs in the frame.
  (Unchanged behaviour of the frame.)

## 6. Files

New: `src/features/marketingConsent/logic/{senderLine,offerRule,signBody}.ts` (+ tests),
`MarketingConsentField.tsx` (+ test), the server helper `resolveShownContact`.
Changed: `SignContractTab.tsx`, `quoteStrings.ts`, `quoteFormat.ts`, `QuotePublicView.tsx`,
`api/contracts/[eventId]/route.ts` (+ its test).
Deploy: nothing special; no migration, no sync rules.
