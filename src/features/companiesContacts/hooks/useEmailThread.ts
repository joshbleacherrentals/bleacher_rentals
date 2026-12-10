"use client";

import { useEffect, useMemo, useState } from "react";
import type { Expression, SqlBool } from "kysely";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { draftFromRow, type SavedDraft } from "../logic/emailDraft";
import { storedToActivityEmail, type ActivityEmail } from "../logic/emailActivity";
import { selectThread, threadKeysOf, type ThreadKeys, type ThreadRow } from "../logic/emailThread";

const threadRows = () =>
  db
    .selectFrom("EmailMessages")
    .select([
      "id",
      "mailbox",
      "google_message_id",
      "google_thread_id",
      "google_in_reply_to",
      "google_references",
      "from_address",
      "to_addresses",
      "cc_addresses",
      "subject",
      "date",
      "snippet",
      "direction",
      "status",
      "error_text",
      "draft_mode",
      "draft_text",
      "draft_bcc",
      "draft_signature",
    ]);

/** A thread's row, with what a draft keeps (only the signed-in user's own drafts are ever here). */
type DraftFields = {
  draft_mode: string | null;
  draft_text: string | null;
  draft_bcc: string | null;
  draft_signature: number | null;
};
// Spelled out as one object type, which the typed query's exact-match check needs.
type ThreadRowWithDraft = { [K in keyof (ThreadRow & DraftFields)]: (ThreadRow & DraftFields)[K] };

/**
 * An email of a thread: what a row shows, plus the headers as saved: the addresses, for the details
 * that drop down from its "To" line (Bcc is not among them: it is not saved), and what a reply to
 * it needs to be threaded under it (see emailReply.ts). Empty strings when a header was not saved.
 */
export type ThreadMessage = ActivityEmail & {
  fromHeader: string;
  toHeader: string;
  ccHeader: string;
  /** The subject as saved: the row's `subject` says "(no subject)" when there is none. */
  subjectHeader: string;
  /** Its Message-ID, and the Message-IDs before it in the conversation. */
  messageIdHeader: string;
  referencesHeader: string;
  /** The mailbox this copy is in and Gmail's thread id for it there. */
  mailbox: string;
  gmailThreadId: string;
  /** The signed-in user's draft, as the box opens it again; null for any other email. */
  draft: SavedDraft | null;
};

/**
 * The saved emails in the same conversation as `emailMessageUuid` (itself included), oldest first.
 * Only emails already in the local database are listed. Reactive, so a newly saved email joins the
 * thread by itself. Bodies are not read here: each email loads its own when it is opened.
 */
export function useEmailThread(emailMessageUuid: string): {
  messages: ThreadMessage[];
  isLoading: boolean;
} {
  // First the opened email, to learn what its thread is called.
  const openedCompiled = useMemo(
    () => threadRows().where("id", "=", emailMessageUuid).compile(),
    [emailMessageUuid],
  );
  const { data: openedData, isLoading: openedLoading } = useTypedQuery(
    openedCompiled,
    expect<ThreadRowWithDraft>(),
  );
  const opened = openedData?.[0] ?? null;

  // Then everything tied to it. The keys start as the opened email's root and Gmail thread, and
  // widen to those of everything found, until a lookup finds nothing new (selectThread follows the
  // same links, so it decides what is in). Usually one widening, when a mail client restarted the
  // References chain part-way through a conversation.
  const openedKeys = useMemo(() => (opened ? threadKeysOf([opened]) : null), [opened]);
  const [widened, setWidened] = useState<{ for: string; keys: ThreadKeys } | null>(null);
  const keys = widened?.for === emailMessageUuid ? widened.keys : openedKeys;
  const keysId = keys ? JSON.stringify(keys) : "";

  // LIKE over-fetches (a `_` in an ID matches any character) and selectThread keeps only the exact
  // matches.
  const threadCompiled = useMemo(
    () =>
      threadRows()
        .where((eb) => {
          const conditions: Expression<SqlBool>[] = [eb("id", "=", emailMessageUuid)];
          for (const root of keys?.roots ?? []) {
            const pattern = `%${root}%`;
            conditions.push(
              eb("google_message_id", "like", pattern),
              eb("google_in_reply_to", "like", pattern),
              eb("google_references", "like", pattern),
            );
          }
          for (const { mailbox, threadId } of keys?.gmailThreads ?? []) {
            conditions.push(
              eb.and([eb("mailbox", "=", mailbox), eb("google_thread_id", "=", threadId)]),
            );
          }
          return eb.or(conditions);
        })
        .compile(),
    // `keysId` stands for `keys`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [emailMessageUuid, keysId],
  );
  const { data, isLoading } = useTypedQuery(threadCompiled, expect<ThreadRowWithDraft>());

  const thread = useMemo(
    () => selectThread(emailMessageUuid, data ?? []),
    [data, emailMessageUuid],
  );

  // Widen when what was found is tied to more than was looked up.
  const foundKeys = useMemo(() => (thread.length > 0 ? threadKeysOf(thread) : null), [thread]);
  const foundId = foundKeys ? JSON.stringify(foundKeys) : "";
  useEffect(() => {
    if (foundKeys && foundId !== keysId && covers(foundKeys, keys)) {
      setWidened({ for: emailMessageUuid, keys: foundKeys });
    }
    // `foundId` and `keysId` stand for the keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foundId, keysId, emailMessageUuid]);

  const messages = useMemo(
    () =>
      thread.map((row) => ({
        ...storedToActivityEmail(row),
        fromHeader: row.from_address ?? "",
        toHeader: row.to_addresses ?? "",
        ccHeader: row.cc_addresses ?? "",
        subjectHeader: row.subject ?? "",
        messageIdHeader: row.google_message_id ?? "",
        referencesHeader: row.google_references ?? "",
        mailbox: row.mailbox ?? "",
        gmailThreadId: row.google_thread_id ?? "",
        draft: draftFromRow(row),
      })),
    [thread],
  );
  return { messages, isLoading: openedLoading || isLoading };
}

/** Whether `found` has every key of `looked` (and so is a widening, never a narrowing). */
function covers(found: ThreadKeys, looked: ThreadKeys | null): boolean {
  if (!looked) return true;
  const roots = new Set(found.roots);
  const threads = new Set(found.gmailThreads.map((t) => `${t.mailbox}|${t.threadId}`));
  return (
    looked.roots.every((root) => roots.has(root)) &&
    looked.gmailThreads.every((t) => threads.has(`${t.mailbox}|${t.threadId}`))
  );
}
