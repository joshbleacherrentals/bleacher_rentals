# Assets: a list of bleacher models, and the asset value

Status: **APPROVED and IMPLEMENTED 2026-12-04, not committed** (9 decisions of the user, D1 to
D9; 0 open decisions; results in section 15).
Needs: [maintenance-01-database-schema.md](maintenance-01-database-schema.md) (it added the two
columns this spec changes), [repairs-06-expanded-row.md](repairs-06-expanded-row.md) (the bleacher
card that shows the model) and [dashboard-analytics-04-data-numbers.md](dashboard-analytics-04-data-numbers.md)
(the block Top High-Cost Models). Branch: `q4-sprint-4-finance`.
Scope: one piece of work, filling two fields of a bleacher on Assets > Bleachers: a new list of
models, the Model and Asset Value fields of the form, the two new columns of the table, the
rights, the sync rules, the two places that read the model, the one-time import from Sam's
spreadsheet, the words of the matrix and of the data dictionary, and the tests. Nothing else.

## 1. The request (user, 2026-12-04, translated)

We need the feature where, on the Assets page, we fill in the model number and `asset_value_cents`
of a bleacher. Then, about the model: "can we make `model_number` an enum, so that in the Assets
window, when choosing a model, a new model can be added? It is easier, and users get a select."
The values already exist in Sam's spreadsheet, so the existing bleachers are filled from it.

**What was found (production, read-only, 2026-12-04):**

- **Production:** 129 live bleachers; none has `model_number` or `asset_value_cents`.
- **The app today:** nothing writes either column, and the Assets form has no field for them.
  Two places read the model: the card of the bleacher in the service window on /repairs, and the
  block Top High-Cost Models on /dashboard-analytics. Nothing reads the asset value.
- **Sam's spreadsheet, tab Bleacher Inventory:** 108 bleacher rows with a Model Number and an
  Asset Value. The sheet's own total row says $10,233,000.00, and the 108 rows add up to it.
- **Matching production:** 105 of the 108 rows are a live bleacher by number. Bleachers 85, 86 and
  89 are deleted in production. 24 live bleachers have no row: 1, 7, 8, 42, 77, 133 to 136, 401 to
  405, 439, 440, 454 to 456, 462, 1005 to 1007 and -1.
- **The model texts on the 105 rows:** 21 different writings. Two pairs differ only by case,
  spaces or hyphens: "BR7-100" with "BR-7-100", and "Speedy9-30" with "SPEEDY9-30". Merged by
  D4 they are 19 models.
- **The value belongs to the bleacher, not to the model:** bleachers of the model TSP15-450 are
  worth from $115,000 to $165,000.
