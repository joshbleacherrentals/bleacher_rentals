-- =============================================================
-- AlloCommunications: calls and texts from Allô, our phone system
--
-- One row per call or text, written only by the server (the Allô webhook and a
-- one-time backfill), never by the app. Calls and texts share one table so a
-- contact's page can show them as one timeline from one query; the columns that
-- belong to one kind are null on the other.
--
-- No foreign key to a contact or company: a row is matched by the other party's
-- phone number (counterparty_e164) at read time. Adding a number to a contact
-- later shows their earlier calls too, and calls from numbers we do not know yet
-- are kept rather than dropped.
--
-- Values Allô owns (kind, direction, call_result, sms_status, message_type) are
-- stored exactly as Allô sends them, in capitals, without check constraints, so
-- a new value from Allô is stored instead of failing the webhook.
--
-- raw keeps Allô's whole item, so a field we skip today (tags, extracted_data,
-- data_collected, routing, Allô's own contacts) can become a column later
-- without pulling from Allô again.
--
-- allo_id is unique: Allô delivers each webhook at least once and retries, so
-- the server upserts on it. Unique is safe here because PowerSync never uploads
-- to these tables (see 20261123120000 for why app-written tables avoid it).
-- =============================================================

create table public."AlloCommunications" (
  id                         uuid        not null default gen_random_uuid(),
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),

  -- Allô's id: cll-… for a call, msg-… for a text.
  allo_id                    text        not null,
  -- CALL or SMS (an MMS is an SMS whose message_type is MMS).
  kind                       text        not null,
  -- INBOUND or OUTBOUND.
  direction                  text        not null,
  occurred_at                timestamptz not null,
  -- Our Allô line, E.164.
  allo_line_e164             text        not null,
  -- The other party, E.164 as Allô sends it. No format check: a blocked or
  -- withheld caller may not have a normal number.
  counterparty_e164          text        not null,

  -- The Allô user who handled it. Matched to our Users by email if needed.
  handled_by_allo_user_id    text        null,
  handled_by_name            text        null,
  handled_by_email           text        null,

  -- Calls only.
  -- ANSWERED, VOICEMAIL, RECEIVED (missed), CLOSED (hung up while ringing),
  -- BLOCKED, FAILED, FAILED_EXTERNAL, TRANSFERRED_AI, TRANSFERRED_EXTERNAL.
  call_result                text        null,
  duration_seconds           integer     null,
  recording_duration_seconds integer     null,
  -- Allô's AI summary, in Markdown. Replaced when Allô sends summary.updated.
  summary                    text        null,
  -- [{ "source": "USER" | "EXTERNAL", "time": "...", "text": "..." }, ...]
  transcript                 jsonb       null,
  -- Our copy of the recording in the allo-communications bucket. Allô's own links
  -- expire, so they are not stored. Null until copied.
  recording_storage_path     text        null,

  -- Texts only.
  content                    text        null,
  -- DELIVERED, …
  sms_status                 text        null,
  -- SMS or MMS.
  message_type               text        null,

  raw                        jsonb       not null,

  constraint "AlloCommunications_pkey" primary key (id),
  constraint "AlloCommunications_allo_id_key" unique (allo_id)
);

-- A contact's timeline: every row with one of their numbers, newest first.
create index "AlloCommunications_counterparty_idx"
  on public."AlloCommunications" (counterparty_e164, occurred_at desc);

-- =============================================================
-- AlloCommunicationAttachments: the files on a text (MMS pictures and the like)
--
-- Allô's download links expire after 30 minutes, so the server copies each file
-- into the allo-communications bucket and stores its path here.
-- =============================================================

create table public."AlloCommunicationAttachments" (
  id                 uuid        not null default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  allo_communication_uuid uuid        not null,
  file_name          text        not null,
  content_type       text        null,
  file_size_bytes    bigint      null,
  -- Our copy in the allo-communications bucket. Null until copied.
  storage_path       text        null,
  constraint "AlloCommunicationAttachments_pkey" primary key (id),
  constraint "AlloCommunicationAttachments_communication_fkey"
    foreign key (allo_communication_uuid) references public."AlloCommunications" (id) on delete cascade,
  -- A retried webhook updates the same file instead of adding it twice.
  constraint "AlloCommunicationAttachments_file_key" unique (allo_communication_uuid, file_name)
);

create index "AlloCommunicationAttachments_communication_idx"
  on public."AlloCommunicationAttachments" (allo_communication_uuid);

-- =====================
-- RLS: read by the roles that can open contacts. No insert, update or delete
-- policy: only the server writes, with the service role.
-- =====================
alter table public."AlloCommunications" enable row level security;
alter table public."AlloCommunicationAttachments" enable row level security;

create policy "allo_communications_select" on public."AlloCommunications"
  as permissive for select to authenticated
  using (
    public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]
  );

create policy "allo_communication_attachments_select" on public."AlloCommunicationAttachments"
  as permissive for select to authenticated
  using (
    public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]
  );

-- =====================
-- Storage: recordings and attachments. Private: the app shows them through
-- signed links. Only the server uploads.
-- =====================
insert into storage.buckets (id, name, public, file_size_limit)
values (
  'allo-communications',
  'allo-communications',
  false,
  52428800 -- 50MB: a long call recording or an MMS video
)
on conflict (id) do nothing;

drop policy if exists "allo-communications: select" on storage.objects;
create policy "allo-communications: select"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'allo-communications'
    and public.get_user_roles() && '{admin,account_manager,viewer,accountant}'::text[]
  );
