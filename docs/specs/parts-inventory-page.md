# Parts Inventory: the table on the page

Status: **APPROVED and IMPLEMENTED 2026-12-04, not committed** (9 decisions of the user, D1 to
D9; 0 open decisions; results in section 13).
Needs: [parts-inventory-tables.md](parts-inventory-tables.md) (the two tables, built and committed
as `6389b08f`) and the empty page `/parts-inventory` (committed `9351a25e`; admin and maintainer
only). Branch: `q4-sprint-4-finance`.
Scope: the list of parts on `/parts-inventory`, with a search, a row of totals, a window to add,
change and delete a part, and a Category field that creates and renames categories in place. No
database change, no migration, no sync rule: the page only reads and writes the two existing tables.

## 1. The request (user, 2026-12-04, translated)

Now implement the table on the page `/parts-inventory`. Everything, and the categories too, must
be creatable right on this page.

**What was found:**

- **The tables exist** (`PartsInventory`, `PartCategories`), with rights for admin and maintainer
  only and no delete policy. The local database does not have them until
  `npx supabase migration up` (or `db reset`) is run; the page shows nothing useful before that.
- **Nothing new to sync.** The web streams of admin and maintainer already carry `Users`,
  `Drivers` and `Zones`, which the page needs for the names of drivers and zones.
- **The patterns to follow:** the Vendors page (header with Add, search, table, a window opened
  by a click on a row), and the Contact field of Quotes & Bookings, `ContactPicker` on
  `EntitySearchSelect`: a card for the selected item, a "+ Create New ..." row, and a pencil on
  every row of the list and on the selected card that opens an Edit window.
- **Money:** the amount of a row is kept in cents with its own currency. `formatMoney` writes USD
  as `$` and CAD as `C$` from cents and a currency; it takes a number, so a total that may pass 2
  to the power 53 needs its own formatter (§3.4).
- **A driver has no name of its own:** the name is on `Users` through `Drivers.user_uuid`. A driver
  and a zone are different things; a driver has no zone.

## 2. Decisions taken by the user (2026-12-04)

- **D1 (categories):** created and edited only from the Category field of the part window. The
  field offers "+ Create Category" and a pencil, as the Contact field does. There is no tab and
  no list of categories anywhere else. Answer: "Only in the part window", with the user's words
  "and an Edit icon as for Contact in quotes and bookings".
