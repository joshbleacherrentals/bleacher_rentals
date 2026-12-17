import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { marketingConsentOffered } from "@/features/marketingConsent/server/marketingConsentOffered";

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const supabase = getSupabaseAdmin();

  // Fetch event's T&C uuid
  const { data: event } = await supabase
    .from("Events")
    .select("terms_and_conditions_uuid")
    .eq("id", eventId)
    .single();

  if (!event?.terms_and_conditions_uuid) {
    return NextResponse.json({ termsHtml: null, signature: null, marketingConsentOffered: false });
  }

  // Fetch T&C content
  const { data: terms } = await supabase
    .from("TermsAndConditions")
    .select("html_content")
    .eq("id", event.terms_and_conditions_uuid)
    .single();

  // Fetch active signature
  const { data: sig } = await supabase
    .from("ContractSignatures")
    .select("id, signer_name, signed_at, status")
    .eq("event_uuid", eventId)
    .eq("status", "active")
    .maybeSingle();

  // Only a boolean leaves the server: whether the Approve & Sign tab shows the marketing-consent
  // box. docs/specs/marketing-consent-02-checkbox-and-sender-line.md §2.
  const offered = await marketingConsentOffered(supabase, eventId);

  return NextResponse.json({
    marketingConsentOffered: offered,
    termsAndConditionsUuid: event.terms_and_conditions_uuid,
    termsHtml: terms?.html_content ?? null,
    signature: sig
      ? {
          id: sig.id,
          signerName: sig.signer_name,
          signedAt: sig.signed_at,
        }
      : null,
  });
}
