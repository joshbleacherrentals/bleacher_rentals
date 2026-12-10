import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { runContactHistoryBatch } from "@/features/gmail-integration/server/contactHistory";
import { resolveUserAccessForRequest } from "@/features/userAccess/logic/resolveUserAccessForRequest";
import { createServiceRoleClient } from "@/utils/supabase/server";

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Dev Tools → Contact Emails Backfill: saves the email history of the next contacts that do not
 * have it for their current address, for about 25 seconds, then the new emails' bodies. The page
 * calls it until `remaining` is 0; a contact finished in one call is never pulled again, so a run
 * can stop and start any time. Developers only.
 *
 *   POST /api/gmail/contact-history-backfill { skip?: string[] }   contacts that already failed
 *   -> { pulled, blocked, failed: [{ id, error }], emailsAdded, bodiesSaved, remaining }
 */
export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const access = await resolveUserAccessForRequest(userId);
  if (access.status !== "active" || !access.roles.includes("developer")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as { skip?: unknown } | null;
  const skip = Array.isArray(body?.skip)
    ? body.skip.filter((id): id is string => typeof id === "string" && UUID.test(id))
    : [];

  try {
    return NextResponse.json(
      await runContactHistoryBatch(await createServiceRoleClient(), { skip, startedAt }),
    );
  } catch (e) {
    console.error("[contact-history-backfill]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Backfill failed." },
      { status: 500 },
    );
  }
}
