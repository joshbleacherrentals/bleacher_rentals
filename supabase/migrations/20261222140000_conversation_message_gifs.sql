-- ============================================================================
-- A GIF on a message of any conversation (event and ticket chats).
-- Spec: docs/specs/conversations-01-internal-chat.md §13
-- Tests: supabase/tests/conversations.test.sql, Part 9.
--
-- GIFs come from KLIPY (klipy.com), whose terms forbid keeping a copy: only the link and what is
-- needed to draw it are stored, and the browser loads it from KLIPY. At most one a message. A message
-- with a GIF only has the body ''.
--
-- Columns, not a table: the sync rules already send every column of "ConversationMessages".
-- Nothing to backfill: no message has a GIF yet.
-- ============================================================================

alter table public."ConversationMessages"
  add column gif_url    text,
  add column gif_slug   text,     -- KLIPY's own name for it
  add column gif_title  text,
  add column gif_width  integer check (gif_width > 0),   -- so the chat keeps its place
  add column gif_height integer check (gif_height > 0),
  -- Every reader's browser loads this link, so it may only lead to KLIPY.
  add constraint conversation_messages_gif_from_klipy
    check (gif_url ~ '^https://([a-z0-9-]+\.)*klipy\.com/');
