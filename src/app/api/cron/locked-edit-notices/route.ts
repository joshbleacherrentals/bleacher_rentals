import { NextRequest, NextResponse } from "next/server";
import { sendPendingLockedEditNotices } from "@/features/workTrackers/server/lockedEditNotice";
import { lockedEditNoticeDeps } from "@/features/workTrackers/server/lockedEditNoticeDeps";
import { createServiceRoleClient } from "@/utils/supabase/server";

export const maxDuration = 60;

/**
 * Daily (vercel.json): emails finance about every unlocked Save of a billed work tracker that the
 * administrator's browser did not send (docs/specs/work-tracker-billed-week-lock.md D21). Called by
 * Vercel Cron with CRON_SECRET.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const admin = await createServiceRoleClient();
    const summary = await sendPendingLockedEditNotices(lockedEditNoticeDeps(admin));
    console.log("[locked-edit-notices]", JSON.stringify(summary));
    return NextResponse.json(summary);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("[locked-edit-notices] failed:", message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
