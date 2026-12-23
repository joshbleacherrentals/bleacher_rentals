import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";

/**
 * Stamp the current user as having seen every release up to now.
 *
 * `latestMs` is the newest release seen: a computer whose clock is behind must not store a time before
 * it, or that release would stay new forever.
 *
 * Idempotent. Writes to the local
 * PowerSync DB, so it clears the indicator immediately and syncs on reconnect.
 */
export async function markChangelogRead(userUuid: string, latestMs: number): Promise<void> {
  const compiled = db
    .updateTable("Users")
    .set({ changelog_last_read_at: new Date(Math.max(Date.now(), latestMs)).toISOString() })
    .where("id", "=", userUuid)
    .compile();

  await typedExecute(compiled);
}
