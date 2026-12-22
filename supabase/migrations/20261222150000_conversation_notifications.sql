-- ============================================================================
-- Notifications of the internal chat: a setting per chat, and one email for a missed mention.
-- Spec:  docs/specs/conversations-01-internal-chat.md §16
-- Tests: supabase/tests/conversations.test.sql, Part 10.
--
-- The sound and the pop-ups are made by the open tab. Only the email needs the server: every five
-- minutes the database looks for mentions and replies nobody has read for an hour, and calls the app
-- only when there are some. The app's address and secret are in the vault, set once per environment:
--   select vault.create_secret('https://<the app>', 'dash_app_url');
--   select vault.create_secret('<CRON_SECRET>', 'dash_cron_secret');
-- Without them no email goes out, and the job's run says so.
--
-- Nothing to backfill: the default is how every chat behaves today.
-- ============================================================================

-- all: sound for every message, pop-up for a mention or a reply. mentions: those two only. mute: none.
alter table public."ConversationSubscriptions"
  add column notify text not null default 'all' check (notify in ('all', 'mentions', 'mute'));

-- Who was already emailed about which message. Server only: RLS is on and there is no policy.
create table public."ConversationMissedEmails" (
  message_id  uuid        not null references public."ConversationMessages"(id) on delete cascade,
  user_uuid   uuid        not null references public."Users"(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (message_id, user_uuid)
);
alter table public."ConversationMissedEmails" enable row level security;

-- Mentions and replies unread for an hour, not emailed yet. At most four hours old, so that a stopped
-- job does not send old news when it starts again.
create function public.conversation_missed_messages()
returns table (message_id uuid, user_uuid uuid)
language sql stable security definer set search_path = ''
as $$
  with recent as (
    select m.id, m.conversation_uuid, m.user_uuid, m.reply_to_message_id
    from public."ConversationMessages" m
    where m.created_at between now() - interval '4 hours' and now() - interval '1 hour'
      and m.deleted_at is null
      and not m.is_system
  ),
  addressed as (
    select r.id as message_id, r.conversation_uuid, r.user_uuid as sender, men.mentioned_user_uuid as user_uuid
    from recent r
    join public."ConversationMessageMentions" men on men.message_id = r.id
    union
    select r.id, r.conversation_uuid, r.user_uuid, parent.user_uuid
    from recent r
    join public."ConversationMessages" parent on parent.id = r.reply_to_message_id
  )
  select a.message_id, a.user_uuid
  from addressed a
  join public."ConversationSubscriptions" s
    on s.conversation_uuid = a.conversation_uuid and s.user_uuid = a.user_uuid and s.notify <> 'mute'
  join public."Users" u
    on u.id = a.user_uuid and u.status_uuid is distinct from '7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5'
  where a.user_uuid is distinct from a.sender
    and not exists (
      select 1 from public."ConversationMessageReadReceipts" rr
      where rr.message_id = a.message_id and rr.user_uuid = a.user_uuid
    )
    and not exists (
      select 1 from public."ConversationMissedEmails" e
      where e.message_id = a.message_id and e.user_uuid = a.user_uuid
    )
    and not exists (
      select 1 from public."Events" ev where ev.conversation_uuid = a.conversation_uuid and ev.deleted
    )
    and not exists (
      select 1 from public."RoadmapTasks" t
      where t.conversation_uuid = a.conversation_uuid and t.deleted_at is not null
    );
$$;

-- Takes them for one run of the job: two runs at once never get the same message.
create function public.claim_conversation_missed_messages()
returns table (message_id uuid, user_uuid uuid)
language sql security definer set search_path = ''
as $$
  insert into public."ConversationMissedEmails" as e (message_id, user_uuid)
  select m.message_id, m.user_uuid from public.conversation_missed_messages() m
  on conflict do nothing
  returning e.message_id, e.user_uuid;
$$;

create function public.request_conversation_missed_emails()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  app_url text;
  secret  text;
begin
  if not exists (select 1 from public.conversation_missed_messages()) then return; end if;

  select decrypted_secret into app_url from vault.decrypted_secrets where name = 'dash_app_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'dash_cron_secret';
  if app_url is null or secret is null then
    raise warning 'Missed-mention emails are not sent: dash_app_url or dash_cron_secret is not in the vault.';
    return;
  end if;

  perform net.http_get(
    url := rtrim(app_url, '/') || '/api/cron/missed-mentions',
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret),
    timeout_milliseconds := 10000
  );
end;
$$;

revoke all on function public.conversation_missed_messages() from public, anon, authenticated;
revoke all on function public.claim_conversation_missed_messages() from public, anon, authenticated;
revoke all on function public.request_conversation_missed_emails() from public, anon, authenticated;
grant execute on function public.claim_conversation_missed_messages() to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule(
  'conversation-missed-emails',
  '*/5 * * * *',
  $$select public.request_conversation_missed_emails();$$
);
