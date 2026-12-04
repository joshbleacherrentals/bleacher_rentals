-- MaintenanceLineItems.severity becomes optional.
--
-- A repair service (one bleacher and one damage category on a vendor invoice) used to need a
-- severity (minor, major or routine). The people who enter repair invoices often do not know it,
-- and the Add service / Edit service windows no longer ask for it.
--
-- Only the NOT NULL goes. The enum maintenance_severity keeps its three values, no default is
-- added, and existing rows are not touched: every service already stored keeps the severity it
-- has (the 2026-11-24 backfill wrote 'minor' on the lines it created, because the column was
-- required then; those stay as they are). A new service with no severity is stored as NULL.
--
-- Nothing else reads the column in the database: the invoice total trigger adds up the four
-- amounts, and the policies and sync rules do not look at severity.
--
-- Safe to run twice: dropping NOT NULL on a column that is already nullable is a no-op. It is
-- reversible only while no row has a NULL severity (SET NOT NULL fails otherwise).

alter table public."MaintenanceLineItems"
  alter column severity drop not null;