- **A model is not a type.** `BleacherTypes` are the pricing categories ("10-Row (250-300 Seat) -
  Includes Delivery & Setup / Teardown"); the model is the manufacturer's code ("TSP15-450").

## 2. Decisions taken by the user (2026-12-04)

- **D1 (who sees the value):** every role that sees the Assets page sees the Asset Value: admin,
  account manager, viewer and maintainer. Admin and maintainer edit it, as they edit the rest of
  a bleacher. Answer: "Everyone who sees Assets".
- **D2 (what the model is):** a list of models, not free text. A bleacher points to its model by
  id (`Bleachers.model_uuid`); the column `model_number` is removed (it is empty in production).
  The user asked for the list; the effect on /repairs and on the dashboard was explained (one
  query of each changes, what people see does not), and the user confirmed "link to the model".
- **D3 (who adds a model):** admin and maintainer, from the Assets window. Nothing else is asked
  of the list: no rename, no switch off, no delete (§13).
- **D4 (when two models are the same):** when they differ only by case, spaces and hyphens. Answer:
  "Case, spaces and hyphens". A new model with the key of an existing one is refused.
- **D5 (the table):** the list on Assets > Bleachers gets the columns Model and Asset Value, and
  the form gets the two fields.
- **D6 (the value):** typed in dollars and cents, stored as cents of US dollars.
- **D7 (the import):** a one-time import of the models and values from the tab Bleacher
  Inventory, automatic, for live bleachers only: one model per distinct writing (after D4), shown
  as the writing most bleachers use.
- **D8 (how the import runs):** as a step of the migration, in the repository.
- **D9 (required):** Model and Asset Value are optional, like Manufacturer and VIN.

## 3. Behaviour

### 3.1 The list of models

- **A model** is a row of the new table `BleacherModels`: a name such as `TSP15-450`. The list is
  shared by all bleachers; a bleacher has at most one model.
- **The key of a name (D4):** the name in lower case with every space (U+0020) and every
  hyphen-minus (U+002D) removed. Two names with the same key are the same model.
- **Examples of keys:** `TSP15-450`, `TsP15- 450` and `tsp 15 - 450` all have the key `tsp15450`.
  `BR7-100` and `BR-7-100` both have `br7100`. `SPEEDY 45` has `speedy45` and `Speedy4510` has
  `speedy4510`, so they are two models.
- **The stored name** has no space at either end and is as typed otherwise.
- **Only adding exists** (D3). A typo in a name is corrected by a developer in the database.

### 3.2 The form (Add and Edit sheets share one component)

- **Model** (after Manufacturer): a select like the Bleacher Type one: "None" first, then the
  models from A to Z with case ignored, the placeholder "Select model (optional)". Beside it a
  button **+** with the title "Add model", shown only when the form can be edited (admin and
  maintainer, D3).
- **The + button** opens a row under the select: a text input, Add and Cancel. Enter adds and Esc
  cancels. On Add the text is trimmed, then:
  - **Empty:** nothing is written; the row says "Enter a model name".
  - **Its key equals the key of a model in the list:** nothing is written; the row says
    `Already in the list as "BR7-100"` with the stored name, and the select does not change.
  - **Otherwise:** the model is written at once (a local PowerSync write), chosen in the form, and
    the row closes. Closing the sheet without saving the bleacher keeps the model in the list.
- **Asset Value (USD)** (after GVWR): a text input with a "$" in front, rules in §3.4.
- **Account manager and viewer** see both fields with the stored values, disabled, as the rest of
  the form already is for them, and no + button.
- **Save** sends `model_uuid` and `asset_value_cents` with the other fields. An invalid Asset
  Value stops the Save with one line in the same toast as the other form errors.

### 3.3 The table

Two new columns: **Model** after Manufacturer, and **Asset Value** after GVWR. Model shows the
name, or "—". Asset Value shows the amount with `formatMoney` ("$64,000.50"), or "—". Nothing
sorts; a click on a row opens the sheet as before.

### 3.4 The Asset Value text

- **Accepted:** digits, then optionally a dot and one or two digits. Spaces at both ends are
  trimmed. Empty means no value (stored as null). `0` and `0.00` are a value of zero.
- **Refused, with a message:** a sign, a comma, a dollar sign, letters, a number with a dot and no
  digit before it (`.5`), more than two decimals, and anything above $21,474,836.47. That is the
  largest number of cents the integer column holds (2,147,483,647).
- **Converted from the text, not with floating point:** `19.99` is 1999 cents (19.99 times 100 in
  floating point gives 1998.9999999999998).
- **Shown back in the Edit sheet** with two decimals: 6400050 cents is `64000.50` and 6400000
  cents is `64000.00`.

### 3.5 The one-time import (D7, D8)

A step of the migration, after the table and the column exist. Its input is the 108 rows of the
tab Bleacher Inventory (bleacher number, model text, asset value in US dollars), kept as a list in
the migration file.

- **A guard:** the migration stops with an error unless the list has 108 rows that add up to
  1,023,300,000 cents, the sheet's total row ($10,233,000.00). A typing slip cannot reach a
  database.
- **Which rows are used:** a row is used when a bleacher with that number exists and its
  `deleted` is false. The others are skipped (in production 85, 86 and 89). A live bleacher with
  no row stays empty (in production 24).
- **The models:** one model for every key among the used rows. Its name is the writing most used
  rows have; on a tie, the writing of the row with the lowest bleacher number. A model whose key
  is already in the list is reused, not added again.
- **The bleachers:** `model_uuid` and `asset_value_cents` are filled only where they are empty, so
  running the step again, or running it where people have already filled some bleachers,
  overwrites nothing.
- **Expected in production, as read on 2026-12-04:** 105 rows used, 19 models, $9,945,000.00 of
  value written, 3 rows skipped and 24 bleachers left empty. The unusual texts become models of
  their own, as the sheet writes them: `7 row, 120 seats`, `TSP15-450 (old version)`,
  `BR10-285 Canopy` and `SPEEDY 45`.
- **Other databases** run the same step when the migration is applied to a database that already
  has bleachers: staging, and a local database brought up to date with `npx supabase migration up`.
  `npx supabase db reset` applies the migrations to an empty database and loads `seed.sql`
  afterwards, so a reset local database gets no models and no values from it; they are added by
  hand, or by running the import part of the migration on its own.

### 3.6 What reads the model

The card of the bleacher in the service window on /repairs and the block Top High-Cost Models on
/dashboard-analytics read the model's name through the new link. What a person sees does not
change: the card keeps its label "Model number" and shows the name, and the block groups by name.
A name is unique by its key, so grouping by name is the same as grouping by model. With no model
on any live bleacher the block still says "No model numbers yet".

## 4. Database

One migration file for the whole feature, `supabase/migrations/20261207130000_bleacher_models_and_asset_value.sql`.
The earlier migration (maintenance-01) is on `origin/main`, so this one is a new file. While it
is unpushed it is edited in place, never followed by a second file; a local database that applied
an older text needs `npx supabase db reset`.

**`BleacherModels` (new)**

- **`id`:** uuid, primary key, `default gen_random_uuid()`.
- **`name`:** text, not null, a check that it is not empty and has no space at either end.
- **`created_at`:** timestamptz, not null, `default now()`.
- **A unique index** on `lower(replace(replace(name, ' ', ''), '-', ''))`, the key of D4. A second
  model with the same key is refused with `23505`.
- **Rights:** row level security on. Select: admin, account_manager, viewer, maintainer. Insert:
  admin, maintainer. No update policy and no delete policy: nobody changes or removes a model
  from the app.

**`Bleachers` (changed)**

- **Adds** `model_uuid`: uuid, nullable, a foreign key to `BleacherModels(id)`.
- **Drops** `model_number` (maintenance-01 D11 added it; it is empty in production).
- **`asset_value_cents`** stays as it is: integer, nullable, at least 0, US dollars.
- **The rights on `Bleachers` do not change.** The database lets an account manager update a
  bleacher and the page does not offer it; that stays.

**PowerSync and types**

- `AppSchema.ts` gets the table `BleacherModels` (`name`, `created_at`) and its Record type;
  `Bleachers` loses `model_number` and gains `model_uuid`.
- `database.types.ts` is regenerated with `npm run gtl` after `npx supabase db reset`. If the
  local database lags the repository's migrations, only the two touched tables are edited by
  hand, as the generator would write them.
- Step 4 of the checklist in `docs/POWERSYNC_ARCHITECTURE.md` (the registries keyed by table)
  is checked, and extended only if a registry lists tables.

## 5. Sync rules (`../br_powersync/config/sync_rules.yaml`)

- **Phones.** The mobile rule `SELECT * FROM "Bleachers"` becomes a list of columns: the 28
  columns of `Bleachers` other than `asset_value_cents` and `model_number` (and `model_uuid` is
  not added: phones have no list of models). maintenance-01 section 8 required this before the
  first value is stored, and the import of §3.5 stores the first values. The rule gets a
  comment: a column added to `Bleachers` later reaches the phones only when it is added here.
- **Web.** A stream for `BleacherModels` for admin, viewer, maintainer and account manager, in the
  shape of their `BleacherTypes` lines. Not for the accountant: no screen of theirs reads it.
- **Compile check** in the PowerSync container before and after: no errors, and the number of
  parameterised web buckets stays 2. If the compile refuses a rule for a table the database does
  not have yet, the models streams are committed in a second pass after the migration, and the
  deploy order in the final report says so.

## 6. Locked contracts

```ts
// src/types/tables/Bleachers.ts: InsertBleacher and UpdateBleacher gain
model_uuid?: string | null;
asset_value_cents?: number | null;

// src/app/assets/bleachers/_lib/types.ts: FormattedBleacher gains
modelName: string | null;
assetValueCents: number | null;

// src/app/assets/bleachers/_lib/db.ts: EditBleacherRow gains
model_uuid: string | null;
asset_value_cents: number | null;

// src/app/assets/bleachers/_lib/hooks/useBleacherForm.ts: BleacherFormState gains
modelUuid: string | null;
assetValue: string; // the text typed; "" = no value

// src/app/assets/bleachers/_lib/models.ts (new)
export type BleacherModelOption = { id: string; name: string };
export function modelKey(name: string): string; // D4
export function findModelByKey(models: BleacherModelOption[], name: string): BleacherModelOption | null;
export function useBleacherModels(): BleacherModelOption[]; // reactive, A to Z, case ignored
export async function addBleacherModel(name: string): Promise<BleacherModelOption>;

// src/app/assets/bleachers/_lib/functions.ts: new
export type AssetValueParse = { ok: true; cents: number | null } | { ok: false; message: string };
export function parseAssetValue(text: string): AssetValueParse; // §3.4
export function formatAssetValueInput(cents: number | null): string; // 6400050 -> "64000.50"
```

- **`addBleacherModel`** trims the name, refuses an empty one and one whose key is already in the
  list (it throws an error that carries the stored name), and otherwise writes the row with
  `typedExecute`.
- **The readers keep their types.** `RawServiceBleacherRow.modelNumber` and the dashboard's
  `modelNumber` field keep their names and types; only their queries change (§3.6, §9).
- **`expect<T>()`** is used on every new query, as CLAUDE.md requires.

## 7. Edge cases and errors

- **A name with the key of an existing model:** refused in the form (§3.2) and by the database
  (`23505`).
- **Two people add the same new model before they have synced:** the second insert is refused by
  the server (`23505`); the connector discards it with its toast, and the bleacher change that
  points to it is discarded too (`23503`). The person picks the model that exists and saves
  again. It needs two devices and one model name inside one sync gap.
- **Offline (PowerSync):** adding a model and saving a bleacher work from the local copy. The
  uploads keep their order, so the model reaches the server before the bleacher that points to it.
  Other devices see the model after their next sync.
- **A bleacher whose model has not synced to this device yet:** the select shows the placeholder.
  Saving does not wipe the model: the form keeps the stored `model_uuid`.
- **A role refused by the database** (the role changed while the sheet was open): `42501`, the
  connector's existing toast; no new handling.
- **Clerk:** no new authentication logic. A lapsed session is handled where it already is, in the
  PowerSync connector.
- **Value:** more than two decimals, a sign, a comma, a "$", letters, `.5` and anything above
  $21,474,836.47 stop the Save with a message. A pasted `$64,000.00` is refused for its "$" and
  comma; the message says to type `64000.00`.
- **Empty fields:** a bleacher with no model shows "—" in the table and the placeholder in the form;
  a bleacher with no value shows "—" and an empty input. An empty input is null, not zero.
- **A deleted bleacher** keeps its model and value; they show in the "Show deleted" list.
- **The import:** see §3.5. A list that is not 108 rows or does not total $10,233,000.00 stops the
  migration. A model text of only spaces cannot occur in the list.

## 8. The permissions matrix and the data dictionary (the same commit, CLAUDE.md)

No role gains or loses a level. What changes are the words.

**`permissionPageData.ts`, the row "Bleachers"** (levels stay: admin full, account manager read,
viewer read, maintainer full, developer none, driver none, accountant none):

- **The description** "This applies to the Assets page." gets: "A bleacher has a model, chosen from
  a list of models, and an asset value in US dollars; everyone who opens the page sees both."
- **The notes of admin and maintainer** get: "Also sets a bleacher's model, choosing it from the
  list or adding a new model to the list, and its asset value. A model cannot be renamed or
  removed from the app."
- **The notes of account manager and viewer** get: "They can see a bleacher's model and asset
  value but cannot change them or add a model."

**`dataDictionary.ts`:**

- **New table `BleacherModels`:** purpose "Manufacturer model codes of bleachers (TSP15-450,
  BR7-108). Not the pricing type: that is BleacherTypes." Column `name`: "Unique ignoring case,
  spaces and hyphens ('BR7-100' = 'BR-7-100'). Cannot be renamed or removed from the app." A new
  table without an entry breaks `npm run tc`.
