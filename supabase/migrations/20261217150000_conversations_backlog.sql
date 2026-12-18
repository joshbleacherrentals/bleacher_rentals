-- ============================================================================
-- Conversations, phase 2: the backlog (RoadmapTasks) chat moves onto the Conversation* tables.
-- Spec: docs/specs/conversations-01-internal-chat.md §10.
-- Tests: supabase/tests/conversations.test.sql (Part 5)
--
--   1. Conversations.kind allows 'backlog'; RoadmapTasks.conversation_uuid (= RoadmapTasks.id, O2),
--      set on insert with its conversation, frozen once set.
--   2. Old → new forwarding triggers on RoadmapTaskMessages, RoadmapTaskMessageReadReceipts and
--      RoadmapTaskSubscriptions. The driver app keeps writing its is_system notices to
--      RoadmapTaskMessages (and reading its own back); they reach the new chat through here.
--      Nothing is written back to the old tables.
--   3. The backfill, conversations_backfill_from_backlog_chat(): same ids, raises (rolling the
--      migration back) if any count differs.
--
-- Access needs nothing new: every account already reads and posts in every conversation
-- (20261217140000_conversations_open_to_everyone.sql).
-- ============================================================================

-- ── 1. Link ─────────────────────────────────────────────────────────────────

alter table public."Conversations" drop constraint "Conversations_kind_check";
alter table public."Conversations"
  add constraint "Conversations_kind_check" check (kind in ('event', 'backlog'));

-- RESTRICT: a conversation in use is never removed (and nothing removes one, D5).
alter table public."RoadmapTasks"
  add column conversation_uuid uuid unique
  references public."Conversations"(id) on delete restrict;

-- Every new task gets its conversation, id = task id (O2). SECURITY DEFINER: the driver app
-- inserts tickets too, and drivers write no Conversations row themselves.
create or replace function public.roadmap_tasks_create_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.conversation_uuid := coalesce(new.conversation_uuid, new.id);
  insert into public."Conversations" (id, kind)
  values (new.conversation_uuid, 'backlog')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger roadmap_tasks_create_conversation
  before insert on public."RoadmapTasks"
  for each row execute function public.roadmap_tasks_create_conversation();

-- Set once, never changed: restoring rather than raising keeps an upsert that carries null from
-- being refused and silently dropped by PowerSync.
create or replace function public.roadmap_tasks_keep_conversation_uuid()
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

create trigger roadmap_tasks_keep_conversation_uuid
  before update of conversation_uuid on public."RoadmapTasks"
  for each row execute function public.roadmap_tasks_keep_conversation_uuid();

-- ── 2. Old → new forwarding ─────────────────────────────────────────────────

create or replace function public.forward_roadmap_task_messages_to_conversations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    -- Includes the cascade from a hard-deleted task: the copy is soft-deleted, never removed.
    update public."ConversationMessages"
    set deleted_at = coalesce(deleted_at, now())
    where id = old.id;
    return old;
  end if;

  insert into public."Conversations" (id, kind)
  values (new.task_id, 'backlog')
  on conflict (id) do nothing;

  insert into public."ConversationMessages"
    (id, conversation_uuid, user_uuid, body, is_system, created_at)
  values
    (new.id, new.task_id, new.user_uuid, new.body, new.is_system, new.created_at)
  on conflict (id) do update
    set body = excluded.body,
        is_system = excluded.is_system;
  return new;
end;
$$;

create trigger forward_roadmap_task_messages_to_conversations
  after insert or update or delete on public."RoadmapTaskMessages"
  for each row execute function public.forward_roadmap_task_messages_to_conversations();

create or replace function public.forward_roadmap_task_read_receipts_to_conversations()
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

create trigger forward_roadmap_task_read_receipts_to_conversations
  after insert or delete on public."RoadmapTaskMessageReadReceipts"
  for each row execute function public.forward_roadmap_task_read_receipts_to_conversations();

create or replace function public.forward_roadmap_task_subscriptions_to_conversations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    delete from public."ConversationSubscriptions"
    where conversation_uuid = old.task_id and user_uuid = old.user_uuid;
    return old;
  end if;

  insert into public."Conversations" (id, kind)
  values (new.task_id, 'backlog')
  on conflict (id) do nothing;

  insert into public."ConversationSubscriptions" (id, conversation_uuid, user_uuid, unread, created_at)
  values (new.id, new.task_id, new.user_uuid, false, new.created_at)
  on conflict (conversation_uuid, user_uuid) do nothing;
  return new;
