import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { runContactHistoryBatch } from "@/features/gmail-integration/server/contactHistory";
import { resolveUserAccessForRequest } from "@/features/userAccess/logic/resolveUserAccessForRequest";
import { createServiceRoleClient } from "@/utils/supabase/server";

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Called by the app right after a contact is created or its email changes: saves that contact's
 * email history from every company mailbox, then the new emails' bodies (see contactHistory.ts).
 * Does nothing when the contact's current address is already done.
 *
 * Who may call it: any active user, whoever saved the contact. It reads nothing back (only counts),
 * and what it saves is read under the usual rules, so letting anyone start it exposes nothing; it
 * only means a contact's emails never depend on who created it.
 *
 *   POST /api/gmail/contact-history { contactUuid }
 *   -> { pulled, blocked, failed, emailsAdded, bodiesSaved, remaining }
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const access = await resolveUserAccessForRequest(userId);
  if (access.status !== "active") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { contactUuid?: unknown } | null;
  const contactUuid = typeof body?.contactUuid === "string" ? body.contactUuid.trim() : "";
  if (!UUID.test(contactUuid)) {
    return NextResponse.json({ error: "Pass the contact's id as contactUuid." }, { status: 400 });
  }

  try {
    const result = await runContactHistoryBatch(await createServiceRoleClient(), {
      only: [contactUuid],
      startedAt,
    });
    return NextResponse.json(result);
  } catch (e) {
    console.error("[contact-history]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Could not pull the contact's emails." },
      { status: 500 },
    );
  }
}
