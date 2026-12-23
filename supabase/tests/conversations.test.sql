-- ============================================================================
-- Tests for Conversations 01 (the internal chat on Conversation* tables)
-- Migration: 20261217120000_conversations.sql
-- Spec:      docs/specs/conversations-01-internal-chat.md
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/conversations.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- Part 1 is the reason this file exists: the backfill writes conversation_uuid on EVERY event,
-- and an ordinary UPDATE of an event recomputes its quote hashes. An event whose stored
-- contract_hash is stale would then lose its signature and a booked event would become
-- unsigned_changes. Part 1 builds exactly such events, first proves that an ordinary update DOES
-- break them (so the test can see the danger), then proves that the backfill does NOT.
--
-- Refusals, as in accountant_internal_chat.test.sql: a refused INSERT raises 42501 (test_rows
-- returns -1); a refused UPDATE or DELETE matches 0 rows.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
-- ar_sync_tasks_on_events is deferred; ALTER TABLE "Events" is refused while it has pending events.
SET CONSTRAINTS ALL IMMEDIATE;
SELECT plan(137);

CREATE FUNCTION public.test_rows(q text) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  EXECUTE q;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
EXCEPTION WHEN insufficient_privilege THEN
  RETURN -1;
END;
$$;

CREATE FUNCTION public.test_as(p_sub text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  RESET ROLE;
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_sub)::text, true);
END;
$$;

-- An event's hashes, status and signature state in one comparable value.
CREATE FUNCTION public.test_quote_state(p_event uuid) RETURNS text
LANGUAGE sql AS $$
  SELECT concat_ws('|', e.content_hash, e.contract_hash, e.event_status::text,
    (SELECT string_agg(s.status::text || ':' || coalesce(s.invalidated_at::text, '-'), ',' ORDER BY s.id)
     FROM public."ContractSignatures" s WHERE s.event_uuid = e.id))
  FROM public."Events" e WHERE e.id = p_event;
$$;

-- Put an event back to "before the migration": no conversation_uuid. Superuser, triggers off, so
-- that preparing the fixture itself recomputes nothing.
CREATE FUNCTION public.test_unlink_conversation(p_event uuid) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  ALTER TABLE public."Events" DISABLE TRIGGER USER;
  UPDATE public."Events" SET conversation_uuid = NULL WHERE id = p_event;
  ALTER TABLE public."Events" ENABLE TRIGGER USER;
END;
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('CV', 'Admin', 'cv_admin@test.com', 'clerk_cv_admin', true, false)
RETURNING id AS user_admin \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('CV', 'AM', 'cv_am@test.com', 'clerk_cv_am', false, false)
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('CV', 'AM2', 'cv_am2@test.com', 'clerk_cv_am2', false, false)
RETURNING id AS user_am2 \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am2', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('CV', 'Acct', 'cv_acct@test.com', 'clerk_cv_acct', false, false)
RETURNING id AS user_acct \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_acct', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('CV', 'Viewer', 'cv_viewer@test.com', 'clerk_cv_viewer', false, true)
RETURNING id AS user_viewer \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('CV', 'Maint', 'cv_maint@test.com', 'clerk_cv_maint', false, false)
RETURNING id AS user_maint \gset
INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (:'user_maint', true);

-- conversations-01 D1: a developer and a driver have accounts too, so they read and post; a
-- deactivated user has none.
INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('CV', 'Dev', 'cv_dev@test.com', 'clerk_cv_dev', false, false)
RETURNING id AS user_dev \gset
INSERT INTO public."Developers" (user_uuid, is_active) VALUES (:'user_dev', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('CV', 'Driver', 'cv_driver@test.com', 'clerk_cv_driver', false, false)
RETURNING id AS user_driver \gset
INSERT INTO public."Drivers" (user_uuid, is_active) VALUES (:'user_driver', true);

-- CI runs these tests without the seed, so the Inactive status may not exist yet.
INSERT INTO public."UserStatuses" (id, status)
VALUES ('7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5', 'Inactive')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer, status_uuid)
VALUES ('CV', 'Gone', 'cv_gone@test.com', 'clerk_cv_gone', true, false, '7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5')
RETURNING id AS user_gone \gset

INSERT INTO public."TermsAndConditions" (name, html_content)
VALUES ('CV terms', '<p>terms</p>') RETURNING id AS terms \gset

-- ═══ Part 1: quote hashes and signatures ══════════════════════════════════════

-- A booked event whose stored hash is current, with an active signature on it.
INSERT INTO public."Events" (event_name, event_start, event_end, lenient, must_be_clean,
                             event_status, tax_percent, tax_amount_cents, terms_and_conditions_uuid)
VALUES ('CV fresh', '2026-07-01', '2026-07-02', false, false, 'booked', 0, 0, :'terms')
RETURNING id AS ev_fresh \gset
INSERT INTO public."ContractSignatures" (event_uuid, terms_and_conditions_uuid, signer_name, signed_contract_hash)
SELECT :'ev_fresh', :'terms', 'Fresh Signer', contract_hash FROM public."Events" WHERE id = :'ev_fresh';

-- Two booked events whose stored hashes are STALE (as if the hash formula changed after they were
-- signed): stored hash = signed hash = 'stale-…', which a recompute would replace.
INSERT INTO public."Events" (event_name, event_start, event_end, lenient, must_be_clean,
                             event_status, tax_percent, tax_amount_cents, terms_and_conditions_uuid)
VALUES ('CV stale', '2026-07-01', '2026-07-02', false, false, 'booked', 0, 0, :'terms')
RETURNING id AS ev_stale \gset
INSERT INTO public."Events" (event_name, event_start, event_end, lenient, must_be_clean,
                             event_status, tax_percent, tax_amount_cents, terms_and_conditions_uuid)
