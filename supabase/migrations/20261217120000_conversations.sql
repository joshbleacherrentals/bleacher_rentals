-- ============================================================================
-- Conversations 01: the internal (event) chat moves onto generic Conversation* tables.
-- Spec: docs/specs/conversations-01-internal-chat.md (APPROVED 2026-12-16)
-- Tests: supabase/tests/conversations.test.sql
--
-- What this does, in order:
--   1. Creates Conversations and its five child tables, and Events.conversation_uuid (D4).
--   2. RLS: a 1:1 copy of the Event* chat policies as they stand after
--      20261004180000_accountant_internal_chat.sql, except that Conversations and
--      ConversationMessages have NO delete policy. A conversation cannot be deleted at all (D5);
--      a message is soft-deleted.
--   3. Triggers on Events: every new event gets its conversation (id = Events.id, O2), and
--      conversation_uuid can never be changed once set. A hard-deleted event's conversation is
--      kept as it is.
--   4. Old → new forwarding triggers on the Event* chat tables (O3), for writes from browser tabs
--      still running the old bundle. Nothing is written back to the old tables (D2).
--   5. The backfill, in conversations_backfill_from_event_chat().
--
-- QUOTE HASHES AND SIGNATURES — the one thing this migration must not break.
--
-- Any UPDATE of an Events row runs recompute_quote_hashes_events. If an event's stored
-- contract_hash is stale (its formula or its inputs changed since it was last written), the
-- recompute writes a new hash, invalidate_signature_on_contract_change marks the signature
-- invalidated and a booked event becomes unsigned_changes. Setting conversation_uuid on every
-- event would do that to every stale event at once. So the backfill:
--   * disables every user trigger on Events for its one UPDATE (and only the ones that were
--     enabled), then re-enables exactly those;
--   * snapshots every event's content_hash, contract_hash and event_status, and every
--     ContractSignatures row's status, before it starts, and RAISES if any of them differs
--     afterwards. A raise rolls the whole migration back: nothing is half-migrated.
-- After this migration, conversation_uuid is never written by a client update (it is set on
-- insert by a trigger and frozen), so it cannot cause a recompute later either.
-- ============================================================================

-- ── 1. Tables ───────────────────────────────────────────────────────────────

create table public."Conversations" (
  id          uuid        primary key,                 -- = Events.id for kind 'event' (O2)
  kind        text        not null check (kind in ('event')),  -- spec 02 adds 'backlog'
  created_at  timestamptz not null default now()      -- D5: never deleted, no deleted_at
);

-- D4: the parent points at its conversation. RESTRICT: a conversation in use is never removed.
alter table public."Events"
  add column conversation_uuid uuid unique
  references public."Conversations"(id) on delete restrict;

create table public."ConversationMessages" (
  id                   uuid        primary key default gen_random_uuid(),
  conversation_uuid    uuid        not null references public."Conversations"(id) on delete restrict,
  user_uuid            uuid        not null references public."Users"(id),
  body                 text        not null,
  is_system            boolean     not null default false,
  reply_to_message_id  uuid        references public."ConversationMessages"(id) on delete restrict,
  edited_at            timestamptz,
  deleted_at           timestamptz,                    -- D5: soft delete only
  created_at           timestamptz not null default now()
);
create index conversation_messages_conversation_created_idx
  on public."ConversationMessages" (conversation_uuid, created_at);
create index conversation_messages_reply_to_idx
  on public."ConversationMessages" (reply_to_message_id)
  where reply_to_message_id is not null;

create table public."ConversationMessageMentions" (
  id                   uuid        primary key default gen_random_uuid(),
  message_id           uuid        not null references public."ConversationMessages"(id) on delete cascade,
  mentioned_user_uuid  uuid        not null references public."Users"(id),
  created_at           timestamptz not null default now(),
  unique (message_id, mentioned_user_uuid)
);
create index conversation_message_mentions_user_idx
  on public."ConversationMessageMentions" (mentioned_user_uuid);

create table public."ConversationMessageReadReceipts" (
  id          uuid        primary key default gen_random_uuid(),
  message_id  uuid        not null references public."ConversationMessages"(id) on delete cascade,
  user_uuid   uuid        not null references public."Users"(id),
  read_at     timestamptz not null default now(),
  unique (message_id, user_uuid)
);
create index conversation_message_read_receipts_user_idx
  on public."ConversationMessageReadReceipts" (user_uuid);

