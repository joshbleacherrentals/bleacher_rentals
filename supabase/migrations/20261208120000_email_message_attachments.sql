-- Email bodies move to the server, and emails gain their list of files.
--
-- EmailMessageDetails (an email's body) is no longer synced through PowerSync: an average body is
-- about 100 KB, and every body in every user's browser would grow without end. The server now
-- saves the body when it saves the email (Gmail push, the daily sync, a send) or the first time it
-- is opened, and the browser reads it straight from Supabase. So the browser no longer writes it.
--
-- EmailMessageAttachments lists each email's files, saved with the body. Only the list is stored:
-- the files stay in Gmail and are fetched each time someone opens one (/api/gmail/attachment), by
-- the mailbox, Gmail's id for the email and the file's part_id. Gmail's attachmentId is not kept:
-- Gmail gives a new one every time the email is read. part_id (the file's place in the email,
-- such as "1.2") does not change. The list is small, so it still syncs through PowerSync.

create table public."EmailMessageAttachments" (
  id uuid not null default gen_random_uuid(),
  created_at timestamp with time zone not null default now(),
  email_message_uuid uuid not null,
  -- Gmail's partId for the file inside the email, such as "1" or "2.1".
  part_id text not null,
  file_name text not null,
  content_type text,
  size_bytes bigint,
  -- The Content-ID the body refers to as cid:<content_id>, for an image shown inside the body.
  content_id text,
  -- Marked inline by the email; shown inside the body when the body refers to it.
  is_inline boolean not null default false,
  constraint EmailMessageAttachments_pkey primary key (id),
  constraint EmailMessageAttachments_email_message_uuid_fkey foreign key (email_message_uuid)
    references public."EmailMessages"(id) on delete cascade,
  constraint EmailMessageAttachments_message_part_unique unique (email_message_uuid, part_id)
);

alter table public."EmailMessageAttachments" enable row level security;

-- The roles that may open a contact's emails (canOpenContactEmails). Only the server writes.
create policy "email_message_attachments_select" on public."EmailMessageAttachments"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]);

-- Whether the email's files were listed when its body was saved. Bodies saved before this release
-- were saved without them (null); the Email Bodies backfill saves those again.
alter table public."EmailMessageDetails" add column attachments_listed boolean;

-- One body per email, so the server can save it without checking first.
create unique index "EmailMessageDetails_email_message_uuid_key"
  on public."EmailMessageDetails" (email_message_uuid);

-- Bodies were readable by any signed-in user and written by the browser. Now they are read only by
-- the roles that may open contact emails, straight from Supabase, and written only by the server.
drop policy "email_message_details_insert" on public."EmailMessageDetails";
drop policy "email_message_details_select" on public."EmailMessageDetails";
create policy "email_message_details_select" on public."EmailMessageDetails"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]);
