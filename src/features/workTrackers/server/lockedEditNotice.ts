import type { SupabaseClient } from "@supabase/supabase-js";
import { buildRawMessage } from "@/features/gmail-integration/server/composeMessage";
import { isCompanyEmail } from "@/features/quotesAndBookings/utils/companyEmail";
import {
  buildLockedEditEmail,
  type LockedChange,
  type LockedEditEmailInput,
} from "../logic/buildLockedEditEmail";

/**
 * The email to finance about an unlocked Save (docs/specs/work-tracker-billed-week-lock.md §3.4).
 * The route does the sign-in; this decides, with its parts passed in so it is tested without
 * Supabase or Google.
 */

export type UnlockRow = {
  id: string;
  work_tracker_uuid: string;
  worktracker_group_uuid: string;
  edited_by_user_uuid: string;
  reason: string;
  changes: LockedChange[];
  bill_changed: boolean;
  created_at: string;
  closed_at: string | null;
  emailed_at: string | null;
};

type Names = LockedEditEmailInput["names"];

export type NoticeStore = {
  getUnlock(id: string): Promise<UnlockRow | null>;
  /** Sets `emailed_at` when it is still empty; false when another request got there first. */
  claim(id: string): Promise<boolean>;
  /** Empties `emailed_at` again, so the email can be sent later. */
  release(id: string): Promise<void>;
  getGroup(id: string): Promise<{ driver_uuid: string; week_start: string } | null>;
  namesFor(ids: { drivers: string[]; types: string[]; bleachers: string[] }): Promise<Names>;
};

export type NoticeDeps = {
  store: NoticeStore;
  financeEmail: string;
  /** The development allowlist: `to` is null when the address is blocked. */
  guard: (to: string) => Promise<{ to: string | null; blocked: string[] }>;
  getAccessToken: (subject: string) => Promise<string>;
  send: (accessToken: string, raw: string) => Promise<unknown>;
};

export type NoticeUser = { id: string; email: string; name: string; isAdmin: boolean };

export type NoticeOutcome = { status: number; body: { ok: true } | { error: string } };

const DRIVER_COLUMNS = ["driver_uuid"];
const TYPE_COLUMNS = ["work_tracker_type_uuid"];
const BLEACHER_COLUMNS = ["bleacher_uuid", "actual_bleacher_uuid"];

/** The ids a set of changes refers to, so their names can be read once. */
export function idsInChanges(changes: LockedChange[]) {
  const ids = {
    drivers: new Set<string>(),
    types: new Set<string>(),
    bleachers: new Set<string>(),
  };
  const add = (column: string, value: unknown) => {
    if (typeof value !== "string" || value === "") return;
    if (DRIVER_COLUMNS.includes(column)) ids.drivers.add(value);
    else if (TYPE_COLUMNS.includes(column)) ids.types.add(value);
    else if (BLEACHER_COLUMNS.includes(column)) ids.bleachers.add(value);
  };
  for (const change of changes) {
    if (change.table === "WorkTrackers" && change.op === "update") {
      for (const [column, { from, to }] of Object.entries(change.fields)) {
        add(column, from);
        add(column, to);
      }
    } else if (change.table === "WorkTrackers" && change.op === "delete") {
      for (const [column, value] of Object.entries(change.row)) add(column, value);
    }
  }
  return {
    drivers: [...ids.drivers],
    types: [...ids.types],
    bleachers: [...ids.bleachers],
  };
}

const fail = (status: number, error: string): NoticeOutcome => ({ status, body: { error } });

export async function processLockedEditNotice(
  deps: NoticeDeps,
  user: NoticeUser,
  unlockId: string,
): Promise<NoticeOutcome> {
  if (!user.isAdmin) return fail(403, "Only an administrator can send this email.");

  const unlock = await deps.store.getUnlock(unlockId);
  // Another administrator's row is "not found" rather than "not yours": nothing is revealed.
  if (!unlock || unlock.edited_by_user_uuid !== user.id) return fail(404, "Not found.");
  if (!unlock.closed_at) return fail(409, "That Save is still running.");
  if (unlock.emailed_at) return fail(409, "Finance was already emailed about this change.");

  return deliver(deps, unlock, user);
}

/** Claims the row, builds the email from it and sends it from the editor's own mailbox. */
async function deliver(
  deps: NoticeDeps,
  unlock: UnlockRow,
  editor: { email: string; name: string },
): Promise<NoticeOutcome> {
  const unlockId = unlock.id;

  // A second tab or a retry must not send it twice.
  if (!(await deps.store.claim(unlockId))) {
    return fail(409, "Finance was already emailed about this change.");
  }

  try {
    const group = await deps.store.getGroup(unlock.worktracker_group_uuid);
    const wanted = idsInChanges(unlock.changes);
    if (group) wanted.drivers.push(group.driver_uuid);
    const names = await deps.store.namesFor(wanted);

    const { subject, text } = buildLockedEditEmail({
      editor: { name: editor.name, email: editor.email },
      editedAtIso: unlock.created_at,
      driverName: group ? (names.drivers[group.driver_uuid] ?? null) : null,
      weekStart: group?.week_start ?? "",
      reason: unlock.reason,
      billChanged: unlock.bill_changed,
      changes: unlock.changes,
      names,
    });

    const guarded = await deps.guard(deps.financeEmail);
    if (!guarded.to) {
      await deps.store.release(unlockId);
      return fail(
        403,
        `You cannot send to external emails in development: ${guarded.blocked.join(", ")}.`,
      );
    }

    const accessToken = await deps.getAccessToken(editor.email);
    const raw = buildRawMessage({
      from: { name: editor.name || null, address: editor.email },
      to: [guarded.to],
      cc: [],
      bcc: [],
      subject,
      text,
      inReplyTo: null,
      references: null,
    });
    await deps.send(accessToken, raw);
    return { status: 200, body: { ok: true } };
  } catch (error) {
    console.error("Locked work tracker email failed:", error);
    try {
      await deps.store.release(unlockId);
    } catch (releaseError) {
      console.error("Could not give back the claim on a locked work tracker email:", releaseError);
    }
    return fail(502, "The email to finance could not be sent. Try again.");
  }
}

