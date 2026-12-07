-- ============================================================================
-- Tests for the parts inventory tables: PartCategories and PartsInventory.
-- Migration: 20261207140000_parts_inventory_tables.sql
-- Spec:      docs/specs/parts-inventory-tables.md (sections 4 and 10)
-- ============================================================================
-- Run against a local Supabase DB after migrations are applied:
--
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/parts_inventory.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- What it pins down:
--   * T1  both tables exist with the columns, types and nullability of the spec, and
--         PartsInventory has no column for a total (D1);
--   * T2  a row made with only the required fields starts with currency USD and deleted false;
--         a category starts active;
--   * T3  refused: a negative quantity or unit cost, a currency other than USD or CAD, an empty or
--         padded category name, a category name that exists in another case, a missing zone,
--         category or quantity, an unknown zone, category or driver;
--   * T4  allowed: no driver, no description, no unit cost, unit cost 0, quantity 0, and two
--         identical rows (D9);
--   * T5  a category, a zone or a driver that a row points to cannot be deleted;
--   * T6  the rights of admin, account_manager, viewer, maintainer, developer, accountant and a
--         driver: select, insert and update on both tables only for admin and maintainer;
--   * T7  nobody deletes a row of either table;
--   * T8  admin and maintainer set deleted to true and back, and switch a category off and on;
--         the other roles change nothing.
-- The names below start with "PIN" so they cannot meet a row of the app.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(1);

DO $$
DECLARE
  r_names  TEXT[] := ARRAY['admin','account_manager','viewer','maintainer','developer','accountant','driver'];
  r_cat    UUID[] := ARRAY[]::UUID[];
  r_part   UUID[] := ARRAY[]::UUID[];

  -- Expected outcomes per role, in the order of r_names (1 = allowed / sees rows).
  x_allowed INT[] := ARRAY[1,0,0,1,0,0,0];

  v_uid      UUID;
  v_driver   UUID;
  v_zone     UUID;
  v_cat      UUID;
  v_part     UUID;
  v_name     TEXT;
  v_n        INTEGER;
  v_ok       BOOLEAN;
  v_cols     TEXT;
  i          INTEGER;