- **`BleacherTypes`:** its purpose today says "Bleacher models (e.g. '10 Row')"; it is reworded
  to "Bleacher types (e.g. '10 Row'): the category that quotes and prices use. Not the model
  code: that is BleacherModels." so the word model means one thing.
- **`Bleachers`:** a note for `model_uuid` ("The bleacher's model (BleacherModels.id); null = not
  set."), and `asset_value_cents` becomes "Asset value, always USD; null = not set, which is not
  zero."
- **`dataDictionary.columns.test.ts`** is accepted with `-u` after the notes are in.

## 9. Amendments to earlier specs (docs only, the same commit)

- **dashboard-analytics-04, section 2.6:** the first bullet "A model is the `model_number` of a
  live bleacher" becomes "A model is the name of the model a live bleacher points to
  (`BleacherModels`), trimmed; equal names are the same model". `hasModelNumbers` is true when
  any live bleacher points to a model. The data line "`Bleachers`: `id`, `zone_uuid`,
  `model_number`" becomes the same columns with the name of the model. The types of its
  section 3 do not change.
- **D20 in the plan and in specs 01 to 05:** one line after D20: "Amended by
  bleacher-models-and-asset-value.md: the models are the rows of `BleacherModels`; the sentence
  that nothing can fill the field no longer holds."
- **repairs-06:** the line "Model number is `Bleachers.model_number`" becomes "is the name of the
  bleacher's model (`BleacherModels`)", with a one-line note after D88.

## 10. Tests (written first, red then green)

**Vitest** (`npm run test`):

- **`functions.test.ts` (Assets):** `parseAssetValue` gives 6400050 for `64000.50`, 6400000 for
  `64000`, 0 for `0` and `0.00`, 1999 for `19.99`, 6400000 for ` 64000`, null for an empty
  text, 2147483647 for `21474836.47`; it refuses `21474836.48`, `.5`, `64000.505`, `-1`,
  `64,000`, `$64000`, `1e3` and `abc`. `formatAssetValueInput` gives `64000.50`, `64000.00`, an
  empty text for null and `21474836.47` for 2147483647.
- **`models.test.ts`:** `modelKey` gives `tsp15450` for `TSP15-450`, `TsP15- 450` and
  `tsp 15 - 450`, `br7100` for `BR7-100` and `BR-7-100`, and different keys for `SPEEDY 45` and
  `Speedy4510`; `findModelByKey`; `addBleacherModel` writes one row with the trimmed name and,
  for a duplicate key or an empty name, writes nothing; the list query orders A to Z with case
  ignored.
- **`db.test.ts`:** insert and update carry `model_uuid` and `asset_value_cents`; the list and the
  single-bleacher queries join `BleacherModels` and select the value.
- **Component tests** (render to text; the repo has no jsdom, so clicks are covered by
  Playwright): the model select lists the names and shows the + button only for a form that can be
  edited; the form shows the typed value and a message for an invalid one; the table row shows
  `$64,000.50` and "—".
- **`serviceWindowQueries.test.ts` and `analyticsQueries.test.ts`:** their test tables get
  `BleacherModels` and `model_uuid`; the query returns the model's name, or null for a bleacher
  with no model; neither query mentions `model_number`; the asset value is still never read.
- **`permissionPageData.test.ts`:** the new words of the row "Bleachers".

**SQL** (`supabase/tests/bleacher_models.test.sql`, run through docker `psql` in a rolled-back
transaction, as the other SQL tests): the table exists and `Bleachers.model_number` is gone; the
key refuses `tsp 15 - 450` after `TSP15-450` and `BR-7-100` after `BR7-100`, and allows `SPEEDY 45`
beside `Speedy4510`; an empty or untrimmed name is refused; the rights of the seven roles (select
for admin, account manager, viewer and maintainer; insert for admin and maintainer; nobody
updates or deletes; developer, accountant and driver read nothing); a bleacher can point to a
model and a model that is in use cannot be deleted. `maintenance_schema.test.sql` T9 stops
setting `model_number`.

**The import** is checked by a dry run of its step in a rolled-back transaction on the local
database, with fixed bleachers for each case (used, deleted, absent, a model already in the list,
a value already set, a tie, a changed list that trips the guard). Its counts go into the report.

**Playwright** (written, not run; the report marks it SKIPPED), in
`src/features/bleacherModels/e2e/`, with a helper that makes a bleacher with the service role and
removes the models it created:

- **S1 (admin):** open a bleacher, + Add model with a new name, the select now shows it; type
  `64000.50`, Save. The table shows the model and `$64,000.50`; the sheet shows `64000.50`.
- **S2 (admin):** adding a name whose key equals an existing model shows
  `Already in the list as "..."` and adds nothing.
- **S3 (admin):** `64000.505` and `$64,000` stop the Save with a message.
- **S4 (maintainer):** the same as S1.
- **S5 (account manager) and S6 (viewer):** the sheet shows the model and the value, both
  disabled, with no + button.
- **S7 (admin):** the service window on /repairs shows the name of the bleacher's model (the
  existing fixture of `repairsServices.admin.spec.ts` now links a `BleacherModels` row).

