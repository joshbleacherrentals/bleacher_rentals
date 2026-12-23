import { NextResponse } from "next/server";
import { RELEASES } from "@/features/changelog/releases";
import { newestAnnouncement, type RunningVersion } from "@/features/changelog/util/announcement";

// The same answer until the next deploy, so it is made at build time and costs nothing to ask.
export const dynamic = "force-static";

/** What the server runs now. An open tab compares it with its own version. */
export function GET() {
  const version = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";
  const body: RunningVersion = { version, announcement: newestAnnouncement(RELEASES, version) };
  return NextResponse.json(body);
}