VALUES ('CV stale control', '2026-07-01', '2026-07-02', false, false, 'booked', 0, 0, :'terms')
RETURNING id AS ev_control \gset

ALTER TABLE public."Events" DISABLE TRIGGER USER;
UPDATE public."Events" SET contract_hash = 'stale-contract', content_hash = 'stale-content'
WHERE id IN (:'ev_stale', :'ev_control');
ALTER TABLE public."Events" ENABLE TRIGGER USER;
ALTER TABLE public."ContractSignatures" DISABLE TRIGGER USER;
INSERT INTO public."ContractSignatures" (event_uuid, terms_and_conditions_uuid, signer_name, signed_contract_hash)
VALUES (:'ev_stale', :'terms', 'Stale Signer', 'stale-contract'),
       (:'ev_control', :'terms', 'Control Signer', 'stale-contract');
ALTER TABLE public."ContractSignatures" ENABLE TRIGGER USER;

-- The control: an ordinary update of a stale event DOES invalidate it. If this ever stops being
-- true, the assertions below stop proving anything, and this test says so.
UPDATE public."Events" SET conversation_uuid = conversation_uuid WHERE id = :'ev_control';
SELECT is(
  (SELECT status::text FROM public."ContractSignatures" WHERE event_uuid = :'ev_control'),
  'invalidated',
  'control: an ordinary UPDATE of an event with a stale hash invalidates its signature');
SELECT is(
  (SELECT event_status::text FROM public."Events" WHERE id = :'ev_control'),
  'unsigned_changes',
  'control: … and moves the booked event to unsigned_changes');

-- Now the real thing: unlink both events, snapshot, run the backfill.
SELECT public.test_unlink_conversation(:'ev_fresh');
SELECT public.test_unlink_conversation(:'ev_stale');
SELECT is((SELECT conversation_uuid FROM public."Events" WHERE id = :'ev_stale'), NULL,
  'fixture: the stale event has no conversation_uuid before the backfill');

SELECT public.test_quote_state(:'ev_fresh') AS fresh_before \gset
SELECT public.test_quote_state(:'ev_stale') AS stale_before \gset

SELECT lives_ok($$ SELECT public.conversations_backfill_from_event_chat() $$,
  'the backfill runs (and its own hash/signature checks pass)');

SELECT is(public.test_quote_state(:'ev_stale'), :'stale_before',
  'backfill: the STALE event keeps its hashes, status and active signature');
SELECT is(public.test_quote_state(:'ev_fresh'), :'fresh_before',
  'backfill: the fresh event keeps its hashes, status and active signature');
SELECT is((SELECT status::text FROM public."ContractSignatures" WHERE event_uuid = :'ev_stale'),
  'active', 'backfill: the stale event''s signature is still active');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'ev_stale'),
  'booked', 'backfill: the stale event is still booked');
SELECT is((SELECT conversation_uuid FROM public."Events" WHERE id = :'ev_stale'), :'ev_stale'::uuid,
  'backfill: the stale event now has its own conversation');

-- No signature anywhere in the database was invalidated by the backfill.
SELECT is(
  (SELECT count(*)::int FROM public."ContractSignatures"
   WHERE status = 'invalidated' AND event_uuid <> :'ev_control'
     AND invalidated_at >= now()),
  0, 'backfill: no signature in the whole database was invalidated');

-- Every Events trigger is enabled again afterwards.
SELECT is(
  (SELECT count(*)::int FROM pg_trigger
   WHERE tgrelid = 'public."Events"'::regclass AND NOT tgisinternal AND tgenabled = 'D'),
  0, 'backfill: every Events trigger is enabled again');
SELECT is(
  (SELECT tgenabled::text FROM pg_trigger
   WHERE tgrelid = 'public."Events"'::regclass AND tgname = 'recompute_quote_hashes_events'),
  'O', 'backfill: recompute_quote_hashes_events in particular is enabled');

-- A trigger that was already disabled stays disabled (the backfill only re-enables what it
-- disabled).
ALTER TABLE public."Events" DISABLE TRIGGER work_tracker_event_links_event_refresh;
SELECT public.test_unlink_conversation(:'ev_fresh');
-- test_unlink_conversation re-enables USER triggers; disable it again for this check.
ALTER TABLE public."Events" DISABLE TRIGGER work_tracker_event_links_event_refresh;
SELECT public.conversations_backfill_from_event_chat();
SELECT is(
  (SELECT tgenabled::text FROM pg_trigger
   WHERE tgrelid = 'public."Events"'::regclass AND tgname = 'work_tracker_event_links_event_refresh'),
  'D', 'backfill: a trigger that was disabled before stays disabled');
ALTER TABLE public."Events" ENABLE TRIGGER work_tracker_event_links_event_refresh;

SELECT lives_ok($$ SELECT public.conversations_backfill_from_event_chat() $$,
  'the backfill is idempotent (runs again without error)');
SELECT is(public.test_quote_state(:'ev_stale'), :'stale_before',
  'backfill run again: the stale event is still untouched');

-- The backfill refuses to finish if a hash changed: simulate a trigger left on that rewrites a hash.
CREATE FUNCTION public.test_break_hash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public."ContractSignatures" SET status = 'invalidated', invalidated_at = now()
  WHERE event_uuid = NEW.id AND status = 'active';
  RETURN NULL;
END;
$$;
-- A trigger on ConversationMessages is not disabled by the backfill; make it break a signature
-- when the backfill copies a message, and give the backfill one message to copy.
INSERT INTO public."EventMessages" (event_uuid, user_uuid, body)
VALUES (:'ev_stale', :'user_am', 'pre-migration message') RETURNING id AS msg_pre \gset
DELETE FROM public."ConversationMessages" WHERE id = :'msg_pre';
CREATE FUNCTION public.test_break_signature() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public."ContractSignatures" SET status = 'invalidated', invalidated_at = now()
  WHERE event_uuid = (SELECT id FROM public."Events" WHERE conversation_uuid = NEW.conversation_uuid)
    AND status = 'active';
  RETURN NULL;