- **D2 (what the pencil's window holds):** only the name, so a category can be renamed. Nothing in
  the app switches a category off or deletes it. Answer: "Only the name".
- **D3 (how "+ Create Category" works):** a small window with a Name field, filled with the text
  typed in the list's search. Save creates the category and chooses it at once. Answer: "Window
  with a name".
- **D4 (actions on a part row):** add, change and delete. A click on a row opens the same window
  as Add. Answer: "Add, change and delete".
- **D5 (deleting a part):** with a confirmation step inside the same window ("Delete this part?"),
  as a contact has. It is the soft delete of the tables spec: `deleted` is set, the row leaves the
  list and the totals, and only a developer brings it back. Answer: "With confirmation".
- **D6 (drivers in the Driver select):** only active drivers. A row whose driver is no longer
  active still shows that driver. Answer: "Active only".
- **D7 (totals):** one row under the table with the total quantity and the total cost, the cost
  apart for each currency. It counts the rows that are shown after the search. A row with no unit
  cost is left out of the cost, and a line under the totals says how many. Answer: "A row under
  the table" and "Do not count, with a note".
- **D8 (search):** one search box, no filters. Answer: "Search only".
- **D9 (order and paging):** a fixed order, zone, then driver, then category; clicking a header
  does nothing. No pager: every row is on the page. Answer: "Fixed: zone, driver, category" and
  "No pager".

**From the wording of the request (not asked):** the columns and their order are those of the
request and of Sam's sheet: Driver, Zone, Category, Description, Quantity, Notes, Unit Cost, Total
Cost. Both roles that open the page may do everything on it.

## 3. Behaviour

### 3.1 The page

- **Header:** the title "Parts Inventory", the subtitle that stays, and on the right a green
  button "+ Add part" (the look of "+ Add vendor").
- **Under the header:** one search box (§3.3), then the table (§3.2), then the totals row (§3.4).
- **While the first read runs:** "Loading parts...". **With no part at all:** "No parts yet." and
  no totals row. **With a search that matches nothing:** "No parts found." and no totals row.
- **State** (the search text) lives in memory only: it is not in the address and is not
  remembered.

### 3.2 The table

- **Columns, in this order:** Driver, Zone, Category, Description, Quantity, Notes, Unit Cost,
  Total Cost.
- **Cells:** Driver is the person's name ("First Last"), or "—" when nobody holds the part, or
  "Unnamed driver" when the driver has no linked user. Zone and Category are names. Description
  and Notes are text, or "—"; a long text is cut to one line and shows in full as a tooltip.
  Quantity is a number. Unit Cost and Total Cost are written with `formatMoney` in the row's
  currency (`$134.60`, `C$134.60`), or "—" when the unit cost is empty.
- **Total Cost of a row** is quantity times unit cost (never stored, D1 of the tables spec). The
  example row of the sheet, 2 times 13460 cents, shows `$269.20`.
- **A click on a row** opens the part window for it (§3.5). The row is a button for the keyboard
  too.
- **Order (D9):** by zone name, then by driver name, then by category name, then by description,
  all from A to Z with the case ignored. In the driver and description keys an empty value comes
  first, so the parts nobody holds head their zone. Ties are broken by `created_at`, oldest first.
- **Deleted rows** (`deleted` set) are never shown.

### 3.3 Search (D8)

- **What is matched:** the Category, Description, Driver name, Zone name and Notes of a row, joined
  with spaces, with the case ignored.
- **How:** the text is split on spaces; a row matches when every word is somewhere in that text.
  An empty search shows every row. Unit cost and quantity are not searched.

### 3.4 The totals row (D7)

- **Label:** "Total on hand". **Quantity:** the sum of the quantities of the rows shown.
- **Cost:** one amount for each currency that has a row with a unit cost, USD first, then CAD,
  each on its own line (`$269.20`, `C$40.00`). Amounts of two currencies are never added. When no
  row shown has a unit cost, the cost cell is "—".
- **The note:** when `N` rows shown have no unit cost, a line under the row says "N parts have no
  unit cost and are not in the cost total" ("1 part has no unit cost and is not in the cost
  total" for one). A row with no unit cost still counts in the quantity.
- **No floating point.** A row's total and every sum are worked out as whole cents in `bigint`
  (quantity and cents may each reach 2,147,483,647, and their product passes 2 to the power 53).
  The amounts are written by a small formatter with the same symbol and the same separators as
  `formatMoney`, taking a `bigint`.

### 3.5 The part window

One window for Add and for Edit; its title is "Add Part" or "Edit Part". Fields, top to bottom:

- **Zone \*:** a select of every zone, A to Z, placeholder "Select zone". Required.
- **Driver:** a select of the active drivers, A to Z by "First Last" (D6), that can be cleared;
  empty means nobody holds the parts. A driver with no linked user is not in the list. When an
  edited row's driver is not in the list (inactive), the select still shows that driver.
- **Category \*:** the category field of §3.6. Required.
- **Description:** one line of text, optional.
- **Quantity \*:** text, a whole number from 0 up to 2,147,483,647: digits only, no sign, no
  dot, no space inside. Required; `0` is a value. Anything else shows "Quantity: type a whole
  number, 0 or more" under the field.
- **Currency:** a select, USD or CAD, starting on USD for a new part.
- **Unit Cost:** text with the currency's symbol in front (`$` or `C$`). Dollars and cents typed
  with a dot, up to two decimals, no `$`, no comma, no sign, for example `134.60`; empty means
  unknown (not zero); `0` and `0.00` are a value. The largest is `21474836.47`. A refusal shows
  "Unit Cost: type dollars and cents with a dot, for example 134.60 (no $, commas or minus
  sign)" or "Unit Cost: the largest value is 21474836.47".
- **Total Cost:** a line that cannot be edited, `quantity * unit cost` written with `formatMoney`
  as the person types, or "—" when either is empty or invalid.
- **Notes:** a text area, optional.
- **Buttons:** Cancel and Save ("Add Part" on a new part, "Save Changes" on an edit). Save is
  disabled until Zone, Category and Quantity are filled and no field shows a refusal. In the Edit
  window, at the left, a red "Delete Part".
- **Save:** one local write (§4). A text field is trimmed; an empty Description or Notes is saved
  as null. On success a toast ("Part added." or "Part updated.") and the window closes. On an
  exception an error toast and the window stays open.