## 11. Files

**Counted: 16, over the usual cap of 10.** It is one piece of work: the same form, row and table
files carry both fields, so cutting it would touch them twice. 3 new and 13 changed. (The first
text of this list said 14: it left out the two sheets, which pass the list of models to the form.)

New:

- `supabase/migrations/20261207130000_bleacher_models_and_asset_value.sql`
- `src/app/assets/bleachers/_lib/models.ts`
- `src/app/assets/bleachers/_lib/components/ModelSelect.tsx`

Changed:

- `src/types/tables/Bleachers.ts`
- `src/app/assets/bleachers/_lib/types.ts`, `db.ts`, `functions.ts`
- `src/app/assets/bleachers/_lib/hooks/useBleacherForm.ts`
- `src/app/assets/bleachers/_lib/components/BleacherFormFields.tsx`, `BleacherItemRow.tsx`
- `src/app/assets/bleachers/_lib/components/sheets/SheetAddBleacher.tsx`, `SheetEditBleacher.tsx`
- `src/app/assets/bleachers/page.tsx` (the two column headers)
- `src/features/repairs/db/serviceWindowQueries.ts`
- `src/features/dashboardAnalytics/db/analyticsQueries.ts`
- `src/features/analyticsMcp/dataDictionary.ts`

Not counted: every test and e2e file named in §10, `supabase/tests/maintenance_schema.test.sql`,
`src/features/repairs/e2e/helpers/repairsFixtures.ts`, `../br_powersync/config/sync_rules.yaml`,
`database.types.ts`, `AppSchema.ts`, `permissionPageData.ts`, and the docs of §9.

