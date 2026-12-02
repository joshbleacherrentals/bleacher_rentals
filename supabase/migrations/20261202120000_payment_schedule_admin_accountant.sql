-- Payment schedule: an admin and an accountant change it, and the first installment's date.
-- docs/specs/payment-schedule-admin-accountant-edit.md (§3.2).
--
-- Until now the accountant read PaymentInstallments and wrote nothing, and the lock on the date of
-- the first installment (the marked row, due_on_signing) lived in the app only: the editor showed
-- text, and no policy or trigger looked at the date. Three changes:
--
--   1. The accountant writes the schedule like an admin: insert, update and delete, on any event.
--      The account manager's own-event rule is unchanged; viewer and maintainer still write nothing.
--   2. A guard: only an admin or an accountant may set or change the date of the marked row. An
--      account manager is refused (42501, like an RLS refusal) even on a direct write. They still
--      change the marked row's percentage, and the date of any other row.
--   3. A hand change of the marked row's date voids the client's signature (docs/specs/
--      payment-schedule-admin-accountant-edit.md, D10, amends D6): the active signature is
--      invalidated and a booked event becomes unsigned_changes until the client signs again.
--
-- The hash chain and the signature invalidation are SECURITY DEFINER, so an accountant's write
-- reaches them and the Events guard of the accountant does not stop them. The date of the marked row
-- is outside both quote hashes (the database writes it itself at the first booking, and that write
-- must not void the signature just made), so a change of it moves no hash. A percentage or another
-- row's date is inside them and voids the signature, as it does for an admin. The third change
-- is a trigger of its own, so that only a hand change of the first date voids it.
--
-- Not changed: the Events guard, the hash functions, fill_on_signing_installment (it runs as the
-- owner and writes only an empty date), the sync rules (the accountant's device already syncs the
-- whole table), database.types.ts.
--
-- Deploy order: this migration -> the app. The app's new buttons need the policies; the old app
-- never writes the marked row's date, so it keeps working.

-- ── 1. Policies: the accountant joins admin on insert, update and delete ────────────────────────

ALTER POLICY payment_installments_insert ON public."PaymentInstallments"
  WITH CHECK (public.get_user_roles() && '{admin,account_manager,accountant}'::text[]);

-- admin or accountant: any row; account manager: only installments on events they created.
ALTER POLICY payment_installments_update ON public."PaymentInstallments"
  USING (
    public.get_user_roles() && '{admin,accountant}'::text[]
    OR (
      'account_manager' = ANY (public.get_user_roles())
      AND EXISTS (
        SELECT 1 FROM public."Events" e
        WHERE e.id = "PaymentInstallments".event_uuid
          AND e.created_by_user_uuid = public.get_current_user_uuid()
      )
    )
  )
  WITH CHECK (
    public.get_user_roles() && '{admin,accountant}'::text[]
    OR (
      'account_manager' = ANY (public.get_user_roles())
      AND EXISTS (
        SELECT 1 FROM public."Events" e
        WHERE e.id = "PaymentInstallments".event_uuid
          AND e.created_by_user_uuid = public.get_current_user_uuid()
      )
    )
  );

ALTER POLICY payment_installments_delete ON public."PaymentInstallments"
  USING (
    public.get_user_roles() && '{admin,accountant}'::text[]
    OR (
      'account_manager' = ANY (public.get_user_roles())
      AND EXISTS (
        SELECT 1 FROM public."Events" e
        WHERE e.id = "PaymentInstallments".event_uuid
          AND e.created_by_user_uuid = public.get_current_user_uuid()
      )
    )
  );

-- ── 2. The guard on the date of the marked row ──────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.guard_payment_installments_first_date()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only a request made as a signed-in app user (PostgREST runs those as `authenticated`) is
  -- checked. The owner, migrations, the service role and SECURITY DEFINER functions are not users
  -- with a role in the permission matrix: fill_on_signing_installment writes the first date that
  -- way after a booking, and must not be refused.
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  -- An admin or an accountant may set the date. Roles are additive: an account manager who is also
  -- an accountant is not fenced.
  IF public.get_user_roles() && '{admin,accountant}'::text[] THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.due_on_signing AND NEW.due_date IS NOT NULL THEN
      RAISE EXCEPTION 'Only an admin or an accountant can set the date of the first installment'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- A date that changes on a row that is marked before or after the write.
  IF (OLD.due_on_signing OR NEW.due_on_signing)
     AND NEW.due_date IS DISTINCT FROM OLD.due_date THEN
    RAISE EXCEPTION 'Only an admin or an accountant can set the date of the first installment'
      USING ERRCODE = '42501';
  END IF;

  -- Taking the mark off would free the date of the row.
  IF OLD.due_on_signing AND NOT NEW.due_on_signing THEN
    RAISE EXCEPTION 'Only an admin or an accountant can set the date of the first installment'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_payment_installments_first_date ON public."PaymentInstallments";
CREATE TRIGGER guard_payment_installments_first_date
  BEFORE INSERT OR UPDATE
  ON public."PaymentInstallments"
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_payment_installments_first_date();

-- ── 3. A hand change of the first installment's date voids the signature ───────────────────────
--
-- The trigger fires only for a hand change:
--   * the date was already set (OLD.due_date IS NOT NULL): the first booking's fill writes an empty
--     date, so it never matches;
--   * the row was and is the marked one: marking a row for the first time (the migration of
--     20261128120000, the seed) never matches;
--   * the change was made by a signed-in app user (the `role` setting PostgREST sets is
--     'authenticated'): a correction made straight in the database, by the owner or the service
--     role, voids nothing, as spec §7 of payment-first-installment-on-signing.md expects.
--
-- The function is SECURITY DEFINER, like the other trigger functions of the signature chain, so an
-- accountant's write reaches ContractSignatures and Events although RLS gives them neither.

CREATE OR REPLACE FUNCTION public.trg_void_signature_on_first_date_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_voided integer;
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'authenticated' THEN
    RETURN NULL;
  END IF;

  WITH voided AS (
    UPDATE public."ContractSignatures"
    SET status = 'invalidated',
        invalidated_at = now()
    WHERE event_uuid = NEW.event_uuid
      AND status = 'active'
    RETURNING 1
  )
  SELECT count(*) INTO v_voided FROM voided;

  -- As trg_invalidate_signature_on_contract_change does: only a booked event moves.
  IF v_voided > 0 THEN
    UPDATE public."Events"
    SET event_status = 'unsigned_changes'
    WHERE id = NEW.event_uuid
      AND event_status = 'booked';
  END IF;

  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.trg_void_signature_on_first_date_change()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS void_signature_on_first_date_change ON public."PaymentInstallments";
CREATE TRIGGER void_signature_on_first_date_change
  AFTER UPDATE OF due_date
  ON public."PaymentInstallments"
  FOR EACH ROW
  WHEN (
    OLD.due_on_signing
    AND NEW.due_on_signing
    AND OLD.due_date IS NOT NULL
    AND NEW.due_date IS DISTINCT FROM OLD.due_date
  )
  EXECUTE FUNCTION public.trg_void_signature_on_first_date_change();
