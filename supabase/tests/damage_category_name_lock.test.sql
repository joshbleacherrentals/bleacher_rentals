-- ============================================================================
-- Tests for the name lock on DamageCategories: the name of a category that a damage report
-- (DamageReportCategories) or a repair line (MaintenanceLineItems) refers to cannot be changed.
-- Migration: 20261204130000_damage_category_name_lock.sql
-- Page:      Maintenance Settings, Damage Categories tab (it disables Edit for such a category;
--            this trigger is the database side of the same rule).
-- ============================================================================
-- Run against a local Supabase DB after migrations are applied:
--
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/damage_category_name_lock.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- What it pins down:
--   * a category nothing refers to can be renamed, and only its name is guarded;
--   * a category a damage report refers to, one a repair line refers to, and one only a deleted
--     repair line refers to cannot be renamed (SQLSTATE 23001 restrict_violation, a class the
--     PowerSync connector treats as fatal, so a stale client's upload is discarded, not retried);
--   * the lock starts the moment the first reference appears;
--   * an administrator and a maintainer, who may update the table, are refused too, and a rename
--     of an unused category still works for them;
--   * switching a used category off and on (is_active) stays possible, and an UPDATE that leaves
--     the name as it is is not blocked.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(1);

DO $$
DECLARE
  clerk_admin TEXT := 'clerk_dcl_admin';
  clerk_maint TEXT := 'clerk_dcl_maintainer';

  v_admin     UUID;
  v_maint     UUID;
  v_bleacher  UUID;
  v_report    UUID;
  v_event     UUID;
  c_free      UUID;
  c_report    UUID;
  c_line      UUID;
  c_deleted   UUID;
  c_later     UUID;
  c_rls       UUID;
  v_name      TEXT;
  v_msg       TEXT;
  v_hint      TEXT;
  v_n         INTEGER;
BEGIN
  RAISE NOTICE '--- DamageCategories name lock tests ---';

  -- ==========================================================================
  -- SETUP (as postgres, bypassing RLS)
  -- ==========================================================================
  INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
  VALUES ('DCL', 'Admin', 'dcl_admin@test.com', clerk_admin, true, false)
  RETURNING id INTO v_admin;

  INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
  VALUES ('DCL', 'Maintainer', 'dcl_maint@test.com', clerk_maint, false, false)
  RETURNING id INTO v_maint;
  INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (v_maint, true);

  INSERT INTO public."Bleachers" (bleacher_number, bleacher_rows, bleacher_seats)
  VALUES (32602, 5, 50) RETURNING id INTO v_bleacher;

  INSERT INTO public."DamageCategories" (name) VALUES ('DCL free')         RETURNING id INTO c_free;
  INSERT INTO public."DamageCategories" (name) VALUES ('DCL report')       RETURNING id INTO c_report;
  INSERT INTO public."DamageCategories" (name) VALUES ('DCL line')         RETURNING id INTO c_line;
  INSERT INTO public."DamageCategories" (name) VALUES ('DCL deleted line') RETURNING id INTO c_deleted;
  INSERT INTO public."DamageCategories" (name) VALUES ('DCL later')        RETURNING id INTO c_later;
  INSERT INTO public."DamageCategories" (name) VALUES ('DCL rls')          RETURNING id INTO c_rls;

  INSERT INTO public."DamageReports" (bleacher_uuid, created_by_user_uuid)
  VALUES (v_bleacher, v_admin) RETURNING id INTO v_report;
  INSERT INTO public."DamageReportCategories" (damage_report_uuid, damage_category_uuid)
  VALUES (v_report, c_report);

  INSERT INTO public."MaintenanceEvents" (event_start, event_end, cost_cents)
  VALUES (current_date, current_date, 0) RETURNING id INTO v_event;
  INSERT INTO public."MaintenanceLineItems"
    (maintenance_event_uuid, bleacher_uuid, damage_category_uuid, severity, labor_cents)
  VALUES (v_event, v_bleacher, c_line, 'minor', 100);
  INSERT INTO public."MaintenanceLineItems"
    (maintenance_event_uuid, bleacher_uuid, damage_category_uuid, severity, labor_cents, deleted)
  VALUES (v_event, v_bleacher, c_deleted, 'minor', 100, true);

  -- ==========================================================================
  -- T1: a category nothing refers to can be renamed, also by its case only
  -- ==========================================================================
  UPDATE public."DamageCategories" SET name = 'DCL free renamed' WHERE id = c_free;
  SELECT name INTO v_name FROM public."DamageCategories" WHERE id = c_free;
  ASSERT v_name = 'DCL free renamed', format('T1a an unused category is renamed: got %s', v_name);
  UPDATE public."DamageCategories" SET name = 'DCL FREE RENAMED' WHERE id = c_free;
  SELECT name INTO v_name FROM public."DamageCategories" WHERE id = c_free;
  ASSERT v_name = 'DCL FREE RENAMED', format('T1b a case-only rename of an unused category: got %s', v_name);
  RAISE NOTICE 'TEST 1 (an unused category can be renamed) ✓';

  -- ==========================================================================
  -- T2: a category a damage report refers to cannot be renamed
  -- ==========================================================================
  BEGIN
    UPDATE public."DamageCategories" SET name = 'DCL report renamed' WHERE id = c_report;
    ASSERT false, 'T2 renaming a category used by a damage report should have been refused';
  EXCEPTION WHEN restrict_violation THEN
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT, v_hint = PG_EXCEPTION_HINT;
    ASSERT v_msg ~ 'cannot be changed', format('T2a message: got %s', v_msg);
    ASSERT v_msg ~ 'DCL report', format('T2b the message names the category: got %s', v_msg);
    ASSERT v_hint ~ 'is_active', format('T2c the hint points to switching it off: got %s', v_hint);
  END;
  SELECT name INTO v_name FROM public."DamageCategories" WHERE id = c_report;
  ASSERT v_name = 'DCL report', format('T2d the name is unchanged: got %s', v_name);
  RAISE NOTICE 'TEST 2 (a category used by a damage report is locked) ✓';

  -- ==========================================================================
  -- T3: a category a repair line refers to cannot be renamed
  -- ==========================================================================
  BEGIN
    UPDATE public."DamageCategories" SET name = 'DCL line renamed' WHERE id = c_line;
    ASSERT false, 'T3 renaming a category used by a repair line should have been refused';
  EXCEPTION WHEN restrict_violation THEN
    NULL;
  END;
  SELECT name INTO v_name FROM public."DamageCategories" WHERE id = c_line;
  ASSERT v_name = 'DCL line', format('T3 the name is unchanged: got %s', v_name);
  RAISE NOTICE 'TEST 3 (a category used by a repair line is locked) ✓';

  -- ==========================================================================
  -- T4: a deleted repair line still refers to the category, so it stays locked
  -- ==========================================================================
  BEGIN
    UPDATE public."DamageCategories" SET name = 'DCL deleted line renamed' WHERE id = c_deleted;
    ASSERT false, 'T4 renaming a category used only by a deleted repair line should have been refused';
  EXCEPTION WHEN restrict_violation THEN
    NULL;
  END;
  RAISE NOTICE 'TEST 4 (a deleted repair line still locks the name) ✓';

  -- ==========================================================================
  -- T5: the lock starts with the first reference
  -- ==========================================================================
  UPDATE public."DamageCategories" SET name = 'DCL later 1' WHERE id = c_later;
  INSERT INTO public."MaintenanceLineItems"
    (maintenance_event_uuid, bleacher_uuid, damage_category_uuid, severity, labor_cents)
  VALUES (v_event, v_bleacher, c_later, 'minor', 100);
  BEGIN
    UPDATE public."DamageCategories" SET name = 'DCL later 2' WHERE id = c_later;
    ASSERT false, 'T5 renaming a category right after its first use should have been refused';
  EXCEPTION WHEN restrict_violation THEN
    NULL;
  END;
  SELECT name INTO v_name FROM public."DamageCategories" WHERE id = c_later;
  ASSERT v_name = 'DCL later 1', format('T5 the name from before the first use stays: got %s', v_name);
  RAISE NOTICE 'TEST 5 (the lock starts with the first reference) ✓';

  -- ==========================================================================
  -- T6: only the name is guarded
  -- ==========================================================================
  UPDATE public."DamageCategories" SET is_active = false WHERE id = c_report;
  UPDATE public."DamageCategories" SET is_active = true  WHERE id = c_report;
  SELECT count(*) INTO v_n FROM public."DamageCategories" WHERE id = c_report AND is_active;
  ASSERT v_n = 1, 'T6a a used category can be switched off and on';

  UPDATE public."DamageCategories" SET name = name WHERE id = c_report;
  UPDATE public."DamageCategories" SET name = 'DCL report', is_active = true WHERE id = c_report;
  RAISE NOTICE 'TEST 6 (is_active is free, an unchanged name is not blocked) ✓';

  -- ==========================================================================
  -- T7: the roles that may update the table are refused too
  -- ==========================================================================
  SET LOCAL ROLE authenticated;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', clerk_admin)::text, true);
  UPDATE public."DamageCategories" SET name = 'DCL rls by admin' WHERE id = c_rls;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  ASSERT v_n = 1, format('T7a an administrator renames an unused category: %s rows', v_n);
  BEGIN
    UPDATE public."DamageCategories" SET name = 'DCL report by admin' WHERE id = c_report;
    ASSERT false, 'T7b an administrator renaming a used category should have been refused';
  EXCEPTION WHEN restrict_violation THEN
    NULL;
  END;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', clerk_maint)::text, true);
  UPDATE public."DamageCategories" SET name = 'DCL rls by maintainer' WHERE id = c_rls;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  ASSERT v_n = 1, format('T7c a maintainer renames an unused category: %s rows', v_n);
  BEGIN
    UPDATE public."DamageCategories" SET name = 'DCL line by maintainer' WHERE id = c_line;
    ASSERT false, 'T7d a maintainer renaming a used category should have been refused';
  EXCEPTION WHEN restrict_violation THEN
    NULL;
  END;
  UPDATE public."DamageCategories" SET is_active = false WHERE id = c_line;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  ASSERT v_n = 1, format('T7e a maintainer switches a used category off: %s rows', v_n);

  RESET ROLE;
  SELECT name INTO v_name FROM public."DamageCategories" WHERE id = c_line;
  ASSERT v_name = 'DCL line', format('T7f the used category keeps its name: got %s', v_name);
  RAISE NOTICE 'TEST 7 (admin and maintainer are refused for a used category only) ✓';

  RAISE NOTICE '--- all DamageCategories name lock tests passed ---';
END;
$$;

SELECT ok(true, 'all assertions passed');
SELECT * FROM finish();

ROLLBACK;