- **Delete:** "Delete Part" turns the window into the question "Delete this part?" with the text
  "It is hidden from the list and from the totals. Only a developer can bring it back." and the
  buttons Cancel (back to the form) and Delete. Delete sets `deleted`, shows "Part deleted." and
  closes the window. A confirmation is another view in the same window, not a second window.
- **The window keeps a snapshot** of the row taken at the click: a sync that changes the list
  does not reset what is typed.

### 3.6 The Category field (D1, D2, D3)

The field is an `EntitySearchSelect` of categories, the way `ContactPicker` is one of contacts.

- **The list:** the active categories, A to Z with the case ignored; a search box filters by name.
  The text "+ Create Category" is pinned at the top; "No categories found." when nothing matches;
  the empty card says "Select category...".
- **The selected card** shows the name, a pencil and a clear button. A stored category that is
  switched off (only a developer can do that) still shows on the card of a row that has it, but is
  not in the list.
- **"+ Create Category":** opens the category window in its Create form, with Name filled from
  the text typed in the list's search. Save creates an active category and chooses it in the part
  window at once; the category window closes and the part window stays open with everything typed.
- **The pencil**, on a list row or on the selected card, opens the category window in its Edit
  form with the stored name. Save renames the category and chooses it, as editing a contact
  chooses it. The window says "This renames the category for every part that uses it."
- **The category window:** the title "Create Category" or "Edit Category", one field Name \*, and
  Cancel and Save ("Add Category" or "Save Changes"). Nothing else: no delete and no Active switch
  (D2).
- **The name check, before anything is written:** the name is trimmed. Empty: "Enter a category
  name". The same as another category's name with the case ignored, counting categories switched
  off too: `Already in the list as "Jacks"` (with the stored name). In the Edit form the category
  itself does not count, so a change of case alone is allowed. A refused name writes nothing.
- **Both category windows open above the part window** (a layer class, as the contact windows have
  when opened from a window of their own).

## 4. Data

No migration, no sync rule, no change to `AppSchema.ts` or `database.types.ts`.

**Reads** (Kysely, compiled and passed to `useTypedQuery` with `expect<T>()`):