create table public."ConversationSubscriptions" (
  id                 uuid        primary key default gen_random_uuid(),
  conversation_uuid  uuid        not null references public."Conversations"(id) on delete cascade,
  user_uuid          uuid        not null references public."Users"(id),
  unread             boolean     not null default false,
  created_at         timestamptz not null default now(),
  unique (conversation_uuid, user_uuid)
);
create index conversation_subscriptions_user_idx
  on public."ConversationSubscriptions" (user_uuid);

create table public."ConversationTypingIndicators" (
  id                 uuid        primary key default gen_random_uuid(),
  conversation_uuid  uuid        not null references public."Conversations"(id) on delete cascade,
  user_uuid          uuid        not null references public."Users"(id),
  is_typing          boolean     not null default false,
  updated_at         timestamptz not null default now(),
  unique (conversation_uuid, user_uuid)
);

-- ── 2. RLS (a copy of today's Event* chat policies) ─────────────────────────

alter table public."Conversations"                   enable row level security;
alter table public."ConversationMessages"            enable row level security;
alter table public."ConversationMessageMentions"     enable row level security;
alter table public."ConversationMessageReadReceipts" enable row level security;
alter table public."ConversationSubscriptions"       enable row level security;
alter table public."ConversationTypingIndicators"    enable row level security;

-- Conversations. A client only ever upserts the row of an event's conversation
-- (ensureEventConversation, offline-created events); a PowerSync PUT is an upsert, which needs
-- both the insert and the update policy.
create policy "conversations_select" on public."Conversations"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]);

create policy "conversations_insert" on public."Conversations"
  as permissive for insert to authenticated
  with check (public.get_user_roles() && '{admin,account_manager,accountant}'::text[]);

create policy "conversations_update" on public."Conversations"
  as permissive for update to authenticated
  using (public.get_user_roles() && '{admin,account_manager,accountant}'::text[])
  with check (public.get_user_roles() && '{admin,account_manager,accountant}'::text[]);
-- No delete policy (D5).

-- Messages. Soft delete (deleted_at) goes through the update policy: the people who may edit a
-- message may delete it.
create policy "conversation_messages_select" on public."ConversationMessages"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]);

create policy "conversation_messages_insert" on public."ConversationMessages"
  as permissive for insert to authenticated
  with check (public.get_user_roles() && '{admin,account_manager,accountant}'::text[]);

create policy "conversation_messages_update" on public."ConversationMessages"
  as permissive for update to authenticated
  using (
    'admin' = any(public.get_user_roles())
    or (
      public.get_user_roles() && '{account_manager,accountant}'::text[]
      and user_uuid = public.get_current_user_uuid()
    )
  )
  with check (
    'admin' = any(public.get_user_roles())
    or (
      public.get_user_roles() && '{account_manager,accountant}'::text[]
      and user_uuid = public.get_current_user_uuid()
    )
  );
-- No delete policy (D5).

create policy "conversation_message_mentions_select" on public."ConversationMessageMentions"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]);

create policy "conversation_message_mentions_insert" on public."ConversationMessageMentions"
  as permissive for insert to authenticated
  with check (public.get_user_roles() && '{admin,account_manager,accountant}'::text[]);

create policy "conversation_message_mentions_delete" on public."ConversationMessageMentions"
  as permissive for delete to authenticated
  using ('admin' = any(public.get_user_roles()));

create policy "conversation_message_read_receipts_select" on public."ConversationMessageReadReceipts"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]);

create policy "conversation_message_read_receipts_insert" on public."ConversationMessageReadReceipts"
  as permissive for insert to authenticated
  with check (public.get_user_roles() && '{admin,account_manager,accountant}'::text[]);

create policy "conversation_message_read_receipts_delete" on public."ConversationMessageReadReceipts"
  as permissive for delete to authenticated
  using (
    'admin' = any(public.get_user_roles())
    or (
      public.get_user_roles() && '{account_manager}'::text[]
      and user_uuid = public.get_current_user_uuid()
    )
  );

create policy "conversation_typing_indicators_select" on public."ConversationTypingIndicators"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]);

create policy "conversation_typing_indicators_insert" on public."ConversationTypingIndicators"
  as permissive for insert to authenticated
  with check (public.get_user_roles() && '{admin,account_manager,accountant}'::text[]);

