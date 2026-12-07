# Parts Inventory: the tables

Status: **APPROVED and IMPLEMENTED 2026-12-04, not committed** (10 decisions of the user, D1 to
D10; 0 open decisions; results in section 15).
Needs: the empty page `/parts-inventory` (committed `9351a25e`; admin and maintainer only) and
[maintenance-01-database-schema.md](maintenance-01-database-schema.md) (`Zones`, `Drivers`, the
type `public.currency` and the pattern of `DamageCategories`). Branch: `q4-sprint-4-finance`.
Scope: two new tables, who may read and write them, their place in PowerSync, the words of the
data dictionary and the tests. No screen: the page stays empty.

## 1. The request (user, 2026-12-04, translated)

We need new tables. `PartsInventory` with the columns Driver_uuid, Zone_uuid, PartCategory_Uuid,
PartDescription, Quontity, Notes, Unit Cost, Total cost. And a table PartCategory with
CategoryName. "Maybe they should be improved? What do you think?"

**What was found:**

- **Sam's sheet, tab Driver Parts Tracker** (id `1rz80xAoBtDzta7eYHvkKVyaDs-RRGzelufiamMKMi6w`),
  titled "Driver on-hand parts inventory: current backup inventory held on-hand by field drivers
  across operating zones". Columns: Driver Name, Operating Zone, Part Category, Part
  Description, Qty On-Hand, Target Bleacher / Notes, Unit Cost, Total Cost.
- **The tab has one data row:** Matt Pilcher, Zone 2, Jacks, "Amazon Drill Ready Jacks", 2, "Sent
  x2 amazon jacks to test on unit 27", $134.60, $269.20. Below it a total row, "Total On-Hand
  Parts in Field": 2 and $269.20.
- **Total cost is quantity times unit cost:** 2 times 13460 cents is 26920 cents, $269.20. A
  stored total can drift from its parts: with the quantity changed to 3 and the total left alone
  it would still say 26920, and 40380 is right.
- **A driver has no zone.** `Drivers` has no zone column, and the name of a driver is on `Users`
  (through `Drivers.user_uuid`). So the zone of a part is information of its own.
- **Money is integer cents** in a column ending in `_cents`. Repairs also carry a currency
  (`public.currency`: USD or CAD), because a zone can hold regions of both countries.
- **`DamageCategories`** is the pattern for a list that is switched off, never deleted: a unique
  `name` and `is_active`, written by admin and maintainer. It has nine categories made for damage
  reports; the user asked for a list of parts categories of its own.

## 2. Decisions taken by the user (2026-12-04)

- **D1 (total cost):** not stored. There is no column for it. The total is quantity times unit
  cost, worked out where it is shown and in queries. Answer: "Do not store".
- **D2 (currency):** every row has its own currency, USD or CAD, as repairs have. Totals are shown
  apart for each currency and never added together. Answer: "Currency in every row".
- **D3 (driver):** optional. A part may be in a zone with nobody holding it. The zone is always
  required. Answer: "Driver is optional".
