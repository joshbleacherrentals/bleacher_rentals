-- ============================================================================
-- Conversations: every account can read and post in every conversation.
-- Spec: docs/specs/conversations-01-internal-chat.md D1 (supersedes D1 of conversations-01).
-- Tests: supabase/tests/conversations.test.sql
--
-- "An account" = public.get_current_user_uuid() is not null: a Users row for the caller's Clerk id
-- that is not deactivated, whatever the roles, drivers included (get_user_roles() leaves drivers
-- out, so it is not used here). Everyone gets what the account manager had; ownership rules stay:
-- your own message, receipt, typing row or subscription, and an admin anyone's. Still no hard delete
-- of a conversation or a message, and no delete policy for them (D5).
-- ============================================================================

-- Conversations
drop policy "conversations_select" on public."Conversations";
drop policy "conversations_insert" on public."Conversations";
drop policy "conversations_update" on public."Conversations";

create policy "conversations_select" on public."Conversations"
  as permissive for select to authenticated
  using (public.get_current_user_uuid() is not null);
create policy "conversations_insert" on public."Conversations"
  as permissive for insert to authenticated
  with check (public.get_current_user_uuid() is not null);
create policy "conversations_update" on public."Conversations"
  as permissive for update to authenticated
  using (public.get_current_user_uuid() is not null)
  with check (public.get_current_user_uuid() is not null);

-- Messages: anyone posts; edit or soft-delete your own, an admin any.
drop policy "conversation_messages_select" on public."ConversationMessages";
drop policy "conversation_messages_insert" on public."ConversationMessages";
drop policy "conversation_messages_update" on public."ConversationMessages";

create policy "conversation_messages_select" on public."ConversationMessages"
  as permissive for select to authenticated
  using (public.get_current_user_uuid() is not null);
create policy "conversation_messages_insert" on public."ConversationMessages"
  as permissive for insert to authenticated
  with check (public.get_current_user_uuid() is not null);
create policy "conversation_messages_update" on public."ConversationMessages"
  as permissive for update to authenticated
  using ('admin' = any (public.get_user_roles()) or user_uuid = public.get_current_user_uuid())
  with check ('admin' = any (public.get_user_roles()) or user_uuid = public.get_current_user_uuid());

-- Mentions: anyone reads and writes them with a message; an admin deletes (unchanged).
drop policy "conversation_message_mentions_select" on public."ConversationMessageMentions";
drop policy "conversation_message_mentions_insert" on public."ConversationMessageMentions";

create policy "conversation_message_mentions_select" on public."ConversationMessageMentions"
  as permissive for select to authenticated
  using (public.get_current_user_uuid() is not null);
create policy "conversation_message_mentions_insert" on public."ConversationMessageMentions"
  as permissive for insert to authenticated
  with check (public.get_current_user_uuid() is not null);

-- Read receipts: anyone; delete your own, an admin any.
drop policy "conversation_message_read_receipts_select" on public."ConversationMessageReadReceipts";
drop policy "conversation_message_read_receipts_insert" on public."ConversationMessageReadReceipts";
drop policy "conversation_message_read_receipts_delete" on public."ConversationMessageReadReceipts";

create policy "conversation_message_read_receipts_select" on public."ConversationMessageReadReceipts"
  as permissive for select to authenticated
  using (public.get_current_user_uuid() is not null);
create policy "conversation_message_read_receipts_insert" on public."ConversationMessageReadReceipts"
  as permissive for insert to authenticated
  with check (public.get_current_user_uuid() is not null);
create policy "conversation_message_read_receipts_delete" on public."ConversationMessageReadReceipts"
  as permissive for delete to authenticated
  using ('admin' = any (public.get_user_roles()) or user_uuid = public.get_current_user_uuid());

-- Subscriptions: anyone joins or adds someone; update your own (an admin any); leave, or remove
-- someone else from a conversation you are in (an admin from any).
drop policy "conversation_subscriptions_select" on public."ConversationSubscriptions";
drop policy "conversation_subscriptions_insert" on public."ConversationSubscriptions";
drop policy "conversation_subscriptions_delete" on public."ConversationSubscriptions";

create policy "conversation_subscriptions_select" on public."ConversationSubscriptions"
  as permissive for select to authenticated
  using (public.get_current_user_uuid() is not null);
create policy "conversation_subscriptions_insert" on public."ConversationSubscriptions"
  as permissive for insert to authenticated
  with check (public.get_current_user_uuid() is not null);
create policy "conversation_subscriptions_delete" on public."ConversationSubscriptions"
  as permissive for delete to authenticated
  using (
    'admin' = any (public.get_user_roles())
    or user_uuid = public.get_current_user_uuid()
    or public.is_subscribed_to_conversation(conversation_uuid)
  );
-- conversation_subscriptions_update (own, or admin) is unchanged.

-- Typing indicators: your own row; an admin may delete any.
drop policy "conversation_typing_indicators_select" on public."ConversationTypingIndicators";
drop policy "conversation_typing_indicators_insert" on public."ConversationTypingIndicators";
drop policy "conversation_typing_indicators_update" on public."ConversationTypingIndicators";
drop policy "conversation_typing_indicators_delete" on public."ConversationTypingIndicators";

create policy "conversation_typing_indicators_select" on public."ConversationTypingIndicators"
  as permissive for select to authenticated
  using (public.get_current_user_uuid() is not null);
create policy "conversation_typing_indicators_insert" on public."ConversationTypingIndicators"
  as permissive for insert to authenticated
  with check (user_uuid = public.get_current_user_uuid());
create policy "conversation_typing_indicators_update" on public."ConversationTypingIndicators"
  as permissive for update to authenticated
  using (user_uuid = public.get_current_user_uuid())
  with check (user_uuid = public.get_current_user_uuid());
create policy "conversation_typing_indicators_delete" on public."ConversationTypingIndicators"
  as permissive for delete to authenticated
  using ('admin' = any (public.get_user_roles()) or user_uuid = public.get_current_user_uuid());
