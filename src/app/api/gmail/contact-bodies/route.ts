import { fillContactBodies } from "@/features/gmail-integration/server/contactBodies";
import { requireContactEmailPuller } from "@/features/userAccess/logic/requireContactEmailAccess";
import { createServiceRoleClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * After "Pull from Gmail": saves the bodies and files of a contact's emails that have none, from
 * Gmail, for about 40 seconds, and says how many are left. The page calls it until `remaining` is
 * 0, so a call cut short by the time limit is picked up by the next. Only emails saved on that
 * contact are read, each as the mailbox that holds it.
 *
 * Who may call it: an admin, an account manager or an accountant, the people who may pull
 * (requireContactEmailPuller).
 *
 *   POST /api/gmail/contact-bodies { contactUuid, skip?: string[] }   skip: ids that already failed
 *   -> { saved, gone, failed: [{ id, error }], notStarted, remaining }
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  try {
    await requireContactEmailPuller();

    const body = (await req.json().catch(() => null)) as {
      contactUuid?: unknown;
      skip?: unknown;
    } | null;
    const contactUuid = typeof body?.contactUuid === "string" ? body.contactUuid.trim() : "";
    if (!UUID.test(contactUuid)) {
      return NextResponse.json({ error: "Pass the contact's id as contactUuid." }, { status: 400 });
    }
    const skip = Array.isArray(body?.skip)
      ? body.skip.filter((id): id is string => typeof id === "string" && UUID.test(id))
      : [];

    const result = await fillContactBodies(
      await createServiceRoleClient(),
      contactUuid,
      skip,
      startedAt,
    );
    return NextResponse.json(result);
  } catch (error: any) {
    if (error instanceof Response) return error;
    console.error("Gmail contact bodies error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