- **D4 (the sheet's "Target Bleacher / Notes"):** only `notes`, one text column as the request
  says. There is no link to a bleacher. Answer: "Only Notes".
- **D5 (categories):** a table with a unique `name` (case ignored) and `is_active`. A category is
  switched off, never deleted, so a row of parts always has a live category. Answer: "name +
  is_active".
- **D6 (first categories):** none. The table starts empty. Answer: "Empty".
- **D7 (deleting a part row):** a soft delete, a column `deleted` as on `Vendors` and `Events`.
  The row is hidden and stays; it can be restored only in the database, as no screen restores
  it. Answer: "Soft delete", with the user's words "restored only through the database".
- **D8 (what this work covers):** the tables only: migration, rights, sync, the data dictionary
  and tests. The page stays empty. Answer: "Tables only".
- **D9 (identical rows):** allowed. Nothing in the database stops a second row with the same
  driver, zone, category and description. Answer: "Free rows".
- **D10 (required fields):** of the fields that could be optional, only the category is
  required. A part description and a unit cost may be empty. Zone, quantity and currency are
  required always, and the driver is optional (D3). Answer: "Part category".

**Names (the repository's rules change the spelling of the request):**

- **N1:** the tables are `PartsInventory` and `PartCategories`, in the plural as `Vendors`, `Zones`
  and `DamageCategories` are.
- **N2:** the columns are in snake_case: `driver_uuid`, `zone_uuid`, `part_category_uuid`,
  `part_description`, `quantity` (the request's "Quontity"), `notes`, `unit_cost_cents`. The
  request's CategoryName is `name`. The request's "Total cost" has no column (D1).

## 3. Behaviour

- **A row of `PartsInventory`** is one kind of part held in one zone, by one driver or by nobody:
  the category, an optional description, how many, what one costs, and a note. It is the
  current stock only. A change overwrites the row; there is no history of changes.
- **The example row of the sheet** would be: zone 2, the driver Matt Pilcher, the category Jacks,
  the description "Amazon Drill Ready Jacks", quantity 2, unit cost 13460 cents, currency USD,
  notes "Sent x2 amazon jacks to test on unit 27". Its total is 2 times 13460 = 26920 cents,
  shown as $269.20.
- **The total of a row** is `quantity * unit_cost_cents`. It is empty (not zero) when the unit
  cost is empty. A total of many rows is a sum per currency, and the sum is worked out in a
  wider number than the 32-bit column, so many pieces at a high price cannot overflow it.
- **Quantity** is a whole number, zero or more. A row with 0 is valid (stock that ran out and is
  kept).
- **Deleting** sets `deleted` to true. A deleted row is left out of every list and every total.
  Nothing in the app sets it back (D7).
- **A category** has a name that no other category has, whatever the case. It can be renamed at
  any time: rows point to it by id. It is switched off with `is_active`, never deleted: rows
  that use it keep it, and a switched-off category is not offered for new rows.
- **Who:** an administrator and a maintainer read, add and change parts and categories. Nobody
  else reads either table. This is the same audience as the page. Phones get nothing: the
  sheet is about parts held by drivers, but a driver sees none of it, and the driver app is not
  changed.

## 4. Database

One migration file, `supabase/migrations/20261207140000_parts_inventory_tables.sql`. While it is
unpushed it is edited in place, never followed by a second file; a local database that applied
an older text needs `npx supabase db reset`.

**`PartCategories` (new)**

- **`id`:** uuid, primary key, `default gen_random_uuid()`.
- **`created_at`:** timestamptz, not null, `default now()`.
- **`name`:** text, not null, a check that it is not empty and has no space at either end.
- **`is_active`:** boolean, not null, `default true`.
- **A unique index** on `lower(name)`. A second category with the same name, whatever the case,
  is refused with `23505`.
- **Rights:** row level security on. Select, insert and update: admin and maintainer. No delete
  policy: a category is switched off, not removed.

**`PartsInventory` (new)**

- **`id`:** uuid, primary key, `default gen_random_uuid()`.
- **`created_at`:** timestamptz, not null, `default now()`.
- **`zone_uuid`:** uuid, not null, a foreign key to `Zones(id)`.
- **`driver_uuid`:** uuid, nullable, a foreign key to `Drivers(id)` (D3).
- **`part_category_uuid`:** uuid, not null, a foreign key to `PartCategories(id)` (D10).
- **`part_description`:** text, nullable (D10).
- **`quantity`:** integer, not null, a check that it is at least 0. No `default`: whoever writes
  a row says how many.
- **`unit_cost_cents`:** integer, nullable (D10), a check that it is at least 0 when present.
- **`currency`:** `public.currency`, not null, `default 'USD'` (D2).
- **`notes`:** text, nullable.
- **`deleted`:** boolean, not null, `default false` (D7).
- **No column for the total** (D1) and no index beyond the primary key: no screen reads the
  table yet.
- **Rights:** row level security on. Select, insert and update: admin and maintainer. No delete
  policy: a part row is hidden with `deleted`, and a real `delete` through the API removes
  nothing. An update of `deleted` back to false is allowed to the same two roles (the database
  cannot tell the direction), but no screen offers it.

The foreign keys have no cascade: a zone, driver or category that a row points to cannot be
deleted from under it.

## 5. PowerSync and types

- **`AppSchema.ts`** gets the two tables and their Record types, as `BleacherModels` has.
  `PartCategories`: `created_at`, `name`, `is_active`. `PartsInventory`: `created_at`,
  `zone_uuid`, `driver_uuid`, `part_category_uuid`, `part_description`, `quantity`,
  `unit_cost_cents`, `currency`, `notes`, `deleted`. Integers and booleans are
  `column.integer` (a boolean reads back as 0 or 1), the rest `column.text`.
- **`database.types.ts`** is regenerated with `npm run gtl` after `npx supabase db reset`. If
  the local database lags the repository's migrations, only the two new tables are written by
  hand, as the generator would write them.
- **Step 4 of the checklist** in `docs/POWERSYNC_ARCHITECTURE.md` (the registries keyed by
  table) is checked, and extended only if a registry lists tables. `BleacherModels` is in none.

## 6. Sync rules (`../br_powersync/config/sync_rules.yaml`)

- **Web, for admin and for maintainer only:** one stream for `PartCategories` and one for
  `PartsInventory` in each of the two role sections, in the shape of their `BleacherModels` lines
  (4 new lines). Not for account manager, viewer, accountant or developer: they have no reader.
- **Mobile:** nothing. Phones do not get these tables.
- **The file already carries uncommitted lines** of the bleacher models work; the new lines are
  added beside them, and both go out together at deploy.
- **Compile check** in the PowerSync container before and after: no errors, and the number of
  parameterised web buckets stays 2. If the compile refuses a rule for a table the database does
  not have yet, the new streams are committed in a second pass after the migration, and the
  final report says so.

## 7. Locked contracts

The shape a reader gets from the local database (what `AppSchema.ts` declares, with `id`):

```ts
type PartCategoriesRow = {
  id: string;
  created_at: string | null;
  name: string | null;
  is_active: number | null; // 1 or 0
};

type PartsInventoryRow = {
  id: string;
  created_at: string | null;
  zone_uuid: string | null;
  driver_uuid: string | null; // null: nobody holds the parts
  part_category_uuid: string | null;
  part_description: string | null;
  quantity: number | null;
  unit_cost_cents: number | null; // null: cost unknown, not zero
  currency: string | null; // "USD" or "CAD"
  notes: string | null;
  deleted: number | null; // 1 or 0
};
```

The total is not in the contract (D1). Changing these shapes, or the names of N1 and N2, needs
this spec updated and a new "Approved".

## 8. Edge cases and errors

- **A negative quantity or unit cost, an empty or untrimmed category name:** refused by the
  database with `23514`.
- **A category name that exists, in any case:** refused with `23505`.
- **A currency other than USD or CAD:** refused by the type (`22P02`).
- **A missing zone, category or quantity:** refused with `23502` (not null). A zone or category
  that does not exist: `23503`.
- **A write from any role but admin and maintainer:** refused by row level security (`42501`
  on insert, no row changed on update). The web app drops an upload the server refuses with a
  data exception (class 22), an integrity violation (class 23) or `42501`, and shows a toast, so
  the queue does not stall.
- **Offline:** a write is local first and uploads when the device is online again; nothing in
  this spec changes that.
- **A switched-off category or a deleted row** still points where it pointed; nothing is
  rewritten.
- **A driver who is no longer active** can still be the driver of a row.
- **The biggest unit cost** is 2,147,483,647 cents ($21,474,836.47), the largest integer.
- **Clerk and sign-in** are not touched: no endpoint and no page changes.

## 9. The permissions matrix and the data dictionary

**`permissionPageData.ts`:** no change in this spec. No role gains or loses anything it can do in
the app, because there is no screen yet. The row "Parts Inventory" still describes an empty page.
The spec that puts a list on the page updates its description and its notes.

**`dataDictionary.ts`** (a new table without an entry breaks `npm run tc`):

- **New table `PartsInventory`:** purpose "On-hand spare parts: one row is a kind of part held in
  a zone, by a driver or by nobody. Current stock only, no history. There is no total column:
  total cost = quantity \* unit_cost_cents, empty when the unit cost is empty; sum it per
  currency." Column notes: `unit_cost_cents` "Cost of one piece in the row's currency; null =
  unknown, which is not zero."; `currency` "USD or CAD; never add the two."; `driver_uuid` "Who
  holds the parts (Drivers.id); null = nobody in particular."; `deleted` "Exclude deleted =
  true.".
- **New table `PartCategories`:** purpose "Categories of spare parts (Jacks, Tires) that
  PartsInventory rows are sorted into. Not damage categories: that is DamageCategories." Column
  note: `name` "Unique ignoring case. Never deleted: is_active = false switches a category off
  for new rows; old rows keep it.".
- **The rule "Soft deletes"** gets `deleted = false` on `PartsInventory`.
- **The rule "Currency, never add CAD and USD"** gets: "Parts have PartsInventory.currency."
- **`dataDictionary.columns.test.ts`** is accepted with `-u` after the notes are in.

## 10. Tests (written first, red then green)

**SQL** (`supabase/tests/parts_inventory.test.sql`, run through docker `psql` in a rolled-back
transaction, as the other SQL tests):

- **T1:** both tables exist with the columns, types and nullability of §4; `PartsInventory` has
  no total column.
- **T2:** a row made with only the required fields starts with currency USD and `deleted` false;
  a category starts active.
- **T3:** refused: quantity -1 and unit cost -1 (`23514`), currency `EUR` (`22P02`), an empty
  and a space-padded category name (`23514`), `jacks` after `Jacks` (`23505`), a missing zone,
  category or quantity (`23502`), an unknown zone and an unknown category (`23503`).
- **T4:** allowed: no driver, no description, no unit cost, unit cost 0, quantity 0, and two
  rows with the same driver, zone, category and description (D9).
- **T5:** a category, a zone or a driver that a row points to cannot be deleted.
- **T6:** the rights of the seven roles (admin, account manager, viewer, maintainer, developer,
  accountant, driver): select, insert and update on both tables only for admin and maintainer;
  everyone else reads nothing, and an insert is refused.
- **T7:** nobody deletes: a `delete` as admin and as maintainer removes no row of either table.
- **T8:** admin and maintainer set `deleted` to true and back to false, and switch a category off
  and on; the other roles change nothing.
- **Mutation runs:** with a policy dropped, or a check removed, the test goes red.

**Vitest** (`npm run test`):

- **`dataDictionary.test.ts`:** both tables have an entry; the purpose of `PartsInventory` says
  there is no total column and gives the formula; the rule "Soft deletes" names `PartsInventory`;
  the currency rule names `PartsInventory.currency`.
- **`dataDictionary.columns.test.ts`:** the snapshot gets the new columns (`-u`).
- **`npm run tc`** checks that `AppSchema.ts` matches `database.types.ts` for both tables and
  that the dictionary has an entry for each.

**Playwright:** none, there is no screen. The report marks it SKIPPED and says why.

## 11. Files

**Counted: 2** (under the cap of 10): 1 new and 1 changed.

New:

- `supabase/migrations/20261207140000_parts_inventory_tables.sql`

Changed:

- `src/features/analyticsMcp/dataDictionary.ts`

Not counted: `supabase/tests/parts_inventory.test.sql`, `dataDictionary.test.ts`,
`dataDictionary.columns.test.ts` and its snapshot, `AppSchema.ts`, `database.types.ts`,
`../br_powersync/config/sync_rules.yaml` and this spec.

Not changed: the page `/parts-inventory`, the sidebar, `accessConfig.ts`,
`permissionPageData.ts`, the driver app.

## 12. Deploy order

1. **`br_powersync` first** (step 1 of `/deploy`): the four new web streams.
2. **Then this repository:** the migration and the app.

A local database needs `npx supabase db reset`, then `npm run gtl` as in §5. A local PowerSync
service reads `sync_rules.yaml` when it starts: after the rules change, run
`docker restart br_powersync-powersync-1` and wait about half a minute. Until then the new
tables are not synced and a row written on a device vanishes from it after the upload.

## 13. Not in this spec

- **Anything on the page:** the list, the forms to add, change and delete a part, the choice of
  a driver and a zone, the totals, and the reads of `Drivers`, `Zones` and `Users` that a
  list of names needs. The page stays empty.
- **A screen for categories.** The list starts empty and nothing can fill it: until a screen
  exists a developer adds categories in the database.
- **Restoring a deleted row from the app,** a history of changes, a stored total, a link to a
  bleacher, and any rule against identical rows.
- **Importing the sheet's one row** or any other data.
- **Showing parts to phones or to any role other than admin and maintainer.**
- **The words of the matrix row "Parts Inventory"** (§9).

## 14. Definition of done

- Every test of §10 written first, seen red, then green. The mutation runs go red.
- `npm run tc` and `npm run test` pass; `npx prettier --check` on the touched files is clean
  (format only the touched files; the repo-wide check is red at baseline).
- The PowerSync compile check of §6 is run and its result reported.
- Playwright SKIPPED: no screen.
- The data dictionary of §9 in the same commit.
- The final report of CLAUDE.md, with the real tail of each command.
- The user's "Approved" on this spec before any code; a commit only when the user asks.

## 15. Result (2026-12-04)

**Built as specified.** Counted files: 2 (the migration and `dataDictionary.ts`), as in §11.

- **Migration** `supabase/migrations/20261207140000_parts_inventory_tables.sql`: the two tables,
  the unique index on `lower(name)`, the checks, the foreign keys, and select, insert and update
  policies for admin and maintainer on both tables; no delete policy.
- **SQL test** `supabase/tests/parts_inventory.test.sql`: T1 to T8 green in a rolled-back docker
  `psql` run (the migration and the test are undone afterwards, so the local database is
  untouched). Seen red first, with no migration (fails at T1). Six mutation runs went red: a
  policy for everyone on `PartsInventory` (T7), the quantity check dropped (T3a), a delete policy
  on `PartCategories` (T7), the name index dropped (T3g), the currency start changed (T2c) and a
  select policy for everyone on `PartCategories` (T6).
- **`AppSchema.ts`:** both tables and their Record types. **`database.types.ts`:** both tables
  written by hand, as the generator writes them (see below).
- **`dataDictionary.ts`:** the two entries, `PartsInventory` in the rule "Soft deletes" and its
  currency in the currency rule (whose `source` also names the migration). **`dataDictionary.test.ts`:**
  4 new tests. **`dataDictionary.columns.test.ts`:** the snapshot accepted with `-u`; it gained
  exactly the 15 new columns (4 and 11) and lost none.
- **Sync rules** (`../br_powersync/config/sync_rules.yaml`): 4 new lines, `PartCategories` and
  `PartsInventory` for admin and for maintainer. Compiled in the PowerSync container with the
  service's own library: 0 errors; 25 sources and 10 web sources before and after; the
  parameterised web buckets stay 2; the compiled rules mention both tables.

**Checks (real output):** `npm run tc` exit 0; `npx vitest run` 748 files and 11387 tests
passed (11383 before, the 4 new dictionary tests); prettier clean on the touched files
(`database.types.ts` is in `.prettierignore`). Playwright SKIPPED: there is no screen.

**Not done, and why:**

- **The migration is not applied to the local database,** and `npm run gtl` was not run. The
  local database is in step with the repository (204 migrations, the last one `20261204140000`),
  but applying a migration to the user's development database is the user's step. After
  `npx supabase migration up` (or `db reset`), run `npm run gtl`: the diff of
  `database.types.ts` should be empty if the hand-written text matches the generator.
- **The local PowerSync service was not restarted,** so it still runs the old rules. After the
  migration is applied, `docker restart br_powersync-powersync-1` (§12).
- **Nothing is committed,** in either repository. The `br_powersync` file also carries the
  uncommitted lines of the bleacher models work.
- **No browser check:** there is no screen, and the pane cannot run PowerSync.
