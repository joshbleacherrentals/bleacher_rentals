-- Marketing email consent (CASL): proof that a customer ticked the optional box when signing.
-- docs/specs/marketing-consent-01-table.md (plan: docs/specs/marketing-consent-plan.md).
--
-- One row per ticked box at a signing. Written only by the sign route (service role). Append-only:
-- a trigger refuses UPDATE, DELETE and TRUNCATE for every role, the service role included, because
-- row-level security does not stop the service role. Correcting a wrong row therefore takes a
-- migration that drops the trigger, on purpose.
--
-- The policy names no other table, so no subquery runs as the caller (rls-subquery-runs-as-caller).
-- Not synced by PowerSync (plan D11): no AppSchema row, no sync rules change.
-- The Analytics MCP role (analytics_ro, BYPASSRLS, default SELECT on new tables) reads it too; the
-- user chose to allow that (plan D10).

CREATE TABLE IF NOT EXISTS public."MarketingConsents" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_uuid uuid NOT NULL REFERENCES public."Contacts"(id),
  email text NOT NULL CHECK (btrim(email) <> ''),
  consented_at timestamptz NOT NULL DEFAULT now(),
  event_uuid uuid NOT NULL REFERENCES public."Events"(id),
  contract_signature_uuid uuid NOT NULL UNIQUE REFERENCES public."ContractSignatures"(id),
  language text NOT NULL CHECK (language IN ('en', 'fr')),
  consent_text text NOT NULL CHECK (btrim(consent_text) <> ''),
  sender_line text NOT NULL CHECK (btrim(sender_line) <> '')
);

COMMENT ON TABLE public."MarketingConsents" IS
  'Proof that a customer ticked the optional marketing-email box (CASL) when signing. One row per ticked box, never edited or deleted.';
COMMENT ON COLUMN public."MarketingConsents".email IS
  'The contact''s email at the time of the tick, as stored on Contacts. Later changes of the contact''s email do not touch it.';
COMMENT ON COLUMN public."MarketingConsents".contract_signature_uuid IS
  'The signing the box was ticked at; the source of the consent.';

-- The lookup of "has this contact consented for this email".
CREATE INDEX IF NOT EXISTS idx_marketing_consents_contact_email
  ON public."MarketingConsents" (contact_uuid, lower(btrim(email)));

ALTER TABLE public."MarketingConsents" ENABLE ROW LEVEL SECURITY;

-- Only an administrator reads. The customer's browser never writes: the sign route does, as service role.
CREATE POLICY marketing_consents_select ON public."MarketingConsents"
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (public.get_user_roles() && '{admin}'::text[]);

REVOKE ALL ON public."MarketingConsents" FROM anon, authenticated;
GRANT SELECT ON public."MarketingConsents" TO authenticated;

-- Append-only, for every role.
CREATE OR REPLACE FUNCTION public.marketing_consents_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'marketing consents are append-only' USING ERRCODE = 'integrity_constraint_violation';
END;
$$;

CREATE TRIGGER marketing_consents_no_update_delete
  BEFORE UPDATE OR DELETE ON public."MarketingConsents"
  FOR EACH ROW EXECUTE FUNCTION public.marketing_consents_append_only();

CREATE TRIGGER marketing_consents_no_truncate
  BEFORE TRUNCATE ON public."MarketingConsents"
  FOR EACH STATEMENT EXECUTE FUNCTION public.marketing_consents_append_only();
