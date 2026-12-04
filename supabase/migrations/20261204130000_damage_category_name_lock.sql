-- The name of a damage category is locked once something refers to it.
--
-- A DamageCategories row is switched off with is_active, never deleted, so the damage reports
-- (DamageReportCategories) and repair lines (MaintenanceLineItems) that were sorted into it keep
-- pointing at it. Renaming it would change what every one of those records says after the fact.
-- The Damage Categories tab of Maintenance Settings already disables Edit for such a category;
-- this trigger is the same rule in the database, so a stale tab, another client or a direct call
-- cannot get around it.
--
-- A category is "used" when at least one row of DamageReportCategories or of MaintenanceLineItems
-- has damage_category_uuid = its id. A soft-deleted repair line (deleted = true) still counts: the
-- row still refers to the category. Nothing is filtered, so the rule is the same as the tab's.
--
-- Only the name is guarded. is_active changes freely (a used category can be switched off and on),
-- an UPDATE that leaves the name as it is passes, and so does the first rename of a category that
-- nothing refers to. INSERT is not affected, and there is still no DELETE policy.
--
-- The error is SQLSTATE 23001 (restrict_violation). The PowerSync connector treats every class 23
-- error as one it cannot recover from by retrying: it discards that upload and shows the user a
-- "could not be saved" notice, so a stale client never blocks its own upload queue.
--
-- The function is SECURITY DEFINER so the check reads both tables whatever the caller's row level
-- security lets that role see. It applies to every role, the service role included: fixing a
-- misspelt name of a used category takes `alter table ... disable trigger` for that one statement.
--
-- No row is changed. Safe to run twice (create or replace, drop trigger if exists). To undo it, drop
-- the trigger and the function.

create or replace function public.damage_category_name_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
       select 1
       from public."DamageReportCategories" r
       where r.damage_category_uuid = old.id
     )
     or exists (
       select 1
       from public."MaintenanceLineItems" l
       where l.damage_category_uuid = old.id
     )
  then
    raise exception
      'The name of the damage category "%" cannot be changed: a damage report or a repair line refers to it.',
      old.name
      using errcode = 'restrict_violation',
            hint = 'Switch the category off with is_active and add a new one instead.';
  end if;

  return new;
end;
$$;

drop trigger if exists damage_category_name_lock on public."DamageCategories";

create trigger damage_category_name_lock
  before update of name on public."DamageCategories"
  for each row
  when (old.name is distinct from new.name)
  execute function public.damage_category_name_lock();