create policy "conversation_typing_indicators_update" on public."ConversationTypingIndicators"
  as permissive for update to authenticated
  using (
    public.get_user_roles() && '{admin,account_manager,accountant}'::text[]
    and user_uuid = public.get_current_user_uuid()
  )
  with check (
    public.get_user_roles() && '{admin,account_manager,accountant}'::text[]
    and user_uuid = public.get_current_user_uuid()
  );

create policy "conversation_typing_indicators_delete" on public."ConversationTypingIndicators"
  as permissive for delete to authenticated
  using (
    'admin' = any(public.get_user_roles())
    or (
      public.get_user_roles() && '{account_manager}'::text[]
      and user_uuid = public.get_current_user_uuid()
    )
  );

create or replace function public.is_subscribed_to_conversation(p_conversation_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public."ConversationSubscriptions"
    where conversation_uuid = p_conversation_uuid
      and user_uuid = public.get_current_user_uuid()
  );
$$;

create policy "conversation_subscriptions_select" on public."ConversationSubscriptions"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]);

create policy "conversation_subscriptions_insert" on public."ConversationSubscriptions"
  as permissive for insert to authenticated
  with check (
    public.get_user_roles() && '{admin,account_manager}'::text[]
    or (
      public.get_user_roles() && '{accountant}'::text[]
      and user_uuid = public.get_current_user_uuid()
    )
  );

create policy "conversation_subscriptions_update" on public."ConversationSubscriptions"
  as permissive for update to authenticated
  using (
    'admin' = any(public.get_user_roles())
    or user_uuid = public.get_current_user_uuid()
  )
  with check (
    'admin' = any(public.get_user_roles())
    or user_uuid = public.get_current_user_uuid()
  );

create policy "conversation_subscriptions_delete" on public."ConversationSubscriptions"
  as permissive for delete to authenticated
  using (
    'admin' = any(public.get_user_roles())
    or user_uuid = public.get_current_user_uuid()
    or (
      public.get_user_roles() && '{account_manager}'::text[]
      and public.is_subscribed_to_conversation(conversation_uuid)
    )
  );

-- ── 3. Triggers on Events ───────────────────────────────────────────────────

-- Every new event gets its conversation, with the event's own id (O2). BEFORE INSERT, so the row
-- is written with conversation_uuid already set: no second UPDATE, so no hash recompute.
create or replace function public.events_create_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.conversation_uuid := coalesce(new.conversation_uuid, new.id);
  insert into public."Conversations" (id, kind)
  values (new.conversation_uuid, 'event')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger events_create_conversation
  before insert on public."Events"
  for each row execute function public.events_create_conversation();

-- conversation_uuid is set once and never changes. Restoring the old value (rather than raising)
-- keeps a PowerSync upsert that happens to carry null from being refused and dropped. It sorts
-- before guard_events_accountant_columns, which therefore sees no change to this column.
create or replace function public.events_keep_conversation_uuid()
returns trigger
language plpgsql
as $$
begin
  if old.conversation_uuid is not null then
    new.conversation_uuid := old.conversation_uuid;
  end if;
  return new;
end;
$$;

create trigger events_keep_conversation_uuid
  before update of conversation_uuid on public."Events"
  for each row execute function public.events_keep_conversation_uuid();

-- A hard-deleted event's conversation is kept as it is (D5): nothing deletes a conversation.

-- The owner's auto-subscription now goes to ConversationSubscriptions. Same rules as
-- 20260709120000_event_owner_auto_subscribe_chat.sql.
create or replace function public.auto_subscribe_event_owner_to_chat()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.created_by_user_uuid is not distinct from old.created_by_user_uuid then
    return new;
  end if;

  if new.created_by_user_uuid is not null and new.deleted = false
     and new.conversation_uuid is not null then
    insert into public."ConversationSubscriptions" (id, conversation_uuid, user_uuid, created_at)
    values (gen_random_uuid(), new.conversation_uuid, new.created_by_user_uuid, now())
    on conflict (conversation_uuid, user_uuid) do nothing;
  end if;

  return new;
end;
$$;

-- ── 4. Old → new forwarding (O3) ────────────────────────────────────────────
-- An event's conversation always has the event's id, so event_uuid is the conversation_uuid.

