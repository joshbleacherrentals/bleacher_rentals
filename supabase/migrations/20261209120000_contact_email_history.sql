-- =============================================================
-- Contacts.emails_pulled_address: which address's Gmail history has been saved for a contact.
--
-- New emails reach a contact on their own (Gmail push and the daily sync save every email that
-- names a contact's address). What they cannot bring is the history from before: everything
-- exchanged with that address before the contact existed or before their email was changed. The
-- server pulls that history from every company mailbox once per address and records the address
-- here, lowercased. A contact needs a pull when it has an email and this is not that email, which
-- covers a new contact, a changed email and every contact from before this column at once. Set only
-- by the server (see the trigger below); the app never writes it.
-- =============================================================

alter table public."Contacts"
  add column emails_pulled_address text null,
  add column emails_pulled_at timestamptz null;

-- The app's writes (PowerSync uploads, as `authenticated`) cannot set either column: whatever they
-- send, the old values stay. Only the server (service_role) and migrations change them.
create or replace function public.keep_contact_emails_pulled()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.emails_pulled_address := null;
      new.emails_pulled_at := null;
    else
      new.emails_pulled_address := old.emails_pulled_address;
      new.emails_pulled_at := old.emails_pulled_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger keep_contact_emails_pulled
  before insert or update on public."Contacts"
  for each row execute function public.keep_contact_emails_pulled();

-- The contacts whose history has not been pulled for their current address, newest first. `skip`
-- leaves out contacts that already failed in this run. The server's only; nobody else may call it.
create or replace function public.contacts_needing_email_pull(p_limit integer, p_skip uuid[] default '{}')
returns table (id uuid, email text)
language sql
stable
set search_path = public
as $$
  select c.id, lower(trim(c.email))
  from public."Contacts" c
  where c.deleted = false
    and nullif(trim(c.email), '') is not null
    and c.emails_pulled_address is distinct from lower(trim(c.email))
    and not (c.id = any (coalesce(p_skip, '{}')))
  order by c.created_at desc
  limit p_limit;
$$;

create or replace function public.count_contacts_needing_email_pull()
returns bigint
language sql
stable
set search_path = public
as $$
  select count(*)
  from public."Contacts" c
  where c.deleted = false
    and nullif(trim(c.email), '') is not null
    and c.emails_pulled_address is distinct from lower(trim(c.email));
$$;

revoke all on function public.contacts_needing_email_pull(integer, uuid[]) from public, anon, authenticated;
revoke all on function public.count_contacts_needing_email_pull() from public, anon, authenticated;
grant execute on function public.contacts_needing_email_pull(integer, uuid[]) to service_role;
grant execute on function public.count_contacts_needing_email_pull() to service_role;

-- Records that `p_address`'s history was saved for the contact, but only while that is still the
-- contact's email: one changed during the pull is left needing a pull for the new address.
create or replace function public.mark_contact_emails_pulled(p_contact uuid, p_address text)
returns boolean
language sql
volatile
set search_path = public
as $$
  with marked as (
    update public."Contacts"
    set emails_pulled_address = p_address, emails_pulled_at = now()
    where id = p_contact and lower(trim(email)) = p_address
    returning 1
  )
  select exists (select 1 from marked);
$$;

revoke all on function public.mark_contact_emails_pulled(uuid, text) from public, anon, authenticated;
grant execute on function public.mark_contact_emails_pulled(uuid, text) to service_role;