END;
$$;
CREATE TRIGGER test_break_signature AFTER INSERT ON public."ConversationMessages"
  FOR EACH ROW EXECUTE FUNCTION public.test_break_signature();
SELECT throws_like($$ SELECT public.conversations_backfill_from_event_chat() $$,
  'conversations backfill: %',
  'the backfill RAISES (and so rolls the migration back) if any signature changed');
DROP TRIGGER test_break_signature ON public."ConversationMessages";
SELECT public.conversations_backfill_from_event_chat();
SELECT is((SELECT status::text FROM public."ContractSignatures" WHERE event_uuid = :'ev_stale'),
  'active', 'after the refused backfill, the stale signature is active (its change was rolled back)');

-- Writing conversation_uuid later never changes it (it is frozen once set).
UPDATE public."Events" SET conversation_uuid = :'ev_fresh' WHERE id = :'ev_fresh';
SELECT is((SELECT conversation_uuid FROM public."Events" WHERE id = :'ev_fresh'), :'ev_fresh'::uuid,
  'conversation_uuid cannot be changed once set');

-- A new event is created with its conversation in the INSERT itself: no extra UPDATE.
INSERT INTO public."Events" (event_name, event_start, event_end, lenient, must_be_clean,
                             event_status, tax_percent, tax_amount_cents, created_by_user_uuid)
VALUES ('CV new', '2026-08-01', '2026-08-02', false, false, 'quoted', 0, 0, :'user_am')
RETURNING id AS ev_new \gset
SELECT is((SELECT conversation_uuid FROM public."Events" WHERE id = :'ev_new'), :'ev_new'::uuid,
  'a new event gets conversation_uuid = its own id');
SELECT is((SELECT kind FROM public."Conversations" WHERE id = :'ev_new'), 'event',
  'a new event gets a Conversations row of kind event');
SELECT ok(EXISTS (SELECT 1 FROM public."ConversationSubscriptions"
                  WHERE conversation_uuid = :'ev_new' AND user_uuid = :'user_am'),
  'a new event''s owner is subscribed to its conversation');
SELECT ok(NOT EXISTS (SELECT 1 FROM public."EventSubscriptions" WHERE event_uuid = :'ev_new'),
  'nothing is written to the old EventSubscriptions (D2)');

-- ═══ Part 2: old → new forwarding (O3) ═════════════════════════════════════════

SELECT ok(EXISTS (SELECT 1 FROM public."ConversationMessages"
                  WHERE id = :'msg_pre' AND conversation_uuid = :'ev_stale'),
  'backfill copied a message with the same id into the event''s conversation');

INSERT INTO public."EventMessages" (event_uuid, user_uuid, body)
VALUES (:'ev_fresh', :'user_am', 'old bundle') RETURNING id AS msg_old \gset
SELECT is((SELECT body FROM public."ConversationMessages" WHERE id = :'msg_old'), 'old bundle',
  'forward: an insert into EventMessages appears in ConversationMessages');
UPDATE public."EventMessages" SET body = 'old bundle edited', edited_at = now() WHERE id = :'msg_old';
SELECT is((SELECT body FROM public."ConversationMessages" WHERE id = :'msg_old'), 'old bundle edited',
  'forward: an edit in EventMessages is copied');
INSERT INTO public."EventMessageMentions" (message_id, mentioned_user_uuid) VALUES (:'msg_old', :'user_acct');
SELECT ok(EXISTS (SELECT 1 FROM public."ConversationMessageMentions"
                  WHERE message_id = :'msg_old' AND mentioned_user_uuid = :'user_acct'),
  'forward: a mention is copied');
INSERT INTO public."EventMessageReadReceipts" (message_id, user_uuid) VALUES (:'msg_old', :'user_am2');
SELECT ok(EXISTS (SELECT 1 FROM public."ConversationMessageReadReceipts"
                  WHERE message_id = :'msg_old' AND user_uuid = :'user_am2'),
  'forward: a read receipt is copied');
INSERT INTO public."EventSubscriptions" (event_uuid, user_uuid) VALUES (:'ev_fresh', :'user_am2');
UPDATE public."EventSubscriptions" SET unread = true WHERE event_uuid = :'ev_fresh' AND user_uuid = :'user_am2';
SELECT is((SELECT unread FROM public."ConversationSubscriptions"
           WHERE conversation_uuid = :'ev_fresh' AND user_uuid = :'user_am2'), true,
  'forward: a subscription and its unread flag are copied');
DELETE FROM public."EventSubscriptions" WHERE event_uuid = :'ev_fresh' AND user_uuid = :'user_am2';
SELECT ok(NOT EXISTS (SELECT 1 FROM public."ConversationSubscriptions"
                      WHERE conversation_uuid = :'ev_fresh' AND user_uuid = :'user_am2'),
  'forward: leaving (subscription delete) is copied');
DELETE FROM public."EventMessages" WHERE id = :'msg_old';
SELECT ok((SELECT deleted_at IS NOT NULL FROM public."ConversationMessages" WHERE id = :'msg_old'),
  'forward: a deleted EventMessages row is SOFT-deleted in ConversationMessages, not removed');
SELECT is(public.test_quote_state(:'ev_stale'), :'stale_before',
  'forwarding chat writes never touch an event''s hashes');

-- ═══ Part 3: RLS (every account reads and posts, conversations-01 D1; soft delete only, D5) ═══

