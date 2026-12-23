-- Nobody gives themselves a role.
--
-- `users_update` (20260513153019_role_accessibility_policy.sql) lets a user update their own row,
-- and RLS restricts rows, not columns: any signed-in user could set `is_admin = true` on themselves
-- with one request. Column privileges cannot fix it, because an admin and everybody else are the
-- same database role, `authenticated`. So a trigger does, as guard_drivers_accountant_columns does.
--
-- Not fenced: an active admin, and anything that is not an app user (service_role: the Clerk
-- webhook; postgres: Supabase Studio, migrations, the seed).
--
-- Everyone else:
--   UPDATE  only the columns listed below. An allow-list, so a column added later is fenced until
--           someone decides otherwise. An active account manager may also change `is_viewer`: the
--           Team page lets them give the Viewer role (manageTeam/logic/teamRoles.ts).
--   INSERT  RLS lets only an account manager this far, and only to invite: not an admin, not tied
--           to a login, status Invited.
--
-- SECURITY INVOKER (the default) on purpose: `current_user` must be the caller's role.
create or replace function public.guard_users_columns()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  allowed text[] := array[
    'first_name',
    'last_name',
    'phone',
    'avatar_image_url',
    'expo_push_token',
    'changelog_last_read_at',
    'changelog_announcement_seen',
    'inspection_queue_last_seen_at'
  ];
begin
  if current_user not in ('authenticated', 'anon') or public.is_current_user_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_admin
      or new.clerk_user_id is not null
      or new.status_uuid is distinct from '75dfeb9e-6c28-4839-a91c-a7333b0921c6' -- Invited
    then
      raise exception 'Only an administrator can create a user with these values'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if public.is_current_user_account_manager() then
    allowed := allowed || 'is_viewer'::text;
  end if;

  if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
    raise exception 'Only an administrator can change this field of a user'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_users_columns on public."Users";

create trigger guard_users_columns
  before insert or update on public."Users"
  for each row
  execute function public.guard_users_columns();
