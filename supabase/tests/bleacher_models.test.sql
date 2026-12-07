-- ============================================================================
-- Tests for the list of bleacher models and the link from a bleacher to its model.
-- Migration: 20261207130000_bleacher_models_and_asset_value.sql
-- Spec:      docs/specs/bleacher-models-and-asset-value.md (sections 4 and 10)
-- ============================================================================
-- Run against a local Supabase DB after migrations are applied:
--
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/bleacher_models.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- What it pins down:
--   * the table exists, Bleachers.model_number is gone and Bleachers.model_uuid is a foreign key
--     to it;
--   * the key of a name (lower case, no space, no hyphen) is unique: "tsp 15 - 450" is refused
--     after "TSP15-450", "BR-7-100" after "BR7-100", and "SPEEDY 45" is a different model from
--     "Speedy4510";
--   * a name must not be empty or start or end with a space;
--   * a bleacher can point to a model, and a model that is in use cannot be deleted;
--   * the rights of admin, account_manager, viewer, maintainer, developer, accountant and a
--     driver: select for the first four, insert for admin and maintainer, nobody updates or
--     deletes.
-- The one-time import of the migration is checked by a dry run in a rolled-back transaction, not
-- here: after the migration there is no row left for it to change.
-- The names below start with "MDL" so they cannot meet a model the import has already made.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(1);

DO $$
DECLARE
  r_names  TEXT[] := ARRAY['admin','account_manager','viewer','maintainer','developer','accountant','driver'];
  r_user   UUID[] := ARRAY[]::UUID[];
  r_model  UUID[] := ARRAY[]::UUID[];

  -- Expected outcomes per role, in the order of r_names (1 = allowed / sees rows).
  x_read   INT[] := ARRAY[1,1,1,1,0,0,0];
  x_insert INT[] := ARRAY[1,0,0,1,0,0,0];

  v_uid      UUID;
  v_name     TEXT;
  v_bleacher UUID;
  v_model    UUID;
  v_n        INTEGER;
  v_ok       BOOLEAN;
  i          INTEGER;