INSERT INTO public."ConversationMessages" (id, conversation_uuid, user_uuid, body)
VALUES (gen_random_uuid(), :'ev_fresh', :'user_am', 'am message') RETURNING id AS msg_am \gset
INSERT INTO public."ConversationMessages" (id, conversation_uuid, user_uuid, body)
VALUES (gen_random_uuid(), :'ev_fresh', :'user_acct', 'acct message') RETURNING id AS msg_acct \gset

-- Reading
SELECT public.test_as('clerk_cv_viewer');
SELECT ok((SELECT count(*) FROM public."ConversationMessages" WHERE conversation_uuid = :'ev_fresh') >= 2,
  'viewer reads every conversation''s messages');
SELECT ok(EXISTS (SELECT 1 FROM public."Conversations" WHERE id = :'ev_fresh'), 'viewer reads conversations');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body) VALUES (%L, %L, %L)',
  :'ev_fresh', :'user_viewer', 'viewer posts')), 1, 'viewer posts');

SELECT public.test_as('clerk_cv_maint');
SELECT ok((SELECT count(*) FROM public."ConversationMessages" WHERE conversation_uuid = :'ev_fresh') >= 2,
  'a maintainer reads every conversation''s messages');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body) VALUES (%L, %L, %L)',
  :'ev_fresh', :'user_maint', 'maintainer posts')), 1, 'a maintainer posts');

SELECT public.test_as('clerk_cv_dev');
SELECT ok(EXISTS (SELECT 1 FROM public."Conversations" WHERE id = :'ev_fresh'), 'a developer reads conversations');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body) VALUES (%L, %L, %L)',
  :'ev_fresh', :'user_dev', 'developer posts')), 1, 'a developer posts');

SELECT public.test_as('clerk_cv_driver');
SELECT ok((SELECT count(*) FROM public."ConversationMessages" WHERE conversation_uuid = :'ev_fresh') >= 2,
  'a driver reads every conversation''s messages');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body) VALUES (%L, %L, %L)',
  :'ev_fresh', :'user_driver', 'driver posts')), 1, 'a driver posts');

SELECT public.test_as('clerk_cv_gone');
SELECT is((SELECT count(*)::int FROM public."ConversationMessages"), 0,
  'a deactivated user reads no messages, even one who was an admin');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body) VALUES (%L, %L, %L)',
  :'ev_fresh', :'user_gone', 'nope')), -1, 'a deactivated user cannot post');

-- Posting and editing
SELECT public.test_as('clerk_cv_am');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body) VALUES (%L, %L, %L)',
  :'ev_fresh', :'user_am', 'am posts')), 1, 'account manager posts');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationMessages" SET body = %L WHERE id = %L', 'edited', :'msg_am')), 1,
  'account manager edits their own message');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationMessages" SET body = %L WHERE id = %L', 'hijack', :'msg_acct')), 0,
  'account manager cannot edit someone else''s message');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationMessages" SET deleted_at = now() WHERE id = %L', :'msg_am')), 1,
  'account manager soft-deletes their own message');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationMessages" SET deleted_at = now() WHERE id = %L', :'msg_acct')), 0,
  'account manager cannot soft-delete someone else''s message');

SELECT public.test_as('clerk_cv_acct');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body) VALUES (%L, %L, %L)',
  :'ev_fresh', :'user_acct', 'acct posts')), 1, 'accountant posts');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationMessages" SET body = %L WHERE id = %L', 'acct edit', :'msg_acct')), 1,
  'accountant edits their own message');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationSubscriptions" (conversation_uuid, user_uuid) VALUES (%L, %L)',
  :'ev_fresh', :'user_acct')), 1, 'accountant joins a conversation (their own subscription)');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationSubscriptions" (conversation_uuid, user_uuid) VALUES (%L, %L)',
  :'ev_fresh', :'user_am2')), 1, 'accountant adds someone else to a conversation (conversations-01 D1)');

-- Nobody hard-deletes a message or a conversation (D5)
SELECT public.test_as('clerk_cv_admin');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationMessages" SET body = %L WHERE id = %L', 'admin edit', :'msg_acct')), 1,
  'admin edits anyone''s message');
SELECT is(public.test_rows(format('DELETE FROM public."ConversationMessages" WHERE id = %L', :'msg_acct')), 0,
  'admin cannot hard-delete a message');
SELECT is(public.test_rows(format('DELETE FROM public."Conversations" WHERE id = %L', :'ev_fresh')), 0,
  'admin cannot hard-delete a conversation');
SELECT hasnt_column('public', 'Conversations', 'deleted_at',
  'a conversation cannot be soft-deleted either: there is no deleted_at (D5)');
SELECT public.test_as('clerk_cv_am');
SELECT is(public.test_rows(format('DELETE FROM public."ConversationMessages" WHERE id = %L', :'msg_am')), 0,
  'account manager cannot hard-delete their own message');

-- Upserting an event's conversation (ensureEventConversation, a PowerSync PUT) works
SELECT is(public.test_rows(format(
  'INSERT INTO public."Conversations" (id, kind) VALUES (%L, %L) ON CONFLICT (id) DO UPDATE SET kind = excluded.kind',
  :'ev_fresh', 'event')), 1, 'account manager upserts an existing event conversation (PowerSync PUT)');

RESET ROLE;
SELECT is((SELECT count(*)::int FROM public."ConversationMessages" WHERE id IN (:'msg_am', :'msg_acct')), 2,
  'both messages still exist after every delete attempt');

-- Subscriptions: leave, unread
SELECT public.test_as('clerk_cv_acct');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationSubscriptions" SET unread = true WHERE conversation_uuid = %L AND user_uuid = %L',
  :'ev_fresh', :'user_acct')), 1, 'accountant marks their own subscription unread');
SELECT is(public.test_rows(format(
  'DELETE FROM public."ConversationSubscriptions" WHERE conversation_uuid = %L AND user_uuid = %L',
  :'ev_fresh', :'user_acct')), 1, 'accountant leaves a conversation');

