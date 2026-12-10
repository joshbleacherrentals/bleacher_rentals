import {
  fillEmailDetails,
  supabaseDetailsStore,
  targetsWithoutDetails,
} from "@/features/gmail-integration/server/emailDetails";
import { requireContactEmailReader } from "@/features/userAccess/logic/requireContactEmailAccess";
import { createServiceRoleClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Saves an email's body and files the first time it is opened, when the server has not saved them
 * already (an email from a contact's "Pull from Gmail", or one from before bodies were saved with
 * the email). Reads it from Gmail as the mailbox that holds it, saves it (see emailDetails.ts) and
 * returns the body, so the page shows it without asking again. Anyone opening it later reads the
 * saved body straight from Supabase.
 *
 * Who may call it: an admin, an account manager, an accountant or a viewer
 * (requireContactEmailReader). It only works on an email saved in EmailMessages, by its id, so
 * Google is never asked about anything else.
 *
 *   POST /api/gmail/email { "emailMessageUuid": "…" }
 *   -> { bodyText: string | null, bodyHtml: string | null }
 */
export async function POST(req: NextRequest) {
  try {
    await requireContactEmailReader();

    const body = await req.json().catch(() => null);
    const id = typeof body?.emailMessageUuid === "string" ? body.emailMessageUuid.trim() : "";
    if (!UUID.test(id)) {
      return NextResponse.json(
        { error: "Pass the email's id as emailMessageUuid." },
        { status: 400 },
      );
    }

    const admin = await createServiceRoleClient();
    const targets = await targetsWithoutDetails(admin, [id]);
    if (targets.length > 0) {
      const result = await fillEmailDetails({ targets, store: supabaseDetailsStore(admin) });
      if (result.failed.length > 0) {
        console.error("Gmail email: could not save the body:", result.failed[0].error);
        return NextResponse.json(
          { error: `Could not load the email from Gmail: ${result.failed[0].error}` },
          { status: 502 },
        );
      }
    }

    const { data, error } = await admin
      .from("EmailMessageDetails")
      .select("body_text, body_html")
      .eq("email_message_uuid", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) {
      return NextResponse.json(
        { error: "That email is not saved, or has no Gmail id to load it from." },
        { status: 404 },
      );
    }
    return NextResponse.json({ bodyText: data.body_text, bodyHtml: data.body_html });
  } catch (error: any) {
    if (error instanceof Response) return error;
    console.error("Gmail email error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
