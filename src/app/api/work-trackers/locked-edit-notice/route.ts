import { NextRequest, NextResponse } from "next/server";
import { FINANCE_EMAIL } from "@/features/automaticEmails/server/sendTriggerEmail";
import { guardEmailRecipients } from "@/features/devEmailAllowlist/server/guardRecipients";
import {
  getDelegatedAccessToken,
  GMAIL_SEND_SCOPE,
} from "@/features/gmail-integration/server/delegatedAuth";
import { sendRawMessage } from "@/features/gmail-integration/server/gmailMessages";
import { isCompanyEmail } from "@/features/quotesAndBookings/utils/companyEmail";
import { NOT_COMPANY_EMAIL_MESSAGE } from "@/features/userAccess/logic/canSendEmail";
import { requireEmailSender } from "@/features/userAccess/logic/requireEmailSender";
import {
  processLockedEditNotice,
  supabaseNoticeStore,
} from "@/features/workTrackers/server/lockedEditNotice";
import { createServerSupabaseClient } from "@/utils/supabase/getClerkSupabaseServerClient";
import { createServiceRoleClient } from "@/utils/supabase/server";

export const maxDuration = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Emails finance@bleacherrentals.com about a Save an administrator made to a work tracker of a week
 * that has a QuickBooks bill (docs/specs/work-tracker-billed-week-lock.md §3.4). The browser calls it
 * once the Save has been uploaded; the email goes out through the Gmail API from the administrator's
 * own mailbox, and says who changed what (was → now) and why. The change itself was recorded by the
 * database in WorkTrackerLockedEdits; this only reads that row.
 *
 *   POST /api/work-trackers/locked-edit-notice
 *   { unlockId: string }
 *   -> { ok: true }  |  { error } with 400, 403, 404, 409 (already sent / still running) or 502
 */
export async function POST(req: NextRequest) {
  try {
    const clerkUserId = await requireEmailSender();

    let unlockId: unknown;
    try {
      unlockId = (await req.json())?.unlockId;
    } catch {
      return NextResponse.json({ error: "The request body must be JSON." }, { status: 400 });
    }
    if (typeof unlockId !== "string" || !UUID.test(unlockId)) {
      return NextResponse.json({ error: "unlockId must be a uuid." }, { status: 400 });
    }

    const { data: user } = await createServerSupabaseClient()
      .from("Users")
      .select("id, email, first_name, last_name, is_admin")
      .eq("clerk_user_id", clerkUserId)
      .single();
    const email = user?.email?.trim().toLowerCase();
    if (!user || !email) {
      return NextResponse.json(
        { error: "Your account has no email address, so it cannot send email." },
        { status: 400 },
      );
    }
    if (!isCompanyEmail(email)) {
      return NextResponse.json({ error: NOT_COMPANY_EMAIL_MESSAGE }, { status: 403 });
    }

    const admin = await createServiceRoleClient();
    const outcome = await processLockedEditNotice(
      {
        store: supabaseNoticeStore(admin),
        financeEmail: FINANCE_EMAIL,
        guard: async (to) => {
          const guarded = await guardEmailRecipients(admin, { to });
          return { to: guarded.to, blocked: guarded.blocked };
        },
        getAccessToken: (subject) =>
          getDelegatedAccessToken({ subject, scopes: [GMAIL_SEND_SCOPE] }),
        send: (accessToken, raw) => sendRawMessage(accessToken, raw),
      },
      {
        id: user.id,
        email,
        name: [user.first_name, user.last_name].filter(Boolean).join(" "),
        isAdmin: !!user.is_admin,
      },
      unlockId,
    );
    return NextResponse.json(outcome.body, { status: outcome.status });
  } catch (error) {
    if (error instanceof Response) return error;
    console.error("locked-edit-notice failed:", error);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
