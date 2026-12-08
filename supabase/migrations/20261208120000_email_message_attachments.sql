-- EmailMessageAttachments: the files on an email, listed the first time someone opens it.
--
-- Only the list is stored. The files stay in Gmail and are fetched each time someone opens one
-- (/api/gmail/attachment), by the mailbox, Gmail's id for the email and the file's part_id.
--
-- Like EmailMessageDetails, the rows are written by whoever opens the email, through PowerSync.
-- Gmail's attachmentId is not kept: Gmail gives a new one every time the email is read. part_id
-- (the file's place in the email, such as "1.2") does not change.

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
  -- Shown inside the body rather than as an attachment card.
  is_inline boolean not null default false,
  constraint EmailMessageAttachments_pkey primary key (id),
  constraint EmailMessageAttachments_email_message_uuid_fkey foreign key (email_message_uuid)
    references public."EmailMessages"(id) on delete cascade,
  constraint EmailMessageAttachments_message_part_unique unique (email_message_uuid, part_id)
);

alter table public."EmailMessageAttachments" enable row level security;

create policy "email_message_attachments_select" on public."EmailMessageAttachments"
  as permissive for select to authenticated
  using (true);

create policy "email_message_attachments_insert" on public."EmailMessageAttachments"
  as permissive for insert to authenticated
  with check (true);

-- Whether the email's attachments have been listed. Bodies saved before this release were saved
-- without their attachments (null here); opening one of those lists them and sets this once.
alter table public."EmailMessageDetails" add column attachments_listed boolean;

-- The only update a signed-in user may make to a saved body: marking its attachments as listed,
-- once. The trigger refuses any other change (the service role is not held to it).
create policy "email_message_details_mark_attachments_listed" on public."EmailMessageDetails"
  as permissive for update to authenticated
  using (attachments_listed is null)
  with check (attachments_listed is true);

create function public.email_message_details_guard_update()
returns trigger
language plpgsql
as $$
begin
  if current_user = 'authenticated'
     and (to_jsonb(new) - 'attachments_listed') is distinct from
         (to_jsonb(old) - 'attachments_listed') then
    raise exception 'Only attachments_listed can be set on an EmailMessageDetails row'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger email_message_details_guard_update
  before update on public."EmailMessageDetails"
  for each row execute function public.email_message_details_guard_update();