BEGIN
  RAISE NOTICE '--- Bleacher models tests ---';

  -- ==========================================================================
  -- SETUP (as postgres, bypassing RLS)
  -- ==========================================================================
  FOR i IN 1..array_length(r_names, 1) LOOP
    v_name := r_names[i];
    INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
    VALUES ('MDL', v_name, 'mdl_' || v_name || '@test.com', 'clerk_mdl_' || v_name,
            v_name = 'admin', v_name = 'viewer')
    RETURNING id INTO v_uid;
    r_user := r_user || v_uid;

    IF v_name = 'account_manager' THEN
      INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (v_uid, true);
    ELSIF v_name = 'maintainer' THEN
      INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (v_uid, true);
    ELSIF v_name = 'developer' THEN
      INSERT INTO public."Developers" (user_uuid, is_active) VALUES (v_uid, true);
    ELSIF v_name = 'accountant' THEN
      INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (v_uid, true);
    ELSIF v_name = 'driver' THEN
      INSERT INTO public."Drivers" (user_uuid, is_active) VALUES (v_uid, true);
    END IF;
  END LOOP;

  INSERT INTO public."Bleachers" (bleacher_number, bleacher_rows, bleacher_seats)
  VALUES (31901, 5, 50) RETURNING id INTO v_bleacher;

  -- ==========================================================================
  -- DATA TESTS (as postgres)
  -- ==========================================================================

  -- T1: the table exists, model_number is gone, model_uuid is a foreign key to the table
  ASSERT to_regclass('public."BleacherModels"') IS NOT NULL, 'T1 the table BleacherModels exists';
  ASSERT NOT EXISTS (SELECT 1 FROM information_schema.columns
                       WHERE table_schema = 'public' AND table_name = 'Bleachers'
                         AND column_name = 'model_number'),
         'T1 Bleachers.model_number is gone';
  ASSERT (SELECT data_type FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'Bleachers'
              AND column_name = 'model_uuid') = 'uuid',
         'T1 Bleachers.model_uuid is a uuid';
  ASSERT EXISTS (SELECT 1 FROM pg_constraint
                   WHERE conrelid = 'public."Bleachers"'::regclass
                     AND confrelid = 'public."BleacherModels"'::regclass
                     AND contype = 'f'),
         'T1 Bleachers.model_uuid is a foreign key to BleacherModels';
  RAISE NOTICE 'TEST 1 (table exists, model_number gone, model_uuid is a foreign key) ✓';

  -- T2: the key of a name is unique
  INSERT INTO public."BleacherModels" (name) VALUES ('MDL-TSP15-450') RETURNING id INTO v_model;
  BEGIN
    INSERT INTO public."BleacherModels" (name) VALUES ('mdl tsp 15 - 450');
    ASSERT false, 'T2a a name that differs only by case, spaces and hyphens should have been refused';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  BEGIN
    INSERT INTO public."BleacherModels" (name) VALUES ('MDL-TSP15-450');
    ASSERT false, 'T2b the same name twice should have been refused';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  INSERT INTO public."BleacherModels" (name) VALUES ('MDL-BR7-100');
  BEGIN
    INSERT INTO public."BleacherModels" (name) VALUES ('MDL-BR-7-100');
    ASSERT false, 'T2c "MDL-BR-7-100" after "MDL-BR7-100" should have been refused';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  INSERT INTO public."BleacherModels" (name) VALUES ('MDL SPEEDY 45'), ('MDL Speedy4510');
  ASSERT (SELECT count(*) FROM public."BleacherModels" WHERE name LIKE 'MDL%') = 4,
         'T2d four models of the test exist: SPEEDY 45 and Speedy4510 are different models';
  RAISE NOTICE 'TEST 2 (the key ignores case, spaces and hyphens and is unique) ✓';

  -- T3: a name is not empty and has no space at either end; inner spaces are allowed
  BEGIN
    INSERT INTO public."BleacherModels" (name) VALUES ('');
    ASSERT false, 'T3a an empty name should have been refused';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  BEGIN
    INSERT INTO public."BleacherModels" (name) VALUES (' MDL leading');
    ASSERT false, 'T3b a name with a leading space should have been refused';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  BEGIN
    INSERT INTO public."BleacherModels" (name) VALUES ('MDL trailing ');
    ASSERT false, 'T3c a name with a trailing space should have been refused';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  INSERT INTO public."BleacherModels" (name) VALUES ('MDL 7 row, 120 seats');
  RAISE NOTICE 'TEST 3 (a name is not empty and not padded) ✓';

  -- T4: a bleacher can point to a model, and a model in use cannot be deleted
  UPDATE public."Bleachers" SET model_uuid = v_model WHERE id = v_bleacher;
  ASSERT (SELECT model_uuid FROM public."Bleachers" WHERE id = v_bleacher) = v_model,
         'T4a the bleacher points to the model';
  BEGIN
    DELETE FROM public."BleacherModels" WHERE id = v_model;
    ASSERT false, 'T4b a model that a bleacher points to should not be deletable';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
  BEGIN
    UPDATE public."Bleachers" SET model_uuid = gen_random_uuid() WHERE id = v_bleacher;
    ASSERT false, 'T4c a bleacher cannot point to a model that does not exist';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
  RAISE NOTICE 'TEST 4 (a bleacher points to a model; a used model stays) ✓';

  -- ==========================================================================
  -- RIGHTS (as authenticated, one role at a time)
  -- ==========================================================================
  -- A model each role will try to change or delete: one per role, made as postgres.
  FOR i IN 1..array_length(r_names, 1) LOOP
    INSERT INTO public."BleacherModels" (name) VALUES ('MDL rights ' || r_names[i])
    RETURNING id INTO v_uid;
    r_model := r_model || v_uid;
  END LOOP;

  FOR i IN 1..array_length(r_names, 1) LOOP
    v_name := r_names[i];
    SET LOCAL ROLE authenticated;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', 'clerk_mdl_' || v_name)::text, true);

    SELECT count(*) INTO v_n FROM public."BleacherModels";
    ASSERT (v_n > 0) = (x_read[i] = 1), format('R %s read BleacherModels: got %s rows', v_name, v_n);

    BEGIN
      INSERT INTO public."BleacherModels" (name) VALUES ('MDL added by ' || v_name);
      v_ok := true;
    EXCEPTION WHEN insufficient_privilege THEN v_ok := false;
    END;
    ASSERT v_ok = (x_insert[i] = 1), format('R %s insert BleacherModels: got %s', v_name, v_ok);

    UPDATE public."BleacherModels" SET name = 'MDL renamed by ' || v_name WHERE id = r_model[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, format('R %s update BleacherModels: nobody may, got %s rows', v_name, v_n);

    DELETE FROM public."BleacherModels" WHERE id = r_model[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, format('R %s delete BleacherModels: nobody may, got %s rows', v_name, v_n);

    RESET ROLE;
  END LOOP;
  RAISE NOTICE 'TEST 5 (rights of the seven roles on BleacherModels) ✓';

  RAISE NOTICE '--- all Bleacher models tests passed ---';
END;
$$;

SELECT ok(true, 'all assertions passed');
SELECT * FROM finish();

ROLLBACK;