Not changed: the driver app, the Bleacher Type field and the way saving sets the type, the
buildAnalytics code and the dashboard's locked types, the service window component, the rights of
`Bleachers`.

## 12. Deploy order

1. **`br_powersync` first** (step 1 of `/deploy`): the mobile column list and the models streams.
2. **Then this repository:** the migration, which also runs the import, and the app.

The import stores the first asset values, so the new mobile rule must be live before the migration
runs anywhere phones read. `/deploy` keeps that order; a manual deploy must too. A local database
needs `npx supabase db reset`, then `npm run gtl` as in §4.

A local PowerSync service reads `sync_rules.yaml` when it starts. After the rules change, run
`docker restart br_powersync-powersync-1` and wait about half a minute while it processes the new
version. Until then the new table is not synced: a model added on the page is written and uploaded,
and then vanishes from the page, because the running rules do not carry it.

## 13. Not in this spec

- **Renaming, switching off or deleting a model**, and a page to manage models. A typo in a name is
  fixed by a developer in the database.
- **Showing the asset value anywhere but the Assets page:** not on Repairs, not on the dashboard,
  not the sheet's "Maint Cost % of Value", "Lifetime Maint Cost", "Fleet Status" or "Repairs
  Logged".
- **Limiting the value by role beyond what the page shows.** The streams `Bleachers.*` carry it to
  the devices of all five web roles that sync bleachers (admin, account manager, viewer,
  maintainer and accountant); the accountant has no Assets page. Phones never get it (§5).
