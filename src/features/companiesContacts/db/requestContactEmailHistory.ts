import { powerSyncDb } from "@/components/providers/SystemProvider";
import { waitForEmptyUploadQueue } from "@/features/quotesAndBookings/utils/requestInvoiceCheck";

/**
 * After a contact is created or its email changes: asks the server to save that contact's email
 * history from every company mailbox (POST /api/gmail/contact-history), so their emails are just
 * there without anyone pulling. The server reads Supabase, so this waits for the save to upload.
 * Fire-and-forget: it never fails the save and shows nothing. If it does not run (offline, tab
 * closed), the daily sweep and the backfill pick the contact up, since the server records which
 * address it has done.
 */
const UPLOAD_WAIT_MS = 30_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The requests under way in this tab: saving the same contact twice asks once. */
const running = new Map<string, Promise<void>>();

export function requestContactEmailHistory(contactUuid: string): Promise<void> {
  const already = running.get(contactUuid);
  if (already) return already;

  const run = (async () => {
    try {
      await waitForEmptyUploadQueue({
        pending: async () => (await powerSyncDb.getUploadQueueStats()).count,
        sleep,
        maxMs: UPLOAD_WAIT_MS,
      });
      const res = await fetch("/api/gmail/contact-history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactUuid }),
      });
      if (!res.ok) console.error(`Contact email history answered ${res.status}.`);
    } catch (e) {
      console.error("Could not request the contact's email history:", e);
    }
  })().finally(() => running.delete(contactUuid));
  running.set(contactUuid, run);
  return run;
}
