import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";

/** Remembers that this person saw a release's window, on every computer they use. */
export async function markAnnouncementSeen(userUuid: string, version: string): Promise<void> {
  const compiled = db
    .updateTable("Users")
    .set({ changelog_announcement_seen: version })
    .where("id", "=", userUuid)
    .compile();

  await typedExecute(compiled);
}