create or replace function public.forward_event_messages_to_conversations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public."ConversationMessages"
    set deleted_at = coalesce(deleted_at, now())
    where id = old.id;
    return old;
  end if;

  insert into public."Conversations" (id, kind)
  values (new.event_uuid, 'event')
  on conflict (id) do nothing;

  insert into public."ConversationMessages"
    (id, conversation_uuid, user_uuid, body, is_system, reply_to_message_id, edited_at, created_at)
  values
    (new.id, new.event_uuid, new.user_uuid, new.body, new.is_system, new.reply_to_message_id,
     new.edited_at, new.created_at)
  on conflict (id) do update
    set body = excluded.body,
        is_system = excluded.is_system,
        reply_to_message_id = excluded.reply_to_message_id,
        edited_at = excluded.edited_at;
  return new;
end;
$$;

create trigger forward_event_messages_to_conversations
  after insert or update or delete on public."EventMessages"
  for each row execute function public.forward_event_messages_to_conversations();

create or replace function public.forward_event_message_mentions_to_conversations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    delete from public."ConversationMessageMentions"
    where message_id = old.message_id and mentioned_user_uuid = old.mentioned_user_uuid;
    return old;
  end if;

  insert into public."ConversationMessageMentions" (id, message_id, mentioned_user_uuid, created_at)
  values (new.id, new.message_id, new.mentioned_user_uuid, new.created_at)
  on conflict do nothing;
  return new;
end;
$$;

create trigger forward_event_message_mentions_to_conversations
  after insert or delete on public."EventMessageMentions"
  for each row execute function public.forward_event_message_mentions_to_conversations();

create or replace function public.forward_event_message_read_receipts_to_conversations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    delete from public."ConversationMessageReadReceipts"
    where message_id = old.message_id and user_uuid = old.user_uuid;
    return old;
  end if;

  insert into public."ConversationMessageReadReceipts" (id, message_id, user_uuid, read_at)
  values (new.id, new.message_id, new.user_uuid, new.read_at)
  on conflict do nothing;
  return new;
end;
$$;

create trigger forward_event_message_read_receipts_to_conversations
  after insert or delete on public."EventMessageReadReceipts"
  for each row execute function public.forward_event_message_read_receipts_to_conversations();

create or replace function public.forward_event_subscriptions_to_conversations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    delete from public."ConversationSubscriptions"
    where conversation_uuid = old.event_uuid and user_uuid = old.user_uuid;
    return old;
  end if;

  insert into public."Conversations" (id, kind)
  values (new.event_uuid, 'event')
  on conflict (id) do nothing;

  insert into public."ConversationSubscriptions" (id, conversation_uuid, user_uuid, unread, created_at)
  values (new.id, new.event_uuid, new.user_uuid, new.unread, new.created_at)
  on conflict (conversation_uuid, user_uuid) do update set unread = excluded.unread;
  return new;
end;
$$;

create trigger forward_event_subscriptions_to_conversations
  after insert or update or delete on public."EventSubscriptions"
  for each row execute function public.forward_event_subscriptions_to_conversations();

-- EventTypingIndicators is not forwarded: a typing flag lives for seconds.

-- ── 5. Backfill ─────────────────────────────────────────────────────────────
-- A function so that supabase/tests/conversations.test.sql can run it against fixtures (stale
-- hashes, active signatures) and prove it changes none of them. Idempotent. Dropped in spec 02
-- together with the old tables.

create or replace function public.conversations_backfill_from_event_chat()
returns void
language plpgsql
set search_path = public
as $$
declare
  v_trigger text;
  v_disabled text[] := '{}';
  v_changed int;
  v_old int;
  v_new int;