BEGIN
  RAISE NOTICE '--- Parts inventory tables tests ---';

  -- ==========================================================================
  -- SETUP (as postgres, bypassing RLS)
  -- ==========================================================================
  FOR i IN 1..array_length(r_names, 1) LOOP
    v_name := r_names[i];
    INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
    VALUES ('PIN', v_name, 'pin_' || v_name || '@test.com', 'clerk_pin_' || v_name,
            v_name = 'admin', v_name = 'viewer')
    RETURNING id INTO v_uid;

    IF v_name = 'account_manager' THEN
      INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (v_uid, true);
    ELSIF v_name = 'maintainer' THEN
      INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (v_uid, true);
    ELSIF v_name = 'developer' THEN
      INSERT INTO public."Developers" (user_uuid, is_active) VALUES (v_uid, true);
    ELSIF v_name = 'accountant' THEN
      INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (v_uid, true);
    ELSIF v_name = 'driver' THEN
      INSERT INTO public."Drivers" (user_uuid, is_active) VALUES (v_uid, true)
      RETURNING id INTO v_driver;
    END IF;
  END LOOP;

  INSERT INTO public."Zones" (display_name) VALUES ('PIN Zone 2') RETURNING id INTO v_zone;

  -- ==========================================================================
  -- DATA TESTS (as postgres)
  -- ==========================================================================

  -- T1: both tables exist with the expected columns; PartsInventory has no total column
  ASSERT to_regclass('public."PartCategories"') IS NOT NULL, 'T1 the table PartCategories exists';
  ASSERT to_regclass('public."PartsInventory"') IS NOT NULL, 'T1 the table PartsInventory exists';

  SELECT string_agg(column_name || ':' || data_type || ':' || is_nullable, ',' ORDER BY column_name)
    INTO v_cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'PartCategories';
  ASSERT v_cols = 'created_at:timestamp with time zone:NO,id:uuid:NO,is_active:boolean:NO,name:text:NO',
         format('T1 PartCategories columns: %s', v_cols);

  SELECT string_agg(column_name || ':' || data_type || ':' || is_nullable, ',' ORDER BY column_name)
    INTO v_cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'PartsInventory';
  ASSERT v_cols = 'created_at:timestamp with time zone:NO,currency:USER-DEFINED:NO,deleted:boolean:NO,'
                  'driver_uuid:uuid:YES,id:uuid:NO,notes:text:YES,part_category_uuid:uuid:NO,'
                  'part_description:text:YES,quantity:integer:NO,unit_cost_cents:integer:YES,'
                  'zone_uuid:uuid:NO',
         format('T1 PartsInventory columns: %s', v_cols);
  ASSERT NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_schema = 'public' AND table_name = 'PartsInventory'
                        AND column_name ILIKE '%total%'),
         'T1 PartsInventory has no total column (D1)';
  ASSERT (SELECT udt_name FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'PartsInventory'
             AND column_name = 'currency') = 'currency',
         'T1 PartsInventory.currency is the type public.currency';
  RAISE NOTICE 'TEST 1 (both tables exist with the expected columns, no total column) ✓';

  -- T2: starting values
  INSERT INTO public."PartCategories" (name) VALUES ('PIN Jacks') RETURNING id INTO v_cat;
  ASSERT (SELECT is_active FROM public."PartCategories" WHERE id = v_cat) = true,
         'T2a a category starts active';
  ASSERT (SELECT created_at FROM public."PartCategories" WHERE id = v_cat) IS NOT NULL,
         'T2b a category has a created_at';
  INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity)
  VALUES (v_zone, v_cat, 2) RETURNING id INTO v_part;
  ASSERT (SELECT currency::text FROM public."PartsInventory" WHERE id = v_part) = 'USD',
         'T2c a part row starts in USD';
  ASSERT (SELECT deleted FROM public."PartsInventory" WHERE id = v_part) = false,
         'T2d a part row starts not deleted';
  ASSERT (SELECT driver_uuid IS NULL AND part_description IS NULL AND unit_cost_cents IS NULL
                 AND notes IS NULL
            FROM public."PartsInventory" WHERE id = v_part),
         'T2e the optional fields start empty';
  RAISE NOTICE 'TEST 2 (a category starts active, a part row starts in USD and not deleted) ✓';

  -- T3: what the database refuses
  BEGIN
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity)
    VALUES (v_zone, v_cat, -1);
    ASSERT false, 'T3a a negative quantity should have been refused';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity, unit_cost_cents)
    VALUES (v_zone, v_cat, 1, -1);
    ASSERT false, 'T3b a negative unit cost should have been refused';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity, currency)
    VALUES (v_zone, v_cat, 1, 'EUR');
    ASSERT false, 'T3c a currency other than USD or CAD should have been refused';
  EXCEPTION WHEN invalid_text_representation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartCategories" (name) VALUES ('');
    ASSERT false, 'T3d an empty category name should have been refused';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartCategories" (name) VALUES (' PIN leading');
    ASSERT false, 'T3e a category name with a leading space should have been refused';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartCategories" (name) VALUES ('PIN trailing ');
    ASSERT false, 'T3f a category name with a trailing space should have been refused';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartCategories" (name) VALUES ('pin jacks');
    ASSERT false, 'T3g "pin jacks" after "PIN Jacks" should have been refused';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartCategories" (name) VALUES ('PIN Jacks');
    ASSERT false, 'T3h the same category name twice should have been refused';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity)
    VALUES (NULL, v_cat, 1);
    ASSERT false, 'T3i a missing zone should have been refused';
  EXCEPTION WHEN not_null_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity)
    VALUES (v_zone, NULL, 1);
    ASSERT false, 'T3j a missing category should have been refused';
  EXCEPTION WHEN not_null_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity)
    VALUES (v_zone, v_cat, NULL);
    ASSERT false, 'T3k a missing quantity should have been refused';
  EXCEPTION WHEN not_null_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity)
    VALUES (gen_random_uuid(), v_cat, 1);
    ASSERT false, 'T3l an unknown zone should have been refused';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity)
    VALUES (v_zone, gen_random_uuid(), 1);
    ASSERT false, 'T3m an unknown category should have been refused';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity, driver_uuid)
    VALUES (v_zone, v_cat, 1, gen_random_uuid());
    ASSERT false, 'T3n an unknown driver should have been refused';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  RAISE NOTICE 'TEST 3 (negative amounts, bad currency, bad names, missing and unknown links) ✓';

  -- T4: what is allowed
  INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity)
  VALUES (v_zone, v_cat, 0);                                   -- quantity 0
  INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity, unit_cost_cents)
  VALUES (v_zone, v_cat, 1, 0);                                -- unit cost 0
  INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity, unit_cost_cents,
                                       currency, driver_uuid, part_description, notes)
  VALUES (v_zone, v_cat, 2, 13460, 'CAD', v_driver, 'PIN Amazon Drill Ready Jacks',
          'Sent x2 amazon jacks to test on unit 27');          -- everything filled
  INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity, driver_uuid,
                                       part_description)
  VALUES (v_zone, v_cat, 1, v_driver, 'PIN twin');
  INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity, driver_uuid,
                                       part_description)
  VALUES (v_zone, v_cat, 1, v_driver, 'PIN twin');              -- an identical row (D9)
  ASSERT (SELECT count(*) FROM public."PartsInventory"
           WHERE part_description = 'PIN twin' AND driver_uuid = v_driver) = 2,
         'T4a two identical rows are allowed (D9)';
  ASSERT (SELECT count(*) FROM public."PartsInventory" WHERE driver_uuid IS NULL) >= 3,
         'T4b a row with no driver is allowed (D3)';
  ASSERT (SELECT unit_cost_cents FROM public."PartsInventory"
           WHERE part_description = 'PIN Amazon Drill Ready Jacks') = 13460,
         'T4c the unit cost is stored as cents';
  RAISE NOTICE 'TEST 4 (no driver, quantity 0, unit cost 0, identical rows) ✓';

  -- T5: a category, a zone or a driver that a row points to cannot be deleted
  BEGIN
    DELETE FROM public."PartCategories" WHERE id = v_cat;
    ASSERT false, 'T5a a category that a row points to should not be deletable';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    DELETE FROM public."Zones" WHERE id = v_zone;
    ASSERT false, 'T5b a zone that a row points to should not be deletable';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    DELETE FROM public."Drivers" WHERE id = v_driver;
    ASSERT false, 'T5c a driver that a row points to should not be deletable';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  RAISE NOTICE 'TEST 5 (a category, zone or driver in use stays) ✓';

  -- ==========================================================================
  -- RIGHTS (as authenticated, one role at a time)
  -- ==========================================================================
  -- A category and a part row each role will try to change or delete: made as postgres.
  FOR i IN 1..array_length(r_names, 1) LOOP
    INSERT INTO public."PartCategories" (name) VALUES ('PIN rights ' || r_names[i])
    RETURNING id INTO v_uid;
    r_cat := r_cat || v_uid;
    INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity,
                                         part_description)
    VALUES (v_zone, v_cat, 5, 'PIN rights ' || r_names[i])
    RETURNING id INTO v_uid;
    r_part := r_part || v_uid;
  END LOOP;

  FOR i IN 1..array_length(r_names, 1) LOOP
    v_name := r_names[i];
    SET LOCAL ROLE authenticated;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', 'clerk_pin_' || v_name)::text, true);

    -- T6: select, insert and update, on both tables
    SELECT count(*) INTO v_n FROM public."PartCategories";
    ASSERT (v_n > 0) = (x_allowed[i] = 1), format('T6 %s read PartCategories: got %s rows', v_name, v_n);
    SELECT count(*) INTO v_n FROM public."PartsInventory";
    ASSERT (v_n > 0) = (x_allowed[i] = 1), format('T6 %s read PartsInventory: got %s rows', v_name, v_n);

    BEGIN
      INSERT INTO public."PartCategories" (name) VALUES ('PIN added by ' || v_name);
      v_ok := true;
    EXCEPTION WHEN insufficient_privilege THEN v_ok := false;
    END;
    ASSERT v_ok = (x_allowed[i] = 1), format('T6 %s insert PartCategories: got %s', v_name, v_ok);

    BEGIN
      INSERT INTO public."PartsInventory" (zone_uuid, part_category_uuid, quantity)
      VALUES (v_zone, v_cat, 1);
      v_ok := true;
    EXCEPTION WHEN insufficient_privilege THEN v_ok := false;
    END;
    ASSERT v_ok = (x_allowed[i] = 1), format('T6 %s insert PartsInventory: got %s', v_name, v_ok);

    UPDATE public."PartCategories" SET name = 'PIN renamed by ' || v_name WHERE id = r_cat[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = x_allowed[i], format('T6 %s update PartCategories: got %s rows', v_name, v_n);

    UPDATE public."PartsInventory" SET quantity = 6 WHERE id = r_part[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = x_allowed[i], format('T6 %s update PartsInventory: got %s rows', v_name, v_n);

    -- T8: deleted true and back, a category off and on
    UPDATE public."PartsInventory" SET deleted = true WHERE id = r_part[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = x_allowed[i], format('T8 %s set deleted on PartsInventory: got %s rows', v_name, v_n);
    UPDATE public."PartsInventory" SET deleted = false WHERE id = r_part[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = x_allowed[i], format('T8 %s clear deleted on PartsInventory: got %s rows', v_name, v_n);
    UPDATE public."PartCategories" SET is_active = false WHERE id = r_cat[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = x_allowed[i], format('T8 %s switch a category off: got %s rows', v_name, v_n);
    UPDATE public."PartCategories" SET is_active = true WHERE id = r_cat[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = x_allowed[i], format('T8 %s switch a category on: got %s rows', v_name, v_n);

    -- T7: nobody deletes
    DELETE FROM public."PartsInventory" WHERE id = r_part[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, format('T7 %s delete PartsInventory: nobody may, got %s rows', v_name, v_n);
    DELETE FROM public."PartCategories" WHERE id = r_cat[i];
    GET DIAGNOSTICS v_n = ROW_COUNT;
    ASSERT v_n = 0, format('T7 %s delete PartCategories: nobody may, got %s rows', v_name, v_n);

    RESET ROLE;
  END LOOP;
  RAISE NOTICE 'TEST 6, 7 and 8 (rights of the seven roles on both tables) ✓';

  RAISE NOTICE '--- all Parts inventory tables tests passed ---';
END;
$$;

SELECT ok(true, 'all assertions passed');
SELECT * FROM finish();

ROLLBACK;