- **A value in Canadian dollars, a value per model, a history of values.**
- **A bulk edit, and any import other than §3.5.**
- **Who may update a bleacher in the database.**
- **The driver app.**

## 14. Definition of done

- Every test of §10 written first, seen red, then green. The import is dry-run as in §10.
- `npm run tc` and `npm run test` pass; `npx prettier --check` on the touched files is clean
  (format only the touched files; the repo-wide check is red at baseline).
- The PowerSync compile check of §5 is run and its result reported.
- Playwright written and not run: the report says SKIPPED. Claude does not open the page in the
  Claude browser pane (it cannot run PowerSync); the user looks at it in their own browser.
- The matrix and the data dictionary of §8 in the same commit.
- The final report of CLAUDE.md, with the real tail of each command.
- The user's "Approved" on this spec before any code; a commit only when the user asks.

## 15. Result (2026-12-04)

**Checks run.**

- **`npm run tc`:** exit 0.
- **`npm run test`:** 747 files, 11,364 tests, all pass. The tests of this spec were written first
  and seen red (54 of 62 failing before the code existed; the two reader tests failing on
  `no such column: b.model_number`).
- **Prettier:** clean on every touched file except three that were already unformatted at HEAD
  (`db.ts`, `useBleacherForm.ts`, `page.tsx` of the Assets page); the only changes it still wants
  there are lines that are not part of this work.
