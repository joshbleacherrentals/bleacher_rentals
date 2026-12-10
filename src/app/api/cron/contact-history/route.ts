import { NextRequest, NextResponse } from "next/server";
import { runContactHistoryBatch } from "@/features/gmail-integration/server/contactHistory";
import { fillMissingBodies } from "@/features/gmail-integration/server/missingBodies";
import { createServiceRoleClient } from "@/utils/supabase/server";

// Five minutes, the most Vercel allows on Hobby (with Fluid compute, see vercel.json).
export const maxDuration = 300;

/** When it stops starting new emails: a margin under maxDuration for the last ones to finish. */
const BODIES_UNTIL_MS = 270_000;

/**
 * Daily (see vercel.json): the safety net for contact email history. First pulls the next contacts
 * whose current address has no history saved, for one call's worth of time, catching any whose
 * pull did not run when they were saved (the tab closed, Gmail failed); the app starts the pull
 * itself when a contact is saved, so this part is usually a no-op. Then, for the rest of its five
 * minutes, saves the bodies of emails that still have none, newest first (see missingBodies.ts):
 * a contact's pull saves only the bodies it has time for, and this finishes them.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const startedAt = Date.now();
    const admin = await createServiceRoleClient();
    const contacts = await runContactHistoryBatch(admin, { startedAt });
    const bodies = await fillMissingBodies(admin, startedAt + BODIES_UNTIL_MS);
    return NextResponse.json({ ...contacts, missingBodies: bodies });
  } catch (e) {
    console.error("[cron contact-history]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Contact history failed." },
      { status: 500 },
    );
  }
}
