-- ============================================================================
-- Backlog ticket notices become system lines, and are marked read.
-- Spec: docs/specs/conversations-01-internal-chat.md §10.
-- Tests: supabase/tests/conversations.test.sql (Part 6)
--
-- The web app posted "X created a ticket." and "X made changes to the ticket." as ordinary
-- messages (is_system = false), so they filled ticket chats as bubbles and counted as unread. From
-- now on it posts them as system lines (the small grey text of "X added Y to the chat"). This turns
-- the ones already posted into system lines too, and gives everyone in the ticket's chat a read
-- receipt for every system line of it, so none of them shows as unread.
--
-- Only the Conversation* copies change. RoadmapTaskMessages is left as it is: the driver app reads
-- its own notices there, and nothing writes the old rows again.
--
-- A function, so that supabase/seed.sql runs it too (CLAUDE.md, "Migration backfills").
-- Idempotent.
-- ============================================================================

create or replace function public.conversations_backlog_notices_to_system()
returns void
language plpgsql
set search_path = public
as $$
begin
  update public."ConversationMessages" m
  set is_system = true
  from public."Conversations" c
  where c.id = m.conversation_uuid
    and c.kind = 'backlog'
    and m.is_system = false
    and (m.body like '% created a ticket.' or m.body like '% made changes to the ticket.');

  -- Read by everyone in the chat, the author included (harmless: nobody's own line is unread).
  insert into public."ConversationMessageReadReceipts" (id, message_id, user_uuid, read_at)
  select gen_random_uuid(), m.id, s.user_uuid, now()
  from public."ConversationMessages" m
  join public."Conversations" c on c.id = m.conversation_uuid and c.kind = 'backlog'
  join public."ConversationSubscriptions" s on s.conversation_uuid = m.conversation_uuid
  where m.is_system
    and s.user_uuid is not null
  on conflict (message_id, user_uuid) do nothing;
end;
$$;

revoke all on function public.conversations_backlog_notices_to_system() from public, anon, authenticated;

select public.conversations_backlog_notices_to_system();
