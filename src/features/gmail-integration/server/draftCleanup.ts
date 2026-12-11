import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { mapWithConcurrency } from "@/lib/mapWithConcurrency";
import { getDelegatedAccessToken, GMAIL_READONLY_SCOPE } from "./delegatedAuth";
import { getMessageLabels, GmailApiError, listMessageIds } from "./gmailMessages";

// Dev Tools → Email Drafts Cleanup: Pull from Gmail used to save Gmail drafts as if they were
// received emails (Gmail search matches drafts; see keepAddedMessage). This asks Gmail about each
// saved email that could be one and deletes the rows Gmail still calls a draft. A draft never has
// the SENT label, so it was always saved as 'received': only those rows are checked. Deleting the
// EmailMessages row cascades to its body, files list and contact links.
//
// Gmail gives a draft a new id each time it is saved again, but keeps its Message-ID header. So
// when a row's id is gone, the mailbox is searched for its Message-ID: still a draft there, it is
// deleted like the others. Emails Gmail no longer has at all (a draft since discarded, or a real
// email someone deleted) cannot be told apart, so they are only counted and listed, never deleted.

/** Emails per call: about 100 Gmail lookups, 8 at a time, well inside the 60 seconds allowed. */
export const CLEANUP_BATCH = 100;
const CONCURRENCY = 8;

export type CleanupCandidate = {
  id: string;
  mailbox: string;
  google_id: string;
  /** The Message-ID header, kept when a draft is saved again under a new Gmail id. */
  google_message_id: string | null;
  subject: string | null;
  to_addresses: string | null;
  date: string | null;
};

export type FoundDraft = Omit<CleanupCandidate, "google_id" | "google_message_id">;

export type DraftCleanupResult = {
  checked: number;
  /** Rows Gmail calls a draft: deleted, or only listed when `dryRun`. */
  drafts: FoundDraft[];
  deleted: number;
  /** Ids Gmail no longer has: left alone. */
  gone: string[];
  failed: { id: string; error: string }[];
  /** Pass back as `after` for the next batch; null when every row has been checked. */
  nextAfter: string | null;
  /** Rows still to check after this batch. */
  remaining: number;
};

/** The database calls the cleanup makes, so tests can stand in for them. */
export type CleanupStore = {
  next(after: string | null, limit: number): Promise<{ rows: CleanupCandidate[]; total: number }>;
  remove(ids: string[]): Promise<void>;
};

/** What Gmail says about one message: its labels, or "gone". The real one is gmailLabelLookup. */
export type LabelLookup = (row: {
  mailbox: string;
  google_id: string;
  google_message_id: string | null;
}) => Promise<string[] | "gone">;

/**
 * A Message-ID made safe to search with `rfc822msgid:`, without its angle brackets, or null when it
 * holds anything that could be read as a Gmail search operator (spaces, quotes, braces, brackets).
 */
export function searchableMessageId(messageId: string | null): string | null {
  const bare = messageId?.trim().replace(/^<|>$/g, "") ?? "";
  return /^[A-Za-z0-9._%+=$#!&*\/?^~-]+@[A-Za-z0-9._%+=$#!&*\/?^~-]+$/.test(bare) ? bare : null;
}

export function supabaseCleanupStore(admin: SupabaseClient<any>): CleanupStore {
  return {
    async next(after, limit) {
      let query = admin
        .from("EmailMessages")
        .select("id, mailbox, google_id, google_message_id, subject, to_addresses, date", {
          count: "exact",
        })
        .eq("direction", "received")
        .not("google_id", "is", null)
        .or("status.eq.success,status.is.null")
        .order("id", { ascending: true })
        .limit(limit);
      if (after) query = query.gt("id", after);
      const { data, error, count } = await query;
      if (error) throw new Error(error.message);
      return { rows: (data ?? []) as CleanupCandidate[], total: count ?? 0 };
    },
    async remove(ids) {
      if (ids.length === 0) return;
      const { error } = await admin.from("EmailMessages").delete().in("id", ids);
      if (error) throw new Error(error.message);
    },
  };
}

/** Looks labels up in each row's own mailbox, one token per mailbox per batch. */
export function gmailLabelLookup(): LabelLookup {
  const tokens = new Map<string, Promise<string>>();
  const tokenFor = (mailbox: string) => {
    if (!tokens.has(mailbox)) {
      tokens.set(
        mailbox,
        getDelegatedAccessToken({ subject: mailbox, scopes: [GMAIL_READONLY_SCOPE] }),
      );
    }
    return tokens.get(mailbox)!;
  };
  // 404: not in that mailbox any more. 400: an id Gmail cannot read.
  const isGone = (error: unknown) =>
    error instanceof GmailApiError && (error.status === 404 || error.status === 400);

  return async (row) => {
    const token = await tokenFor(row.mailbox);
    try {
      return await getMessageLabels(token, row.google_id);
    } catch (error) {
      if (!isGone(error)) throw error;
    }

    // The id is gone: a draft saved again since has a new id but the same Message-ID.
    const messageId = searchableMessageId(row.google_message_id);
    if (!messageId) return "gone";
    const { ids } = await listMessageIds(token, `rfc822msgid:${messageId}`, 5);
    const found: string[][] = [];
    for (const id of ids) {
      try {
        found.push(await getMessageLabels(token, id));
      } catch (error) {
        if (!isGone(error)) throw error;
      }
    }
    if (found.length === 0) return "gone";
    // A draft only when every copy found is one: a real copy alongside means the row is kept.
    if (found.every((labels) => labels.includes("DRAFT"))) return ["DRAFT"];
    return [...new Set(found.flat())].filter((label) => label !== "DRAFT");
  };
}

/** Checks the next batch of rows after `after` and deletes the drafts, unless `dryRun`. */
export async function runDraftCleanup(params: {
  store: CleanupStore;
  lookup: LabelLookup;
  after: string | null;
  dryRun: boolean;
  limit?: number;
}): Promise<DraftCleanupResult> {
  const { store, lookup, after, dryRun } = params;
  const limit = params.limit ?? CLEANUP_BATCH;
  const { rows, total } = await store.next(after, limit);

  const result: DraftCleanupResult = {
    checked: rows.length,
    drafts: [],
    deleted: 0,
    gone: [],
    failed: [],
    nextAfter: rows.length === limit ? rows[rows.length - 1].id : null,
    remaining: Math.max(0, total - rows.length),
  };

  await mapWithConcurrency(rows, CONCURRENCY, async (row) => {
    try {
      const labels = await lookup(row);
      if (labels === "gone") result.gone.push(row.id);
      else if (labels.includes("DRAFT")) {
        const { google_id: _, google_message_id: __, ...draft } = row;
        result.drafts.push(draft);
      }
    } catch (error) {
      result.failed.push({ id: row.id, error: error instanceof Error ? error.message : "Failed." });
    }
  });

  if (!dryRun && result.drafts.length > 0) {
    await store.remove(result.drafts.map((d) => d.id));
    result.deleted = result.drafts.length;
  }
  return result;
}
