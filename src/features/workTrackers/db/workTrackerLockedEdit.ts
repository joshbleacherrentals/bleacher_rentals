import type { CompiledQuery } from "kysely";
import { db, powerSyncDb } from "@/components/providers/SystemProvider";
import { typedExecuteBatch } from "@/lib/powersync/typedQuery";
import { waitForEmptyUploadQueue } from "@/features/quotesAndBookings/utils/requestInvoiceCheck";

/**
 * The unlock of a work tracker in a week that has a QuickBooks bill
 * (docs/specs/work-tracker-billed-week-lock.md §3.3).
 *
 * "Unlock to edit" is front end only. The Save is what opens the database for that tracker: it
 * writes a WorkTrackerLockedEdits row (open), then the changes, then closes the row. While the row
 * is open the guards let that administrator's writes to that tracker and its line items through
 * and record each one in it. The queue uploads the three steps in order, so the open row reaches
 * the server before the changes do and the close comes last.
 */

export type LockedEditInput = {
  reason: string;
  workTrackerUuid: string;
  groupUuid: string;
  userUuid: string;
};

/** The row that opens the unlock. The database fills changes, bill_changed and the email mark. */
export function buildOpenLockedEdit(input: LockedEditInput & { id: string; nowIso: string }) {
  return db
    .insertInto("WorkTrackerLockedEdits")
    .values({
      id: input.id,
      created_at: input.nowIso,
      work_tracker_uuid: input.workTrackerUuid,
      worktracker_group_uuid: input.groupUuid,
      edited_by_user_uuid: input.userUuid,
      reason: input.reason.trim(),
      changes: "[]",
      bill_changed: 0,
    })
    .compile();
}

export function buildCloseLockedEdit(id: string, nowIso: string) {
  return db
    .updateTable("WorkTrackerLockedEdits")
    .set({ closed_at: nowIso })
    .where("id", "=", id)
    .compile();
}

type RunDeps = {
  execute: (statements: CompiledQuery<any>[]) => Promise<void>;
  newId: () => string;
  now: () => string;
};

/**
 * Opens the unlock, runs the Save (or the Delete), and closes the unlock in a `finally`, so a Save
 * that throws does not leave it open. A failed close is logged and never hides the Save's own
 * error.
 */
export async function runLockedEdit<T>(
  deps: RunDeps,
  input: LockedEditInput,
  work: () => Promise<T>,
): Promise<{ id: string; result: T }> {
  if (input.reason.trim() === "") {
    throw new Error("A reason is required to unlock a work tracker.");
  }

  const id = deps.newId();
  await deps.execute([buildOpenLockedEdit({ ...input, id, nowIso: deps.now() })]);

  let result: T;
  try {
    result = await work();
  } finally {
    try {
      await deps.execute([buildCloseLockedEdit(id, deps.now())]);
    } catch (error) {
      console.error("Could not close the unlock of a work tracker:", error);
    }
  }
  return { id, result };
}

export function withLockedEdit<T>(input: LockedEditInput, work: () => Promise<T>) {
  return runLockedEdit(
    {
      execute: typedExecuteBatch,
      newId: () => crypto.randomUUID(),
      now: () => new Date().toISOString(),
    },
    input,
    work,
  );
}

type NoticeDeps = {
  waitForUploads: () => Promise<boolean>;
  post: (unlockId: string) => Promise<{ ok: boolean }>;
};

const defaultNoticeDeps: NoticeDeps = {
  waitForUploads: () =>
    waitForEmptyUploadQueue({
      pending: async () => (await powerSyncDb.getUploadQueueStats()).count,
      sleep: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    }),
  post: async (unlockId) => {
    const response = await fetch("/api/work-trackers/locked-edit-notice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unlockId }),
    });
    return { ok: response.ok };
  },
};

/**
 * Asks the server to email finance about an unlocked Save. The server reads the row from Supabase,
 * so the request waits until everything has been uploaded (the pattern of requestInvoiceCheck).
 * True when the email went out; false when the upload did not finish in time, or the server could
 * not send it (spec D12: the row then stays with `emailed_at` empty).
 */
export async function sendLockedEditNotice(
  unlockId: string,
  deps: NoticeDeps = defaultNoticeDeps,
): Promise<boolean> {
  try {
    if (!(await deps.waitForUploads())) return false;
    const { ok } = await deps.post(unlockId);
    if (!ok) console.error("The email to finance about a locked work tracker was refused.");
    return ok;
  } catch (error) {
    console.error("Could not email finance about a locked work tracker:", error);
    return false;
  }
}