-- ═══ Part 4: hard-deleting an event keeps its conversation ═════════════════════
RESET ROLE;
INSERT INTO public."Events" (event_name, event_start, event_end, lenient, must_be_clean,
                             event_status, tax_percent, tax_amount_cents)
VALUES ('CV doomed', '2026-09-01', '2026-09-02', false, false, 'quoted', 0, 0)
RETURNING id AS ev_doomed \gset
INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body)
VALUES (:'ev_doomed', :'user_am', 'keep me');
DELETE FROM public."Events" WHERE id = :'ev_doomed';
SELECT is((SELECT count(*)::int FROM public."Conversations" WHERE id = :'ev_doomed'), 1,
  'a hard-deleted event''s conversation is kept');
SELECT is((SELECT count(*)::int FROM public."ConversationMessages" WHERE conversation_uuid = :'ev_doomed'), 1,
  'a hard-deleted event''s messages are kept');

-- ═══ Part 5: the backlog chat (spec 01 §10) ══════════════════════════════════════
RESET ROLE;

-- A new task gets its conversation, id = task id, kind 'backlog'.
INSERT INTO public."RoadmapTasks" (title, is_backlog, created_by_user_uuid)
VALUES ('CV ticket', true, :'user_driver') RETURNING id AS task \gset
SELECT is((SELECT conversation_uuid FROM public."RoadmapTasks" WHERE id = :'task'), :'task'::uuid,
  'a new task''s conversation_uuid is its own id');
SELECT is((SELECT kind FROM public."Conversations" WHERE id = :'task'), 'backlog',
  'a new task gets a backlog conversation');
UPDATE public."RoadmapTasks" SET conversation_uuid = :'ev_fresh' WHERE id = :'task';
SELECT is((SELECT conversation_uuid FROM public."RoadmapTasks" WHERE id = :'task'), :'task'::uuid,
  'a task''s conversation_uuid cannot be changed');

-- Forwarding from the old tables.
INSERT INTO public."RoadmapTaskMessages" (task_id, user_uuid, body)
VALUES (:'task', :'user_am', 'old table message') RETURNING id AS task_msg \gset
SELECT is((SELECT conversation_uuid FROM public."ConversationMessages" WHERE id = :'task_msg'), :'task'::uuid,
  'a message written to RoadmapTaskMessages reaches the task''s conversation, same id');
UPDATE public."RoadmapTaskMessages" SET body = 'old table edit' WHERE id = :'task_msg';
SELECT is((SELECT body FROM public."ConversationMessages" WHERE id = :'task_msg'), 'old table edit',
  'an edit on RoadmapTaskMessages is forwarded');
INSERT INTO public."RoadmapTaskMessageReadReceipts" (message_id, user_uuid)
VALUES (:'task_msg', :'user_admin');
SELECT ok(EXISTS (SELECT 1 FROM public."ConversationMessageReadReceipts"
                  WHERE message_id = :'task_msg' AND user_uuid = :'user_admin'),
  'a read receipt on the old table is forwarded');
INSERT INTO public."RoadmapTaskSubscriptions" (task_id, user_uuid) VALUES (:'task', :'user_viewer');
SELECT is((SELECT unread FROM public."ConversationSubscriptions"
           WHERE conversation_uuid = :'task' AND user_uuid = :'user_viewer'), false,
  'a subscription on the old table is forwarded, read');
DELETE FROM public."RoadmapTaskSubscriptions" WHERE task_id = :'task' AND user_uuid = :'user_viewer';
SELECT is((SELECT count(*)::int FROM public."ConversationSubscriptions"
           WHERE conversation_uuid = :'task' AND user_uuid = :'user_viewer'), 0,
  'leaving on the old table is forwarded');
DELETE FROM public."RoadmapTaskMessages" WHERE id = :'task_msg';
SELECT ok((SELECT deleted_at IS NOT NULL FROM public."ConversationMessages" WHERE id = :'task_msg'),
  'a delete on RoadmapTaskMessages soft-deletes the copy');

-- The driver app, unchanged: its notice on its own ticket, written to the old table, reaches the chat.
SELECT public.test_as('clerk_cv_driver');
SELECT is(public.test_rows(format(
  'INSERT INTO public."RoadmapTaskMessages" (task_id, user_uuid, body, is_system) VALUES (%L, %L, %L, true)',
  :'task', :'user_driver', 'CV Driver created a ticket.')), 1,
  'the driver app still writes its notice to RoadmapTaskMessages');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public."ConversationMessages"
                  WHERE conversation_uuid = :'task' AND is_system AND body = 'CV Driver created a ticket.'),
  'the driver''s notice reaches the new chat');

-- The backfill, from a task as it was before the migration.
ALTER TABLE public."RoadmapTasks" DISABLE TRIGGER roadmap_tasks_create_conversation;
ALTER TABLE public."RoadmapTaskMessages" DISABLE TRIGGER forward_roadmap_task_messages_to_conversations;
INSERT INTO public."RoadmapTasks" (title, is_backlog) VALUES ('CV old ticket', true) RETURNING id AS old_task \gset
INSERT INTO public."RoadmapTaskMessages" (task_id, user_uuid, body)
VALUES (:'old_task', :'user_am', 'before the migration') RETURNING id AS old_task_msg \gset
ALTER TABLE public."RoadmapTasks" ENABLE TRIGGER roadmap_tasks_create_conversation;
ALTER TABLE public."RoadmapTaskMessages" ENABLE TRIGGER forward_roadmap_task_messages_to_conversations;
SELECT is((SELECT conversation_uuid FROM public."RoadmapTasks" WHERE id = :'old_task'), NULL::uuid,
  'fixture: a task from before the migration has no conversation');