end;
$$;

create trigger forward_roadmap_task_subscriptions_to_conversations
  after insert or delete on public."RoadmapTaskSubscriptions"
  for each row execute function public.forward_roadmap_task_subscriptions_to_conversations();

-- RoadmapTaskTypingIndicators is not forwarded: a typing flag lives for seconds.

-- ── 3. Backfill ─────────────────────────────────────────────────────────────
-- A function so that the pgTAP test can run it against fixtures. Idempotent. Dropped with the old
-- tables, once the driver app has moved too.

create or replace function public.conversations_backfill_from_backlog_chat()
returns void
language plpgsql
set search_path = public
as $$
declare
  v_trigger text;
  v_disabled text[] := '{}';
  v_old int;
  v_new int;
begin
  -- One conversation per task, soft-deleted tasks included.
  insert into public."Conversations" (id, kind, created_at)
  select t.id, 'backlog', t.created_at from public."RoadmapTasks" t
  on conflict (id) do nothing;

  -- The link, with the task's own user triggers off for this one UPDATE (completed_at, the backlog
  -- and driver guards), re-enabling exactly the ones that were on.
  set constraints all immediate;
  for v_trigger in
    select tgname from pg_trigger
    where tgrelid = 'public."RoadmapTasks"'::regclass and not tgisinternal and tgenabled <> 'D'
  loop
    execute format('alter table public."RoadmapTasks" disable trigger %I', v_trigger);
    v_disabled := v_disabled || v_trigger;
  end loop;

  update public."RoadmapTasks" set conversation_uuid = id where conversation_uuid is null;

  foreach v_trigger in array v_disabled loop
    execute format('alter table public."RoadmapTasks" enable trigger %I', v_trigger);
  end loop;

  -- The chat, same ids.
  insert into public."ConversationMessages"
    (id, conversation_uuid, user_uuid, body, is_system, created_at)
  select m.id, m.task_id, m.user_uuid, m.body, m.is_system, m.created_at
  from public."RoadmapTaskMessages" m
  on conflict (id) do nothing;

  insert into public."ConversationMessageReadReceipts" (id, message_id, user_uuid, read_at)
  select id, message_id, user_uuid, read_at from public."RoadmapTaskMessageReadReceipts"
  on conflict do nothing;

  insert into public."ConversationSubscriptions" (id, conversation_uuid, user_uuid, unread, created_at)
  select id, task_id, user_uuid, false, created_at from public."RoadmapTaskSubscriptions"
  on conflict do nothing;

  -- Checks. Any difference rolls the whole migration back.
  select count(*) into v_old from public."RoadmapTasks" where conversation_uuid is distinct from id;
  if v_old > 0 then
    raise exception 'conversations backfill: % tasks without their conversation', v_old;
  end if;

  select count(*) into v_old from public."RoadmapTaskMessages";
  select count(*) into v_new from public."ConversationMessages" c
    where exists (select 1 from public."RoadmapTaskMessages" o
                  where o.id = c.id and o.task_id = c.conversation_uuid and o.body = c.body);
  if v_old <> v_new then
    raise exception 'conversations backfill: backlog messages % old, % copied', v_old, v_new;
  end if;

  select count(distinct (message_id, user_uuid)) into v_old
    from public."RoadmapTaskMessageReadReceipts";
  select count(*) into v_new from public."ConversationMessageReadReceipts" c
    where exists (select 1 from public."RoadmapTaskMessageReadReceipts" o
                  where o.message_id = c.message_id and o.user_uuid = c.user_uuid);
  if v_old <> v_new then
    raise exception 'conversations backfill: backlog read receipts % old, % copied', v_old, v_new;
  end if;

  select count(distinct (task_id, user_uuid)) into v_old from public."RoadmapTaskSubscriptions";
  select count(*) into v_new from public."ConversationSubscriptions" c
    where exists (select 1 from public."RoadmapTaskSubscriptions" o
                  where o.task_id = c.conversation_uuid and o.user_uuid = c.user_uuid);
  if v_old <> v_new then
    raise exception 'conversations backfill: backlog subscriptions % old, % copied', v_old, v_new;
  end if;
end;
$$;

revoke all on function public.conversations_backfill_from_backlog_chat() from public, anon, authenticated;

select public.conversations_backfill_from_backlog_chat();