- **The parts:** `PartsInventory` with a `left join` to `Zones`, `Drivers` and `Users` (the
  driver's name) and `PartCategories`, where `deleted = 0`. Left joins, so a row whose zone,
  driver or category has not synced yet still appears, with "—" in that cell.
- **The categories:** every row of `PartCategories`, with `is_active`. The list takes the active
  ones; the name check and the selected card use all.
- **The zones:** `Zones`, by `display_name`. **The drivers:** `Drivers` joined to `Users`, where
  `is_active = 1`.

**Writes** (`typedExecute`, local first, uploaded by the existing connector):

- **Add part:** an insert with a new `uuid`, `created_at` now, `deleted` 0 and the form's fields.
- **Edit part:** an update of `zone_uuid`, `driver_uuid`, `part_category_uuid`, `part_description`,
  `quantity`, `unit_cost_cents`, `currency` and `notes`.
- **Delete part:** an update setting `deleted` to 1.
- **Create category:** an insert with a new `uuid`, `is_active` 1 and `created_at` now.
  **Rename category:** an update of `name`.

## 5. Locked contracts

```ts
type Currency = "USD" | "CAD";

type PartRow = {
  id: string;
  zoneId: string | null;
  zoneName: string | null;
  driverId: string | null;
  driverName: string | null; // "First Last"; null when nobody holds the part
  driverHasNoUser: boolean; // true: a driver is set but has no linked user
  categoryId: string | null;
  categoryName: string | null;
  description: string | null;
  quantity: number;
  unitCostCents: number | null; // null: unknown, not zero
  currency: Currency;
  notes: string | null;
  createdAt: string | null;
};

type CategoryOption = { id: string; name: string; isActive: boolean };

type PartFormValues = {
  zoneId: string | null;
  driverId: string | null;
  categoryId: string | null;
  description: string;
  quantity: string; // what is typed
  currency: Currency;
  unitCost: string; // what is typed
  notes: string;
};

type PartsTotals = {
  quantity: number;
  costCents: Partial<Record<Currency, bigint>>; // only currencies with a priced row
  rowsWithoutCost: number;
};

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };
```

The pure functions, tested without React:

```ts
declare function orderParts(rows: PartRow[]): PartRow[];
declare function filterParts(rows: PartRow[], search: string): PartRow[];
declare function rowTotalCents(row: PartRow): bigint | null;
declare function totalsOf(rows: PartRow[]): PartsTotals;
declare function formatCentsBig(cents: bigint, currency: Currency): string;
declare function parseQuantity(text: string): Parsed<number>;
declare function parseUnitCost(text: string): Parsed<number | null>; // null: empty
declare function checkCategoryName(
  name: string,
  categories: CategoryOption[],
  editingId: string | null,
): Parsed<string>; // the trimmed name
declare function partFormErrors(values: PartFormValues): string[];
```

The writes are `createPart`, `updatePart`, `deletePart`, `createCategory` and `renameCategory`.
Changing these shapes needs this spec updated and a new "Approved".

## 6. Edge cases and errors

- **No tables locally:** before the migration is applied, the reads fail or are empty and the page
  says "No parts yet."; this is not handled specially.
- **Offline:** every write is local first and uploads when the device is online again.
- **A part whose zone, driver or category has not synced yet** shows "—" there. Opening it leaves
  that select empty; Save needs a Zone and a Category, so they are chosen again.
- **Two people change the same row:** the last write wins, as everywhere in the app.
- **A duplicate category made on two devices at once:** the second upload is refused (`23505`) and
  dropped with the connector's toast; a part that already points at it is then refused (`23503`)
  and dropped the same way.
- **A role removed while the window is open:** the server refuses the upload (`42501`) and the
  connector shows its toast.
- **A category switched off by a developer** disappears from the list and stays on the rows that
  have it. Nothing in the app can switch it back on.
- **A quantity or an amount above the column's limit** is refused in the window, so no write
  reaches the server.
- **A deleted part** cannot be reached from the app; the totals never count it.

## 7. The permissions matrix and the data dictionary

**`permissionPageData.ts`, the row "Parts Inventory"** (levels stay: admin full, maintainer full,
every other role none):

- **The description** no longer says the page is empty. It says: the Parts Inventory page lists
  the on-hand spare parts with their driver, zone, category, description, quantity, notes, unit
  cost and total cost, with a search and a row of totals per currency; a part is added, changed
  and deleted in a window; the Category field creates and renames categories; it is open to
  administrators and maintainers only.
- **The notes of admin and maintainer:** "Opens the page, adds a part, changes any field of it and
  deletes it (the row is hidden and only a developer can bring it back). Creates a category from
  the Category field and renames any category. A category cannot be deleted or switched off from
  the app."
- **The other roles' notes** stay as they are.
- **`ROLE_DESCRIPTIONS.maintainer`:** the sentence "Also has the Parts Inventory page, which is
  empty for now." becomes "Also has the Parts Inventory page, where they list, add, change and
  delete the spare parts drivers hold and create and rename part categories."

**`dataDictionary.ts`:** the note of `PartCategories.name` gets: "The app adds and renames
categories; it never switches one off or deletes it, so is_active is false only where a developer
set it." Nothing else about the data changes.

## 8. Tests (written first, red then green)

**Vitest** (`npm run test`; the repo's environment is node, so components are rendered to text
with `renderToStaticMarkup` and clicks are covered by Playwright):

- **`partRows.test.ts`:** `orderParts` puts zones A to Z, then parts with no driver first, then
  drivers A to Z, then categories A to Z, with the case ignored; `filterParts` needs every word
  and searches category, description, driver, zone and notes but not numbers; `rowTotalCents`
  gives 26920n for 2 times 13460 and null for no unit cost; `totalsOf` sums the quantity of all
  rows, adds cost per currency without mixing USD and CAD, leaves a priced-less row out of the
  cost and counts it in `rowsWithoutCost`, and is exact for 2147483647 times 2147483647;
  `formatCentsBig` gives `$269.20`, `C$1,234.56`, and the same text as `formatMoney` for small
  amounts.
- **`partForm.test.ts`:** `parseQuantity` accepts `0`, `7`, `2147483647` and refuses empty,
  `-1`, `1.5`, `1 2`, `abc` and `2147483648`; `parseUnitCost` gives 13460 for `134.60`, 0 for
  `0`, null for empty, 1999 for `19.99` (not through floating point), and refuses `.5`, `134.605`,
  `$5`, `1,000`, `-1` and `21474836.48`; `partFormErrors` lists a missing zone, category and
  quantity.
- **`partForm.test.ts`, the name check:** `checkCategoryName` trims, refuses an empty name,
  refuses `jacks` next to `Jacks` with `Already in the list as "Jacks"` even when `Jacks` is
  switched off, and lets the category being edited change its own case.
- **`partsDb.test.ts`:** the parts query, run against a small in-memory SQLite as
  `serviceWindowQueries.test.ts` does, returns the driver's name, the zone, the category and the
  currency, leaves out a `deleted` row, keeps a row whose category is missing, and the writes
  (`createPart`, `updatePart`, `deletePart`, `createCategory`, `renameCategory`) produce the
  expected statements and values.
- **Component tests:** the table shows the eight headers in order, "—" for empty cells and
  `$269.20` for the example row; the totals row shows the quantity, one cost line per currency and
  the note for rows with no unit cost, and is absent for no rows; the page shows "+ Add part", the
  search box, "No parts yet." and "No parts found."; the part window shows its fields, "Delete
  Part" only when editing, the total as typed, and the confirmation view; the category field shows
  "+ Create Category" and the pencil; the category window shows the prefilled name and the note on
  rename.
- **`permissionPageData.test.ts`:** the new words of the row and of the maintainer's description,
  and that "empty for now" is gone. **`dataDictionary.test.ts`:** the new note of
  `PartCategories.name`. **`src/app/parts-inventory/page.test.tsx`:** the route renders the page
  and keeps its layout.

**Playwright** (written, not run; the report marks it SKIPPED), in
`src/features/partsInventory/e2e/`, with a helper that makes a zone, a driver and a category with
the service role and removes what the tests made:

- **S1 (admin):** Add part; in the Category field, type a new name, "+ Create Category", Save in the
  small window; the new category is chosen; fill Zone, Quantity and Unit Cost; Save. The row is in
  the table and the totals row shows its cost.
- **S2 (admin):** click a row, change the quantity, Save; the Total Cost of the row and the totals
  change.
- **S3 (admin):** Delete Part, Cancel keeps the row; Delete Part, Delete removes it from the table
  and from the totals.
- **S4 (admin):** the search finds a row by a word of its notes and by its driver's name, and
  "No parts found." appears for a word nobody has.
- **S5 (admin):** the pencil beside Category renames a category; the table shows the new name.
- **S6 (admin):** a category name that exists in another case is refused with the message.
- **S7 (admin):** a USD row and a CAD row give two cost lines in the totals; a row with no unit cost
  adds the note.
- **S8 (maintainer):** the same as S1.

The e2e specs of the empty page (admin, maintainer, account manager) stay as they are.

## 9. Files

**Counted: 12, over the usual cap of 10.** It is one piece of work, the page, and the table, the
window and the category field share the same reads, types and helpers, so cutting it would split
one logic. 10 new and 2 changed.

New:

- `src/features/partsInventory/components/PartsInventoryPage.tsx`
- `src/features/partsInventory/components/PartsTable.tsx`
- `src/features/partsInventory/components/PartWindow.tsx`
- `src/features/partsInventory/components/CategoryPicker.tsx`
- `src/features/partsInventory/components/CategoryWindow.tsx`
- `src/features/partsInventory/db/partsDb.ts`
- `src/features/partsInventory/db/categoriesDb.ts`
- `src/features/partsInventory/hooks/usePartsInventory.ts`
- `src/features/partsInventory/utils/partRows.ts`
- `src/features/partsInventory/utils/partForm.ts`

Changed:

- `src/app/parts-inventory/page.tsx` (renders the page component)
- `src/features/analyticsMcp/dataDictionary.ts` (one note)

Not counted: every test and e2e file named in §8, `permissionPageData.ts`, and the docs.

Not changed: the migration, `AppSchema.ts`, `database.types.ts`, the sync rules, `accessConfig.ts`,
the sidebar, the driver app.

## 10. Deploy order

No ordering of its own. The migration of the tables spec and the `br_powersync` streams must be
live first, as that spec says; this spec adds nothing to either.

## 11. Not in this spec

- **Filters and sorting by a header,** a pager, a "show deleted" switch and a way to restore a
  deleted part.
- **A page or a tab for categories,** switching a category off or on, and deleting one.
- **A link from a part to a bleacher,** a history of changes, a stored total, a rule against
  identical rows, and a quantity stepper in the table.
- **Showing parts to any role but admin and maintainer,** or on phones.
- **An import of the sheet's one row** or any other data.

## 12. Definition of done

- Every test of §8 written first, seen red, then green.
- `npm run tc` and `npm run test` pass; `npx prettier --check` on the touched files is clean
  (format only the touched files; the repo-wide check is red at baseline).
- Playwright written and not run: the report says SKIPPED. Claude does not open the page in the
  Claude browser pane (it cannot run PowerSync); the user looks at it in their own browser, after
  the migration of the tables spec is applied locally.
- The matrix and the data dictionary of §7 in the same commit.
- The final report of CLAUDE.md, with the real tail of each command.
- The user's "Approved" on this spec before any code; a commit only when the user asks.

## 13. Result (2026-12-04)

**Built as specified.** Counted files: 12 (10 new and 2 changed), as in §9.

- **The page:** `PartsInventoryPage` (the view and the page with its state), `PartsTable` (the table
  and the totals row), `PartWindow` (the form, the question before a delete, and the Dialog),
  `CategoryPicker` (the `EntitySearchSelect` of categories) and `CategoryWindow` (Create and Edit).
  The route `src/app/parts-inventory/page.tsx` renders the page.
- **Data:** `partsDb` (the parts, zones and drivers queries and the writes of a part),
  `categoriesDb`, and the hooks `usePartRows`, `usePartCategories`, `usePartZones` and
  `usePartDrivers` in one file. No migration, no sync rule, no change to `AppSchema.ts` or
  `database.types.ts`.
- **Pure code:** `partRows.ts` (order, search, totals, the `bigint` formatter) and `partForm.ts`
  (quantity, unit cost, the form, the category name check).
- **Matrix and dictionary** in the same change: the row "Parts Inventory" and the maintainer's
  description of `permissionPageData.ts` (one shared note for admin and maintainer), and the note
  of `PartCategories.name` in `dataDictionary.ts`.
- **Tests, written first and seen red:** 128 in 9 files for this work: `partRows` 34, `partForm` 26,
  `partsDb` 14 (the parts query is run on an in-memory SQLite), `PartsTable` 14,
  `PartsInventoryPage` 9, `PartWindow` 14, `CategoryWindow` 7, `CategoryPicker` 7 and the route 3.
  The tests of the matrix and of the dictionary were changed and seen red first too.
- **Playwright, written and not run:** `partsInventoryPage.admin.spec.ts` (S1 to S7),
  `partsInventoryPage.maintainer.spec.ts` (S8) and a helper that seeds and removes its data. The
  three e2e specs of the empty page no longer look for the text "This page is empty for now.".

**Checks (real output):** `npm run tc` exit 0; `npx vitest run` 756 files and 11513 tests passed
(11387 before); prettier clean on the touched files.

**Where the code differs from the text of the spec, or adds to it:**

- **The order treats numbers inside a name as numbers,** so "Zone 2" comes before "Zone 10" (the
  spec says A to Z with the case ignored). The same goes for the zone and driver lists.
- **`BigInt()` calls instead of `0n` literals:** the project compiles for ES2017, which refuses a
  `bigint` literal. The values are the same.
- **More exports than the contract lists,** all in the files of §9: `toPartRow`, `partDriverLabel`,
  `totalsCostLines`, `noCostNote`, `toCategoryOption`, `activeCategories`, `zoneSelectOptions` and
  `driverSelectOptions` in `partRows.ts`; `emptyPartForm`, `formFromRow`, `formToWrite`,
  `formTotalCents`, `formatUnitCostInput` and the two limits in `partForm.ts`. The types and the
  functions of §5 are as locked. `PartWindowBody` and `CategoryWindowBody` are exported so a test
  can draw them without a browser.
- **A driver that exists but has no user at all on this device** reads as "Unnamed driver", the
  same as one with no linked user.
- **The open Category list** ("+ Create Category" and the pencil on a row) cannot be drawn by a
  static test: the unit test checks how the picker wires `EntitySearchSelect`, and Playwright S1,
  S5, S6 and S8 click the real list.

**Not done, and why:**

- **No look at the page in a browser.** The Claude browser pane cannot run PowerSync, and the local
  database does not have the two tables until `npx supabase migration up` is run. The user looks at
  it in their own browser after that.
- **Playwright is not run** (the user's rule): the report says SKIPPED.
- **Nothing is committed.**