/** How long an unlock opens anything (work_tracker_open_unlock in the database). */
const UNLOCK_LASTS_MS = 2 * 60 * 1000;

export type SweepStore = NoticeStore & {
  /**
   * Saves that changed something and were never emailed: closed, or opened before `openedBefore`
   * and so unable to change anything more.
   */
  listUnsent(openedBefore: string): Promise<UnlockRow[]>;
  getEditor(userUuid: string): Promise<{ email: string; name: string } | null>;
};

/**
 * The daily job: emails what the administrator's browser did not (a closed tab, a slow or lost
 * connection, a Google error), and a row left open by a direct request (spec D21).
 */
export async function sendPendingLockedEditNotices(
  deps: NoticeDeps & { store: SweepStore },
  now: Date = new Date(),
): Promise<{ sent: number; failed: number }> {
  const openedBefore = new Date(now.getTime() - UNLOCK_LASTS_MS).toISOString();
  const result = { sent: 0, failed: 0 };

  for (const unlock of await deps.store.listUnsent(openedBefore)) {
    const editor = await deps.store.getEditor(unlock.edited_by_user_uuid);
    const email = editor?.email.trim().toLowerCase();
    if (!editor || !email || !isCompanyEmail(email)) {
      console.error(`Locked edit ${unlock.id}: its editor has no company mailbox to send from.`);
      result.failed += 1;
      continue;
    }
    const outcome = await deliver(deps, unlock, { ...editor, email });
    if (outcome.status === 200) result.sent += 1;
    // 409: another request claimed it, so it is being sent.
    else if (outcome.status !== 409) result.failed += 1;
  }
  return result;
}

const UNLOCK_COLUMNS =
  "id, work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason, changes, bill_changed, created_at, closed_at, emailed_at";

/** The store over Supabase with the service role (the signed-in user cannot read these rows). */
export function supabaseNoticeStore(admin: SupabaseClient<any>): SweepStore {
  return {
    async listUnsent(openedBefore) {
      const { data, error } = await admin
        .from("WorkTrackerLockedEdits")
        .select(UNLOCK_COLUMNS)
        .is("emailed_at", null)
        .neq("changes", "[]")
        .or(`closed_at.not.is.null,created_at.lt.${openedBefore}`)
        .order("created_at", { ascending: true })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as UnlockRow[];
    },
    async getEditor(userUuid) {
      const { data } = await admin
        .from("Users")
        .select("email, first_name, last_name")
        .eq("id", userUuid)
        .maybeSingle();
      if (!data?.email) return null;
      return {
        email: data.email as string,
        name: [data.first_name, data.last_name].filter(Boolean).join(" "),
      };
    },
    async getUnlock(id) {
      const { data } = await admin
        .from("WorkTrackerLockedEdits")
        .select(UNLOCK_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      return (data as UnlockRow | null) ?? null;
    },
    async claim(id) {
      const { data, error } = await admin
        .from("WorkTrackerLockedEdits")
        .update({ emailed_at: new Date().toISOString() })
        .eq("id", id)
        .is("emailed_at", null)
        .select("id");
      if (error) throw error;
      return (data?.length ?? 0) > 0;
    },
    async release(id) {
      const { error } = await admin
        .from("WorkTrackerLockedEdits")
        .update({ emailed_at: null })
        .eq("id", id);
      if (error) throw error;
    },
    async getGroup(id) {
      const { data } = await admin
        .from("WorkTrackerGroups")
        .select("driver_uuid, week_start")
        .eq("id", id)
        .maybeSingle();
      return (data as { driver_uuid: string; week_start: string } | null) ?? null;
    },
    async namesFor(ids) {
      const names: Names = { drivers: {}, types: {}, bleachers: {} };

      if (ids.drivers.length > 0) {
        const { data } = await admin
          .from("Drivers")
          .select("id, user:Users(first_name, last_name)")
          .in("id", ids.drivers);
        for (const d of (data ?? []) as any[]) {
          const user = Array.isArray(d.user) ? d.user[0] : d.user;
          const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ");
          if (name) names.drivers[d.id] = name;
        }
      }
      if (ids.types.length > 0) {
        const { data } = await admin
          .from("WorkTrackerTypes")
          .select("id, display_name")
          .in("id", ids.types);
        for (const t of (data ?? []) as any[])
          if (t.display_name) names.types[t.id] = t.display_name;
      }
      if (ids.bleachers.length > 0) {
        const { data } = await admin
          .from("Bleachers")
          .select("id, bleacher_number")
          .in("id", ids.bleachers);
        for (const b of (data ?? []) as any[]) names.bleachers[b.id] = `#${b.bleacher_number}`;
      }
      return names;
    },
  };
}
