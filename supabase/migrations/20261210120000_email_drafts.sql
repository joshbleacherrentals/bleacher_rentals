-- Email drafts, and files attached to an email written in the app.
--
-- A draft is an EmailMessages row with status 'draft', saved as soon as something is typed or a
-- file is added, so it survives a reload and can be finished later. It belongs to the person
-- writing it (draft_owner_uuid) and nobody else may see it: not through Supabase (the policies
-- below) and not through PowerSync (the sync rules send drafts to their owner only, keyed on
-- draft_owner_uuid). Pressing Send turns it into 'sending' and clears the draft columns, after which
-- it is an ordinary email.
--
-- A file attached to a draft is uploaded to the private `email-draft-attachments` bucket, under the
-- uploader's own folder (<user uuid>/...), and listed in EmailMessageAttachments with its
-- storage_path. Those rows are their owner's alone too, until the email is sent: the server then
-- replaces them with the files of Gmail's copy and removes the uploads.

-- ---------------------------------------------------------------------------------------------------
-- EmailMessages: the draft's own columns.
-- ---------------------------------------------------------------------------------------------------

alter table public."EmailMessages"
  add column draft_owner_uuid uuid references public."Users"(id) on delete cascade,
  add column draft_text text,
  add column draft_bcc text,
  add column draft_mode text,
  add column draft_signature boolean;

alter table public."EmailMessages"
  add constraint emailmessages_draft_owner_check
    check ((status = 'draft') = (draft_owner_uuid is not null)),
  add constraint emailmessages_draft_mode_check
    check (draft_mode is null or draft_mode in ('reply', 'replyAll', 'forward', 'compose'));

create index emailmessages_draft_owner_idx on public."EmailMessages" (draft_owner_uuid)
  where draft_owner_uuid is not null;

-- Nobody reads someone else's draft.
drop policy "email_messages_select" on public."EmailMessages";
create policy "email_messages_select" on public."EmailMessages"
  as permissive for select to authenticated
  using (draft_owner_uuid is null or draft_owner_uuid = public.get_current_user_uuid());

-- A draft is saved as its writer's own; an email being sent carries no owner.
drop policy "email_messages_insert" on public."EmailMessages";
create policy "email_messages_insert" on public."EmailMessages"
  as permissive for insert to authenticated
  with check (
    (status = 'success' and draft_owner_uuid is null)
    or (
      status in ('draft', 'sending')
      and lower(mailbox) = public.get_current_user_email()
      and (draft_owner_uuid is null or draft_owner_uuid = public.get_current_user_uuid())
    )
  );

drop policy "email_messages_edit_own_unsent" on public."EmailMessages";
create policy "email_messages_edit_own_unsent" on public."EmailMessages"
  as permissive for update to authenticated
  using (status <> 'success' and lower(mailbox) = public.get_current_user_email())
  with check (
    status <> 'success'
    and lower(mailbox) = public.get_current_user_email()
    and (draft_owner_uuid is null or draft_owner_uuid = public.get_current_user_uuid())
  );

-- Whether `p_email` is the signed-in user's own draft. For the policies on its files, which cannot
-- read a draft through EmailMessages' own policies from inside another table's.
create function public.is_own_draft_email(p_email uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from "EmailMessages" m
    where m.id = p_email
      and m.status = 'draft'
      and m.draft_owner_uuid = public.get_current_user_uuid()
  );
$$;

revoke all on function public.is_own_draft_email(uuid) from public, anon;
grant execute on function public.is_own_draft_email(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- EmailMessageAttachments: files uploaded for a draft.
-- ---------------------------------------------------------------------------------------------------

alter table public."EmailMessageAttachments"
  add column storage_path text,
  add column draft_owner_uuid uuid references public."Users"(id) on delete cascade;

-- An uploaded file has no Gmail part: its part_id is "upload:<its id>".
alter table public."EmailMessageAttachments"
  add constraint emailmessageattachments_upload_check
    check ((storage_path is null) = (draft_owner_uuid is null));

create index emailmessageattachments_draft_owner_idx on public."EmailMessageAttachments" (draft_owner_uuid)
  where draft_owner_uuid is not null;

drop policy "email_message_attachments_select" on public."EmailMessageAttachments";
create policy "email_message_attachments_select" on public."EmailMessageAttachments"
  as permissive for select to authenticated
  using (
    (
      draft_owner_uuid is null
      and public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]
    )
    or draft_owner_uuid = public.get_current_user_uuid()
  );

-- The writer lists a file on their own draft, stored in their own folder.
create policy "email_message_attachments_insert_own_draft" on public."EmailMessageAttachments"
  as permissive for insert to authenticated
  with check (
    draft_owner_uuid = public.get_current_user_uuid()
    and storage_path like public.get_current_user_uuid()::text || '/%'
    and public.is_own_draft_email(email_message_uuid)
  );

-- A retried upload (PowerSync uploads a new row as an upsert) may land on the row it already made.
create policy "email_message_attachments_update_own_draft" on public."EmailMessageAttachments"
  as permissive for update to authenticated
  using (draft_owner_uuid = public.get_current_user_uuid())
  with check (
    draft_owner_uuid = public.get_current_user_uuid()
    and storage_path like public.get_current_user_uuid()::text || '/%'
    and public.is_own_draft_email(email_message_uuid)
  );

create policy "email_message_attachments_delete_own_draft" on public."EmailMessageAttachments"
  as permissive for delete to authenticated
  using (draft_owner_uuid = public.get_current_user_uuid());

-- ---------------------------------------------------------------------------------------------------
-- The bucket: private, each user writing and reading only their own folder. The server sends the
-- files with the service role.
-- ---------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('email-draft-attachments', 'email-draft-attachments', false, 26214400, null); -- 25 MB, any type
-- No "on conflict": a bucket of this name must not already exist. (email-attachments is the
-- automatic email templates' bucket, which admins can read in full.)

create policy "email-draft-attachments: insert own"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'email-draft-attachments'
  and (storage.foldername(name))[1] = public.get_current_user_uuid()::text
);

create policy "email-draft-attachments: select own"
on storage.objects for select to authenticated
using (
  bucket_id = 'email-draft-attachments'
  and (storage.foldername(name))[1] = public.get_current_user_uuid()::text
);

create policy "email-draft-attachments: delete own"
on storage.objects for delete to authenticated
using (
  bucket_id = 'email-draft-attachments'
  and (storage.foldername(name))[1] = public.get_current_user_uuid()::text
);
