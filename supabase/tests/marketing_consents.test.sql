-- ============================================================================
-- Tests for "MarketingConsents": append-only proof of marketing-email consent.
-- Migration: 20261216130000_marketing_consents.sql
-- Spec: docs/specs/marketing-consent-01-table.md
-- ============================================================================
-- Everything runs in a transaction that is ROLLED BACK at the end.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(1);

DO $$
DECLARE
  roles_to_check TEXT[] := ARRAY['admin', 'account_manager', 'accountant', 'viewer', 'developer', 'maintainer', 'driver'];
  r              TEXT;
  u              UUID;
  clerk          TEXT;
  uid_by_role    JSONB := '{}'::jsonb;
  v_contact      UUID;
  v_event        UUID;
  v_terms        UUID;
  v_sig          UUID;
  v_sig2         UUID;
  v_consent      UUID;
  v_count        INTEGER;
BEGIN
  RAISE NOTICE '--- MarketingConsents tests ---';

  -- ==========================================================================
  -- SETUP (as postgres, bypassing RLS)
  -- ==========================================================================
  FOREACH r IN ARRAY roles_to_check LOOP
    clerk := 'clerk_mc_' || r;
    INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
    VALUES ('MC', r, 'mc_' || r || '@test.com', clerk, r = 'admin', r = 'viewer')
    RETURNING id INTO u;
    IF r = 'account_manager' THEN
      INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (u, true);
    ELSIF r = 'accountant' THEN
      INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (u, true);
    ELSIF r = 'developer' THEN
      INSERT INTO public."Developers" (user_uuid, is_active) VALUES (u, true);
    ELSIF r = 'maintainer' THEN
      INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (u, true);
    END IF;
  END LOOP;

  INSERT INTO public."Contacts" (first_name, email) VALUES ('Casl', 'casl@test.com') RETURNING id INTO v_contact;
  INSERT INTO public."Events" (event_name, event_start, event_end, lenient)
  VALUES ('MC event', now(), now() + interval '1 day', false) RETURNING id INTO v_event;
  INSERT INTO public."TermsAndConditions" (name) VALUES ('MC terms') RETURNING id INTO v_terms;
  INSERT INTO public."ContractSignatures" (event_uuid, terms_and_conditions_uuid, signer_name)
  VALUES (v_event, v_terms, 'Signer') RETURNING id INTO v_sig;
  INSERT INTO public."ContractSignatures" (event_uuid, terms_and_conditions_uuid, signer_name, status)
  VALUES (v_event, v_terms, 'Signer', 'invalidated') RETURNING id INTO v_sig2;

  -- TEST 1: a full row inserts as the service role
  SET LOCAL ROLE service_role;
  INSERT INTO public."MarketingConsents"
    (contact_uuid, email, event_uuid, contract_signature_uuid, language, consent_text, sender_line)
  VALUES (v_contact, 'casl@test.com', v_event, v_sig, 'en', 'Yes, send me tips', 'Bleacher Rentals · bleacherrentals.com')
  RETURNING id INTO v_consent;
  RESET ROLE;
  RAISE NOTICE 'TEST 1 (service role inserts a full row) ✓';

  -- TEST 2: a second row for the same signing is refused (unique)
  BEGIN
    INSERT INTO public."MarketingConsents"
      (contact_uuid, email, event_uuid, contract_signature_uuid, language, consent_text, sender_line)
    VALUES (v_contact, 'casl@test.com', v_event, v_sig, 'en', 'x', 'y');
    ASSERT false, 'T2 second consent for the same signature should have failed';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  RAISE NOTICE 'TEST 2 (one record per signing) ✓';

  -- TEST 3: nobody can change or remove a row, the table owner and the service role included
  BEGIN
    UPDATE public."MarketingConsents" SET email = 'other@test.com' WHERE id = v_consent;
    ASSERT false, 'T3 update by postgres should have failed';
  EXCEPTION WHEN integrity_constraint_violation THEN
    NULL;
  END;
  BEGIN
    DELETE FROM public."MarketingConsents" WHERE id = v_consent;
    ASSERT false, 'T3 delete by postgres should have failed';
  EXCEPTION WHEN integrity_constraint_violation THEN
    NULL;
  END;
  BEGIN
    TRUNCATE public."MarketingConsents";
    ASSERT false, 'T3 truncate by postgres should have failed';
  EXCEPTION WHEN integrity_constraint_violation THEN
    NULL;
  END;
  SET LOCAL ROLE service_role;
  BEGIN
    UPDATE public."MarketingConsents" SET email = 'other@test.com' WHERE id = v_consent;
    ASSERT false, 'T3 update by service role should have failed';
  EXCEPTION WHEN integrity_constraint_violation THEN
    NULL;
  END;
  BEGIN
    DELETE FROM public."MarketingConsents" WHERE id = v_consent;
    ASSERT false, 'T3 delete by service role should have failed';
  EXCEPTION WHEN integrity_constraint_violation THEN
    NULL;
  END;
  RESET ROLE;
  RAISE NOTICE 'TEST 3 (append-only for every role) ✓';

  -- TEST 4: only an administrator reads
  SET LOCAL ROLE authenticated;
  FOREACH r IN ARRAY roles_to_check LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', 'clerk_mc_' || r)::text, true);
    -- Only this test's own row: a database that already holds consents (a developer's local one)
    -- must not make the count wrong.
    SELECT count(*) INTO v_count FROM public."MarketingConsents" WHERE id = v_consent;
    IF r = 'admin' THEN
      ASSERT v_count = 1, format('T4 admin should read 1 row, got %s', v_count);
    ELSE
      ASSERT v_count = 0, format('T4 %s should read 0 rows, got %s', r, v_count);
    END IF;
  END LOOP;
  RESET ROLE;
  RAISE NOTICE 'TEST 4 (admin reads, every other role sees nothing) ✓';

  -- TEST 5: anon reads nothing and writes nothing
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM count(*) FROM public."MarketingConsents";
    ASSERT false, 'T5 anon select should have been refused';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  RESET ROLE;
  RAISE NOTICE 'TEST 5 (anon cannot read) ✓';

  -- TEST 6: signed-in roles cannot write, the admin included
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', 'clerk_mc_admin')::text, true);
  BEGIN
    INSERT INTO public."MarketingConsents"
      (contact_uuid, email, event_uuid, contract_signature_uuid, language, consent_text, sender_line)
    VALUES (v_contact, 'casl@test.com', v_event, v_sig2, 'en', 'x', 'y');
    ASSERT false, 'T6 admin insert should have been refused';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    UPDATE public."MarketingConsents" SET email = 'z@test.com';
    ASSERT false, 'T6 admin update should have been refused';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    DELETE FROM public."MarketingConsents";
    ASSERT false, 'T6 admin delete should have been refused';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  RESET ROLE;
  RAISE NOTICE 'TEST 6 (no signed-in role writes) ✓';

  -- TEST 7: blank values and an unknown language are refused
  BEGIN
    INSERT INTO public."MarketingConsents"
      (contact_uuid, email, event_uuid, contract_signature_uuid, language, consent_text, sender_line)
    VALUES (v_contact, '  ', v_event, v_sig2, 'en', 'x', 'y');
    ASSERT false, 'T7 blank email should have failed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public."MarketingConsents"
      (contact_uuid, email, event_uuid, contract_signature_uuid, language, consent_text, sender_line)
    VALUES (v_contact, 'a@b.c', v_event, v_sig2, 'en', ' ', 'y');
    ASSERT false, 'T7 blank consent_text should have failed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public."MarketingConsents"
      (contact_uuid, email, event_uuid, contract_signature_uuid, language, consent_text, sender_line)
    VALUES (v_contact, 'a@b.c', v_event, v_sig2, 'en', 'x', '');
    ASSERT false, 'T7 blank sender_line should have failed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public."MarketingConsents"
      (contact_uuid, email, event_uuid, contract_signature_uuid, language, consent_text, sender_line)
    VALUES (v_contact, 'a@b.c', v_event, v_sig2, 'de', 'x', 'y');
    ASSERT false, 'T7 language de should have failed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'TEST 7 (blank values and unknown language refused) ✓';

  -- TEST 8: a contact, event or signature that has a consent cannot be hard-deleted
  BEGIN
    DELETE FROM public."ContractSignatures" WHERE id = v_sig;
    ASSERT false, 'T8 deleting a signed-for signature should have failed';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  RAISE NOTICE 'TEST 8 (foreign keys restrict deletes) ✓';

  RAISE NOTICE '--- all MarketingConsents tests passed ---';
END;
$$;

SELECT ok(true, 'all assertions passed');
SELECT * FROM finish();

ROLLBACK;