- **SQL:** `bleacher_models.test.sql` passes (5 groups), `maintenance_schema.test.sql` T9 passes
  with the changed line, and a mutation run (a policy that lets everyone write) turns the rights
  test red. Run through docker `psql` in a rolled-back transaction; the local database was not
  changed.
- **The import**, dry-run in a rolled-back transaction on the local database: 105 rows used, 19
  models, $9,945,000.00 of value, 0 deleted bleachers filled, and the same counts after a second
  run. A changed list trips the guard. A model already in the list is reused, and a bleacher that
  already has a model and a value keeps them. The tie of `Speedy9-30` and `SPEEDY9-30` gave
  `Speedy9-30`, and `BR7-100` (4 rows) beat `BR-7-100` (2).
- **PowerSync compile** of `../br_powersync/config/sync_rules.yaml`, before and after: 25 sources,
  0 errors, 2 parameterised web buckets both times. The 28 columns of the mobile list equal the
  columns of `Bleachers` except `asset_value_cents` and `model_uuid`.
- **Playwright:** written (`src/features/bleacherModels/e2e/`, S1 to S6, and the fixture of S7),
  **not run**. Claude did not open the page in the browser pane (it cannot run PowerSync).

**Differences from the text above.**

- `checkInsertBleacherFormRules` gets a third argument, the Asset Value message, so that it joins
  the other errors in one toast (section 3.2). `ASSET_VALUE_MAX_CENTS` is exported from
  `functions.ts`.
- `data-field` and `data-testid` attributes are on the model cell, the value cell, the + button,
  the add row and its message, for the tests.
- `database.types.ts` was edited by hand for the two tables (the local database was not migrated,
  so `npm run gtl` would have regenerated it from the old schema). Run `npx supabase db reset`,
  then `npm run gtl`, and the diff should be empty.
- `src/features/repairs/e2e/helpers/repairsFixtures.ts` creates a `BleacherModels` row for bleacher
  A and removes it in `cleanup` (S7).

**Not done, and why.**

- **Nothing is committed.** The sync rules in `../br_powersync` are changed and uncommitted on the
  branch `q4-sprint4-maintenance-dashboard`.
- **The local database is not migrated.** To run the app locally: `npx supabase db reset`. The
  import runs there too and fills the local bleachers whose numbers are in the sheet.
- **A rule for a table the database does not have yet** (the four `BleacherModels` streams, which
  `/deploy` puts live before the migration) is accepted by the compile, which does not look at the
  database. How the running service treats it before the migration is not verified.
- **Found, not mine:** `maintenance_schema.test.sql` T2 fails on the local database because the
  category Jacks is switched off there (T2 wants all nine active). It fails the same without this
  work.

**Found after the first run on a local database (2026-12-04).**

- **The models vanished from the page.** The user had run the migration and added two models with
  the + button: both were in Postgres, one linked to a bleacher, but the select showed only "None"
  and the table showed no model. Cause: the local PowerSync service had started before
  `sync_rules.yaml` was edited, and its active rules (checked in Mongo, `powersync_demo.sync_rules`)
  did not mention `BleacherModels`, so the rows were dropped from the local copy once uploaded.
  `docker restart br_powersync-powersync-1` made version 3 of the rules active (about 25 s), and the
  four web buckets (admin, viewer, maintainer, account manager) now carry both models. The first
  report of this spec did not say that a local restart is needed; section 12 now does.
- **The import did not run locally.** The migration was applied by a reset, which runs the
  migrations on an empty database and loads `seed.sql` afterwards, so the import found no bleachers
  (0 models from it; the 2 are the user's). Section 3.5 now says so. Production has bleachers when
  the migration runs, so it is not affected.
