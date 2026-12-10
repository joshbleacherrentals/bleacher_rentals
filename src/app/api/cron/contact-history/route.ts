import { NextRequest, NextResponse } from "next/server";
import { runContactHistoryBatch } from "@/features/gmail-integration/server/contactHistory";
import { createServiceRoleClient } from "@/utils/supabase/server";

export const maxDuration = 60;

/**
 * Daily (see vercel.json): the safety net for contact email history. Pulls the next contacts whose
 * current address has no history saved, for one call's worth of time, catching any whose pull did
 * not run when they were saved (the tab closed, Gmail failed). The app starts the pull itself when
 * a contact is saved, and the backfill page does the rest in bulk, so this is usually a no-op.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await runContactHistoryBatch(await createServiceRoleClient(), {}));
  } catch (e) {
    console.error("[cron contact-history]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Contact history failed." },
      { status: 500 },
    );
  }
}