SELECT lives_ok($$SELECT public.conversations_backfill_from_backlog_chat()$$, 'the backlog backfill runs');
SELECT is((SELECT conversation_uuid FROM public."RoadmapTasks" WHERE id = :'old_task'), :'old_task'::uuid,
  'the backfill links the old task to its conversation');
SELECT is((SELECT body FROM public."ConversationMessages" WHERE id = :'old_task_msg'), 'before the migration',
  'the backfill copies its message with the same id');
SELECT lives_ok($$SELECT public.conversations_backfill_from_backlog_chat()$$,
  'the backlog backfill can run twice');

-- A copy that differs from its original makes the backfill refuse.
UPDATE public."ConversationMessages" SET body = 'tampered' WHERE id = :'old_task_msg';
SELECT throws_like($$SELECT public.conversations_backfill_from_backlog_chat()$$,
  'conversations backfill: %', 'the backlog backfill raises when a copied message differs');

-- A hard-deleted task keeps its conversation.
DELETE FROM public."RoadmapTasks" WHERE id = :'task';
SELECT is((SELECT count(*)::int FROM public."Conversations" WHERE id = :'task'), 1,
  'a hard-deleted task keeps its conversation');

-- ═══ Part 6: ticket notices become system lines, read (20261218120000) ═══════════
RESET ROLE;
INSERT INTO public."RoadmapTasks" (title, is_backlog) VALUES ('CV notice ticket', true) RETURNING id AS ntask \gset
INSERT INTO public."ConversationSubscriptions" (conversation_uuid, user_uuid) VALUES (:'ntask', :'user_am'), (:'ntask', :'user_admin');
INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body)
VALUES (:'ntask', :'user_am', 'CV AM created a ticket.') RETURNING id AS n_created \gset
INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body)
VALUES (:'ntask', :'user_am', 'CV AM made changes to the ticket.') RETURNING id AS n_changed \gset
INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body)
VALUES (:'ntask', :'user_am', 'I made changes to the ticket. Please look') RETURNING id AS n_real \gset
-- An event chat's message with the same words is not a ticket notice.
INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body)
VALUES (:'ev_fresh', :'user_am', 'CV AM created a ticket.') RETURNING id AS n_event \gset

SELECT lives_ok($$SELECT public.conversations_backlog_notices_to_system()$$, 'the notice backfill runs');
SELECT ok((SELECT is_system FROM public."ConversationMessages" WHERE id = :'n_created'),
  'a "created a ticket." notice becomes a system line');
SELECT ok((SELECT is_system FROM public."ConversationMessages" WHERE id = :'n_changed'),
  'a "made changes to the ticket." notice becomes a system line');
SELECT ok(NOT (SELECT is_system FROM public."ConversationMessages" WHERE id = :'n_real'),
  'a real message that only contains the words stays a message');
SELECT ok(NOT (SELECT is_system FROM public."ConversationMessages" WHERE id = :'n_event'),
  'an event chat''s message is left alone');
SELECT is((SELECT count(*)::int FROM public."ConversationMessageReadReceipts"
           WHERE message_id IN (:'n_created', :'n_changed')), 4,
  'every notice is read by everyone in the chat');
SELECT is((SELECT count(*)::int FROM public."ConversationMessageReadReceipts" WHERE message_id = :'n_real'), 0,
  'a real message is not marked read');
SELECT lives_ok($$SELECT public.conversations_backlog_notices_to_system()$$, 'the notice backfill can run twice');

-- ═══ Part 7: emoji reactions (20261222120000) ═════════════════════════════════
RESET ROLE;
SELECT public.test_as('clerk_cv_dev');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessageReactions" (message_id, user_uuid, emoji) VALUES (%L, %L, %L)',
  :'n_real', :'user_dev', '👍')), 1, 'any account reacts to a message');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessageReactions" (message_id, user_uuid, emoji) VALUES (%L, %L, %L)',
  :'n_real', :'user_dev', '👨‍👩‍👧‍👦')), 1, 'the same person adds a second, multi-part emoji');
SELECT throws_ok(format(
  'INSERT INTO public."ConversationMessageReactions" (message_id, user_uuid, emoji) VALUES (%L, %L, %L)',
  :'n_real', :'user_dev', '👍'), '23505', NULL, 'one of each emoji per person and message');
SELECT throws_ok(format(
  'INSERT INTO public."ConversationMessageReactions" (message_id, user_uuid, emoji) VALUES (%L, %L, %L)',
  :'n_real', :'user_dev', ''), '23514', NULL, 'an empty emoji is refused');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessageReactions" (message_id, user_uuid, emoji) VALUES (%L, %L, %L)',
  :'n_real', :'user_am', '👍')), -1, 'nobody reacts in someone else''s name');

SELECT public.test_as('clerk_cv_admin');
SELECT is((SELECT count(*)::int FROM public."ConversationMessageReactions" WHERE message_id = :'n_real'), 2,
  'another account sees the reactions');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationMessageReactions" SET deleted_at = now() WHERE user_uuid = %L', :'user_dev')), 0,
  'an admin cannot take back someone else''s reaction');

SELECT public.test_as('clerk_cv_dev');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationMessageReactions" SET deleted_at = now() WHERE message_id = %L AND emoji = %L',
  :'n_real', '👍')), 1, 'you take back your own reaction');
SELECT is(public.test_rows(format(
  'UPDATE public."ConversationMessageReactions" SET deleted_at = NULL WHERE message_id = %L AND emoji = %L',
  :'n_real', '👍')), 1, 'and add it again on the same row');
SELECT is(public.test_rows(format(
  'DELETE FROM public."ConversationMessageReactions" WHERE message_id = %L', :'n_real')), 0,
  'nobody hard-deletes a reaction');

