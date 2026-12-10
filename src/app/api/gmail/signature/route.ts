import {
  getDelegatedAccessToken,
  GMAIL_READONLY_SCOPE,
} from "@/features/gmail-integration/server/delegatedAuth";
import { getSendAsSignature } from "@/features/gmail-integration/server/gmailMessages";
import { isCompanyEmail } from "@/features/quotesAndBookings/utils/companyEmail";
import { requireEmailSender } from "@/features/userAccess/logic/requireEmailSender";
import { createServerSupabaseClient } from "@/utils/supabase/getClerkSupabaseServerClient";
import { NextResponse } from "next/server";

/**
 * The signature the signed-in user set in their own Gmail, for the compose box to show under what
 * they type. The send route reads it again when it sends (it never trusts one from the page), so
 * this is only a preview. Who may call it: whoever may send email (requireEmailSender), from their
 * own company mailbox.
 *
 *   GET /api/gmail/signature
 *   -> { html: string | null }  (null when no signature is set in Gmail)
 */
export async function GET() {
  try {
    const clerkUserId = await requireEmailSender();
    const { data: user } = await createServerSupabaseClient()
      .from("Users")
      .select("email")
      .eq("clerk_user_id", clerkUserId)
      .single();
    const address = user?.email?.trim().toLowerCase();
    if (!address || !isCompanyEmail(address)) return NextResponse.json({ html: null });

    const accessToken = await getDelegatedAccessToken({
      subject: address,
      scopes: [GMAIL_READONLY_SCOPE],
    });
    const html = await getSendAsSignature(accessToken, address);
    return NextResponse.json(
      { html },
      // The user's own, and it rarely changes: their browser may keep it for a few minutes.
      { headers: { "Cache-Control": "private, max-age=300" } },
    );
  } catch (error: any) {
    if (error instanceof Response) return error;
    console.error("Gmail signature error:", error);
    return NextResponse.json({ error: "Could not read your Gmail signature." }, { status: 502 });
  }
}
