-- MaintenanceLineItems.welding: a repair service is marked as welding work or not.
--
-- Set by the "Welding" checkbox of the Add service / Edit service window. Existing rows get false.

alter table public."MaintenanceLineItems"
  add column if not exists welding boolean not null default false;
