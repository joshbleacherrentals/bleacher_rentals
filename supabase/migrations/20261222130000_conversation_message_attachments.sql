-- ============================================================================
-- Files and photos on the messages of every conversation (event and ticket chats).
-- Spec: docs/specs/conversations-01-internal-chat.md §11
-- Tests: supabase/tests/conversations.test.sql, Part 8.
--
-- A file is uploaded to the private bucket `conversation-attachments` as soon as it is added to the
-- message box, under <user>/<message>/<attachment>/<name>. Its row is written with the message, when
-- that is sent, so a row always has a file. A message with files only has the body ''.
--
-- Nothing to backfill: no message has a file yet.
-- ============================================================================

create table public."ConversationMessageAttachments" (
  id            uuid        primary key default gen_random_uuid(),
  message_id    uuid        not null references public."ConversationMessages"(id) on delete cascade,
  user_uuid     uuid        not null references public."Users"(id),
  storage_path  text        not null unique,
  file_name     text        not null,
  content_type  text,
  size_bytes    integer     not null check (size_bytes > 0),
  width         integer     check (width > 0),     -- images only, so the chat keeps their place
  height        integer     check (height > 0),
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
create index conversation_message_attachments_message_idx
  on public."ConversationMessageAttachments" (message_id);
create index conversation_message_attachments_user_idx
  on public."ConversationMessageAttachments" (user_uuid);

alter table public."ConversationMessageAttachments" enable row level security;

-- Every account reads them, as it reads the messages. You add files only to your own messages, and
-- only files of your own folder. No delete policy (D5).
create policy "conversation_message_attachments_select" on public."ConversationMessageAttachments"
  as permissive for select to authenticated
  using (public.get_current_user_uuid() is not null);
create policy "conversation_message_attachments_insert" on public."ConversationMessageAttachments"
  as permissive for insert to authenticated
  with check (
    user_uuid = public.get_current_user_uuid()
    and split_part(storage_path, '/', 1) = user_uuid::text
    and exists (
      select 1 from public."ConversationMessages" m
      where m.id = message_id and m.user_uuid = public.get_current_user_uuid()
    )
  );
create policy "conversation_message_attachments_update" on public."ConversationMessageAttachments"
  as permissive for update to authenticated
  using ('admin' = any (public.get_user_roles()) or user_uuid = public.get_current_user_uuid())
  with check ('admin' = any (public.get_user_roles()) or user_uuid = public.get_current_user_uuid());

-- ── The bucket ──────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conversation-attachments', 'conversation-attachments', false, 52428800, null); -- 50 MB, any type

-- storage.objects has a global "Allow All for Auth" policy: every signed-in user, every bucket, every
-- operation. Policies are OR-ed, so an ordinary one here would limit nothing. The rules below are
-- RESTRICTIVE, which are AND-ed, as for damage-report-photos (20260615100000).
create policy "conversation-attachments: allow"
on storage.objects for all to authenticated
using (bucket_id = 'conversation-attachments')
with check (bucket_id = 'conversation-attachments');

create policy "conversation-attachments: only active accounts read"
on storage.objects as restrictive for select to authenticated
using (
  bucket_id <> 'conversation-attachments'
  or public.get_current_user_uuid() is not null
);

create policy "conversation-attachments: only insert own"
on storage.objects as restrictive for insert to authenticated
with check (
  bucket_id <> 'conversation-attachments'
  or (storage.foldername(name))[1] = public.get_current_user_uuid()::text
);

-- A file never changes, and none is moved into the bucket.
create policy "conversation-attachments: deny update"
on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'conversation-attachments')
with check (bucket_id <> 'conversation-attachments');

-- A file taken off the message box before sending. Once a message has it, it stays.
create policy "conversation-attachments: only delete own unsent"
on storage.objects as restrictive for delete to authenticated
using (
  bucket_id <> 'conversation-attachments'
  or (
    (storage.foldername(name))[1] = public.get_current_user_uuid()::text
    and not exists (
      select 1 from public."ConversationMessageAttachments" a where a.storage_path = objects.name
    )
  )
);
