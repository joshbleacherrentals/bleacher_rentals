-- ============================================================================
-- Emoji reactions on the messages of every conversation (event and ticket chats).
-- Tests: supabase/tests/conversations.test.sql, Part 7.
--
-- One row per message, person and emoji. Taking a reaction back is a soft delete (deleted_at);
-- reacting again with the same emoji clears it, so the row is reused. There is no delete policy.
-- The client derives `id` from (message, user, emoji), so two devices write the same row instead of
-- clashing on the unique constraint (src/features/conversations/ids.ts, messageReactionId).
--
-- Nothing to backfill: no reaction exists yet.
-- ============================================================================

create table public."ConversationMessageReactions" (
  id          uuid        primary key default gen_random_uuid(),
  message_id  uuid        not null references public."ConversationMessages"(id) on delete cascade,
  user_uuid   uuid        not null references public."Users"(id),
  emoji       text        not null check (char_length(emoji) between 1 and 32),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  unique (message_id, user_uuid, emoji)
);
create index conversation_message_reactions_user_idx
  on public."ConversationMessageReactions" (user_uuid);

alter table public."ConversationMessageReactions" enable row level security;

-- Every account reads them, as it reads the messages; you add, change and take back only your own,
-- an admin's included: nobody reacts in someone else's name.
create policy "conversation_message_reactions_select" on public."ConversationMessageReactions"
  as permissive for select to authenticated
  using (public.get_current_user_uuid() is not null);
create policy "conversation_message_reactions_insert" on public."ConversationMessageReactions"
  as permissive for insert to authenticated
  with check (user_uuid = public.get_current_user_uuid());
create policy "conversation_message_reactions_update" on public."ConversationMessageReactions"
  as permissive for update to authenticated
  using (user_uuid = public.get_current_user_uuid())
  with check (user_uuid = public.get_current_user_uuid());

-- A reaction shows the chat as unread to the message's author, as a new message does: it sets the
-- same flag as "Mark as unread", which opening the chat clears. Only when the reaction is added (or
-- added again), never for your own, and only if the author is in the chat. SECURITY DEFINER because
-- a subscription is its owner's to change.
create or replace function public.flag_reacted_conversation_unread()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and old.deleted_at is null then
    return null;
  end if;

  update public."ConversationSubscriptions" s
     set unread = true
    from public."ConversationMessages" m
   where m.id = new.message_id
     and m.deleted_at is null
     and m.user_uuid <> new.user_uuid
     and s.conversation_uuid = m.conversation_uuid
     and s.user_uuid = m.user_uuid
     and not s.unread;
  return null;
end;
$$;

create trigger conversation_message_reactions_flag_unread
  after insert or update of deleted_at on public."ConversationMessageReactions"
  for each row when (new.deleted_at is null)
  execute function public.flag_reacted_conversation_unread();
