import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { runDetailsBackfill } from "@/features/gmail-integration/server/detailsBackfill";
import { resolveUserAccessForRequest } from "@/features/userAccess/logic/resolveUserAccessForRequest";
import { createServiceRoleClient } from "@/utils/supabase/server";

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Dev Tools → Email Bodies Backfill: saves the body and files of the next batch of emails that do
 * not have them, from Gmail. The page calls it until `remaining` is 0. Developers only.
 *
 *   POST /api/gmail/details-backfill { skip?: string[] }   ids that already failed in this run
 *   -> { saved, gone, failed: [{ id, error }], remaining }
 */
export async function POST(req: NextRequest) {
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
    return NextResponse.json(await runDetailsBackfill(await createServiceRoleClient(), skip));
  } catch (e) {
    console.error("[email-bodies-backfill]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Backfill failed." },
      { status: 500 },
    );
  }
}