SELECT public.test_as('clerk_cv_gone');
SELECT is((SELECT count(*)::int FROM public."ConversationMessageReactions"), 0,
  'a deactivated user sees no reaction');
SELECT is(public.test_rows(format(
  'INSERT INTO public."ConversationMessageReactions" (message_id, user_uuid, emoji) VALUES (%L, %L, %L)',
  :'n_real', :'user_gone', '👍')), -1, 'a deactivated user cannot react');

-- A reaction shows the chat as unread to the message's author only.
RESET ROLE;
CREATE FUNCTION public.test_unread(p_conversation uuid, p_user uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER AS $$
  SELECT unread FROM public."ConversationSubscriptions"
  WHERE conversation_uuid = p_conversation AND user_uuid = p_user;
$$;
SELECT ok(public.test_unread(:'ntask', :'user_am'), 'a reaction marks the chat unread for the message''s author');
SELECT ok(NOT public.test_unread(:'ntask', :'user_admin'), 'and not for the others in the chat');

UPDATE public."ConversationSubscriptions" SET unread = false WHERE conversation_uuid = :'ntask';
SELECT public.test_as('clerk_cv_dev');
UPDATE public."ConversationMessageReactions" SET deleted_at = now() WHERE message_id = :'n_real' AND emoji = '👍';
SELECT ok(NOT public.test_unread(:'ntask', :'user_am'), 'taking a reaction back marks nothing unread');
UPDATE public."ConversationMessageReactions" SET deleted_at = NULL WHERE message_id = :'n_real' AND emoji = '👍';
SELECT ok(public.test_unread(:'ntask', :'user_am'), 'adding it again does');

RESET ROLE;
UPDATE public."ConversationSubscriptions" SET unread = false WHERE conversation_uuid = :'ntask';
SELECT public.test_as('clerk_cv_dev');
UPDATE public."ConversationMessageReactions" SET created_at = now(), deleted_at = NULL
WHERE message_id = :'n_real' AND emoji = '👍';
SELECT ok(NOT public.test_unread(:'ntask', :'user_am'), 'uploading the same reaction twice marks nothing unread');

RESET ROLE;
INSERT INTO public."ConversationMessageReactions" (message_id, user_uuid, emoji) VALUES (:'n_real', :'user_am', '😂');
SELECT ok(NOT public.test_unread(:'ntask', :'user_am'), 'your own reaction marks nothing unread');
DELETE FROM public."ConversationSubscriptions" WHERE conversation_uuid = :'ntask' AND user_uuid = :'user_am';
INSERT INTO public."ConversationMessageReactions" (message_id, user_uuid, emoji) VALUES (:'n_real', :'user_admin', '🎉');
SELECT is((SELECT count(*)::int FROM public."ConversationSubscriptions"
           WHERE conversation_uuid = :'ntask' AND user_uuid = :'user_am'), 0,
  'a reaction does not bring an author who left back into the chat');

-- ═══ Part 8: attachments (20261222130000) ════════════════════════════════════
RESET ROLE;
-- Storage refuses a plain SQL DELETE unless this is set; the policies still apply.
SELECT set_config('storage.allow_delete_query', 'true', true);
INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body)
VALUES (:'ntask', :'user_dev', '') RETURNING id AS n_files \gset
SELECT ok(NOT (SELECT public FROM storage.buckets WHERE id = 'conversation-attachments'), 'the bucket is private');

CREATE FUNCTION public.test_upload(p_owner text, p_name text) RETURNS int LANGUAGE sql AS $$
  SELECT public.test_rows(format(
    'INSERT INTO storage.objects (bucket_id, name) VALUES (''conversation-attachments'', %L)', p_owner || '/' || p_name));