begin
  -- Snapshot what must not change.
  create temp table _conv_events_before on commit drop as
    select id, content_hash, contract_hash, event_status from public."Events";
  create temp table _conv_signatures_before on commit drop as
    select id, status, invalidated_at from public."ContractSignatures";

  -- One conversation per event, deleted events included (old chats stay readable).
  insert into public."Conversations" (id, kind, created_at)
  select e.id, 'event', e.created_at from public."Events" e
  on conflict (id) do nothing;

  -- Disable exactly the user triggers on Events that are enabled now, for this one UPDATE.
  -- ALTER TABLE is refused while a deferred trigger (ar_sync_tasks_on_events) has pending events
  -- in this transaction, so run those first.
  set constraints all immediate;
  for v_trigger in
    select tgname from pg_trigger
    where tgrelid = 'public."Events"'::regclass and not tgisinternal and tgenabled <> 'D'
  loop
    execute format('alter table public."Events" disable trigger %I', v_trigger);
    v_disabled := v_disabled || v_trigger;
  end loop;

  update public."Events" set conversation_uuid = id where conversation_uuid is null;

  foreach v_trigger in array v_disabled loop
    execute format('alter table public."Events" enable trigger %I', v_trigger);
  end loop;

  -- Copy the chat with the same ids (replies, unread state, read receipts and links survive).
  insert into public."ConversationMessages"
    (id, conversation_uuid, user_uuid, body, is_system, reply_to_message_id, edited_at, created_at)
  select m.id, m.event_uuid, m.user_uuid, m.body, m.is_system, m.reply_to_message_id,
         m.edited_at, m.created_at
  from public."EventMessages" m
  on conflict (id) do nothing;

  insert into public."ConversationMessageMentions" (id, message_id, mentioned_user_uuid, created_at)
  select id, message_id, mentioned_user_uuid, created_at from public."EventMessageMentions"
  on conflict do nothing;

  insert into public."ConversationMessageReadReceipts" (id, message_id, user_uuid, read_at)
  select id, message_id, user_uuid, read_at from public."EventMessageReadReceipts"
  on conflict do nothing;

  insert into public."ConversationSubscriptions" (id, conversation_uuid, user_uuid, unread, created_at)
  select id, event_uuid, user_uuid, unread, created_at from public."EventSubscriptions"
  on conflict do nothing;

  -- ── Checks. Any failure raises, and the migration rolls back. ──

  select count(*) into v_changed
  from _conv_events_before b
  join public."Events" e on e.id = b.id
  where e.content_hash is distinct from b.content_hash
     or e.contract_hash is distinct from b.contract_hash
     or e.event_status is distinct from b.event_status;
  if v_changed > 0 then
    raise exception 'conversations backfill: % event(s) changed hash or status', v_changed;
  end if;

  select count(*) into v_changed
  from _conv_signatures_before b
  join public."ContractSignatures" s on s.id = b.id
  where s.status is distinct from b.status
     or s.invalidated_at is distinct from b.invalidated_at;
  if v_changed > 0 then
    raise exception 'conversations backfill: % contract signature(s) changed', v_changed;
  end if;

  select count(*) into v_changed from public."Events" where conversation_uuid is distinct from id;
  if v_changed > 0 then
    raise exception 'conversations backfill: % event(s) without their own conversation', v_changed;
  end if;

  select count(*) into v_old from public."EventMessages";
  select count(*) into v_new from public."ConversationMessages" cm
    where exists (select 1 from public."EventMessages" m where m.id = cm.id);
  if v_old <> v_new then
    raise exception 'conversations backfill: messages % old vs % copied', v_old, v_new;
  end if;

  select count(*) into v_old from public."EventMessageMentions";
  select count(*) into v_new from public."ConversationMessageMentions" c
    where exists (select 1 from public."EventMessageMentions" o
                  where o.message_id = c.message_id
                    and o.mentioned_user_uuid = c.mentioned_user_uuid);
  if v_old <> v_new then
    raise exception 'conversations backfill: mentions % old vs % copied', v_old, v_new;
  end if;

  select count(*) into v_old from public."EventMessageReadReceipts";
  select count(*) into v_new from public."ConversationMessageReadReceipts" c
    where exists (select 1 from public."EventMessageReadReceipts" o
                  where o.message_id = c.message_id and o.user_uuid = c.user_uuid);
  if v_old <> v_new then
    raise exception 'conversations backfill: read receipts % old vs % copied', v_old, v_new;
  end if;

  select count(*) into v_old from public."EventSubscriptions";
  select count(*) into v_new from public."ConversationSubscriptions" c
    where exists (select 1 from public."EventSubscriptions" o
                  where o.event_uuid = c.conversation_uuid and o.user_uuid = c.user_uuid
                    and o.unread = c.unread);
  if v_old <> v_new then
    raise exception 'conversations backfill: subscriptions % old vs % copied', v_old, v_new;
  end if;

  drop table _conv_events_before;
  drop table _conv_signatures_before;
end;
$$;

revoke all on function public.conversations_backfill_from_event_chat() from public, anon, authenticated;

select public.conversations_backfill_from_event_chat();
