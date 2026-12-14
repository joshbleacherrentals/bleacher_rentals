import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import {
  gmailLabelLookup,
  runDraftCleanup,
  supabaseCleanupStore,
} from "@/features/gmail-integration/server/draftCleanup";
import { resolveUserAccessForRequest } from "@/features/userAccess/logic/resolveUserAccessForRequest";
import { createServiceRoleClient } from "@/utils/supabase/server";

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Dev Tools → Email Drafts Cleanup: checks the next batch of saved emails against Gmail and
 * deletes the ones Gmail still calls a draft (or only lists them when `dryRun`). The page calls it
 * with the `nextAfter` it got back until that is null. Developers only.
 *
 *   POST /api/gmail/draft-cleanup { after?: string, dryRun?: boolean }
 *   -> { checked, drafts, deleted, gone, failed, nextAfter, remaining }
 */
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const access = await resolveUserAccessForRequest(userId);
  if (access.status !== "active" || !access.roles.includes("developer")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as {
    after?: unknown;
    dryRun?: unknown;
  } | null;
  const after = typeof body?.after === "string" && UUID.test(body.after) ? body.after : null;
  // Anything but an explicit false only looks: deleting has to be asked for.
  const dryRun = body?.dryRun !== false;

  try {
    return NextResponse.json(
      await runDraftCleanup({
        store: supabaseCleanupStore(await createServiceRoleClient()),
        lookup: gmailLabelLookup(),
        after,
        dryRun,
      }),
    );
  } catch (e) {
    console.error("[email-drafts-cleanup]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Cleanup failed." },
      { status: 500 },
    );
  }
}