$$;
CREATE FUNCTION public.test_attach(p_message uuid, p_user uuid, p_path text, p_size int DEFAULT 10) RETURNS int
LANGUAGE sql AS $$
  SELECT public.test_rows(format(
    'INSERT INTO public."ConversationMessageAttachments" (message_id, user_uuid, storage_path, file_name, size_bytes)
     VALUES (%L, %L, %L, ''a.png'', %s)', p_message, p_user, p_path, p_size));
$$;
CREATE FUNCTION public.test_remove_file(p_path text) RETURNS int LANGUAGE sql AS $$
  SELECT public.test_rows(format(
    'DELETE FROM storage.objects WHERE bucket_id = ''conversation-attachments'' AND name = %L', p_path));
$$;

SELECT public.test_as('clerk_cv_dev');
SELECT is(public.test_upload(:'user_dev', 'm/1/a.png'), 1, 'any account uploads into its own folder');
SELECT is(public.test_upload(:'user_dev', 'm/2/b.png'), 1, 'and a second file');
SELECT is(public.test_upload(:'user_am', 'm/3/c.png'), -1, 'but not into someone else''s');
SELECT is(public.test_attach(:'n_files', :'user_dev', :'user_dev' || '/m/1/a.png'), 1, 'you attach your file to your own message');
SELECT is(public.test_attach(:'n_real', :'user_dev', :'user_dev' || '/m/2/b.png'), -1, 'not to someone else''s message');
SELECT is(public.test_attach(:'n_files', :'user_am', :'user_am' || '/m/2/b.png'), -1, 'nor in someone else''s name');
SELECT is(public.test_attach(:'n_files', :'user_dev', :'user_am' || '/m/2/b.png'), -1, 'nor someone else''s file');
SELECT is(public.test_remove_file(:'user_dev' || '/m/1/a.png'), 0, 'a file that was sent cannot be removed');

SELECT public.test_as('clerk_cv_am');
SELECT is((SELECT count(*)::int FROM storage.objects WHERE bucket_id = 'conversation-attachments' AND name LIKE :'user_dev' || '/%'), 2,
  'another account reads the files');
SELECT is((SELECT count(*)::int FROM public."ConversationMessageAttachments" WHERE message_id = :'n_files'), 1,
  'and the message''s attachments');
SELECT is(public.test_remove_file(:'user_dev' || '/m/2/b.png'), 0, 'but removes nobody else''s file');

SELECT is(public.test_rows(
  $q$UPDATE storage.objects SET name = name || 'x' WHERE bucket_id = 'conversation-attachments'$q$), 0,
  'nobody replaces or renames a file');

SELECT public.test_as('clerk_cv_dev');
SELECT is(public.test_remove_file(:'user_dev' || '/m/2/b.png'), 1, 'you remove your own file while no message has it');
SELECT is(public.test_rows(format('DELETE FROM public."ConversationMessageAttachments" WHERE message_id = %L', :'n_files')), 0,
  'nobody hard-deletes an attachment');

SELECT public.test_as('clerk_cv_gone');
SELECT is((SELECT count(*)::int FROM storage.objects WHERE bucket_id = 'conversation-attachments')
        + (SELECT count(*)::int FROM public."ConversationMessageAttachments"), 0,
  'a deactivated user reads no file and no attachment');
RESET ROLE;

-- ═══ Part 9: GIFs (20261222140000) ═══════════════════════════════════════════
-- Every reader's browser loads the link, so it may only lead to KLIPY.
SELECT public.test_as('clerk_cv_dev');
CREATE FUNCTION pg_temp.send_gif(p_conversation uuid, p_user uuid, p_url text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public."ConversationMessages" (conversation_uuid, user_uuid, body, gif_url, gif_slug, gif_width, gif_height)
  VALUES (p_conversation, p_user, '', p_url, 'hi-1', 498, 280);
$$;
SELECT lives_ok(format('SELECT pg_temp.send_gif(%L, %L, %L)', :'ntask', :'user_dev', 'https://static.klipy.com/ii/a/b.webp'),
  'a message can be a GIF from KLIPY');
SELECT throws_ok(format('SELECT pg_temp.send_gif(%L, %L, %L)', :'ntask', :'user_dev', 'https://example.com/klipy.com/b.webp'),
  '23514', NULL, 'not one from another site');
SELECT throws_ok(format('SELECT pg_temp.send_gif(%L, %L, %L)', :'ntask', :'user_dev', 'https://evilklipy.com/b.webp'),
  '23514', NULL, 'nor from a name that only ends like it');
RESET ROLE;

-- ═══ Part 10: Notifications (20261222150000) ═════════════════════════════════
CREATE FUNCTION pg_temp.missed(p_message uuid) RETURNS int LANGUAGE sql AS $$
  SELECT count(*)::int FROM public.conversation_missed_messages() WHERE message_id = p_message;
$$;
INSERT INTO public."ConversationSubscriptions" (conversation_uuid, user_uuid)
  VALUES (:'ntask', :'user_dev'), (:'ntask', :'user_am') ON CONFLICT DO NOTHING;
UPDATE public."ConversationSubscriptions" SET notify = 'all' WHERE conversation_uuid = :'ntask';
SELECT gen_random_uuid() AS n_missed, gen_random_uuid() AS n_reply \gset
INSERT INTO public."ConversationMessages" (id, conversation_uuid, user_uuid, body, created_at)
  VALUES (:'n_missed', :'ntask', :'user_dev', 'hi', now() - interval '30 minutes');
INSERT INTO public."ConversationMessageMentions" (message_id, mentioned_user_uuid)
  VALUES (:'n_missed', :'user_am'), (:'n_missed', :'user_dev');
SELECT is(pg_temp.missed(:'n_missed'), 0, 'a mention is not missed before an hour');
UPDATE public."ConversationMessages" SET created_at = now() - interval '61 minutes' WHERE id = :'n_missed';
SELECT is(pg_temp.missed(:'n_missed'), 1, 'after an hour it is, for the person mentioned and not the writer');

UPDATE public."ConversationSubscriptions" SET notify = 'mute' WHERE conversation_uuid = :'ntask' AND user_uuid = :'user_am';
SELECT is(pg_temp.missed(:'n_missed'), 0, 'not in a muted chat');
UPDATE public."ConversationSubscriptions" SET notify = 'mentions' WHERE conversation_uuid = :'ntask' AND user_uuid = :'user_am';
SELECT is(pg_temp.missed(:'n_missed'), 1, 'but with mentions only');

INSERT INTO public."ConversationMessages" (id, conversation_uuid, user_uuid, body, reply_to_message_id, created_at)
  VALUES (:'n_reply', :'ntask', :'user_am', 'yes', :'n_missed', now() - interval '2 hours');
SELECT is(pg_temp.missed(:'n_reply'), 1, 'a reply counts for the person replied to');
INSERT INTO public."ConversationMessageReadReceipts" (message_id, user_uuid) VALUES (:'n_reply', :'user_dev');
SELECT is(pg_temp.missed(:'n_reply'), 0, 'not once it is read');

SELECT is((SELECT count(*)::int FROM public.claim_conversation_missed_messages() WHERE message_id = :'n_missed'), 1,
  'a run takes the missed mention');
SELECT is((SELECT count(*)::int FROM public.claim_conversation_missed_messages() WHERE message_id = :'n_missed'), 0,
  'and the next run does not');

SELECT public.test_as('clerk_cv_am');
SELECT throws_ok('SELECT * FROM public.claim_conversation_missed_messages()', '42501', NULL, 'users cannot run it');
SELECT is((SELECT count(*)::int FROM public."ConversationMissedEmails"), 0, 'nor see who was emailed');
SELECT is(public.test_rows(format(
  $q$UPDATE public."ConversationSubscriptions" SET notify = 'mute' WHERE conversation_uuid = %L AND user_uuid = %L$q$, :'ntask', :'user_dev')), 0,
  'nor change someone else''s setting');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
