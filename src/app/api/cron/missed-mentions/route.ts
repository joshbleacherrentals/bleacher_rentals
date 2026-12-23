import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import * as postmark from "postmark";
import { sendMissedEmails } from "@/features/conversations/server/sendMissedEmails";
import type { Database } from "../../../../../database.types";

/**
 * Emails the mentions and replies nobody has read for an hour. Called with CRON_SECRET by the
 * database's own five-minute job, and only when there are some (20261222150000): Vercel's cron runs
 * once a day at most here.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const apiKey = process.env.POSTMARK_API_KEY;
  const from = process.env.POSTMARK_FROM_EMAIL;
  if (!apiKey || !from || apiKey === "your_postmark_api_key_here") {
    return NextResponse.json({ error: "Postmark not configured" }, { status: 500 });
  }
  try {
    const supabase = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );
    const client = new postmark.ServerClient(apiKey);
    const summary = await sendMissedEmails(supabase, {
      from,
      appUrl: process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin,
      send: (messages) => client.sendEmailBatch(messages),
    });
    console.log("[missed-mentions]", JSON.stringify(summary));
    return NextResponse.json(summary);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("[missed-mentions] failed:", message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
