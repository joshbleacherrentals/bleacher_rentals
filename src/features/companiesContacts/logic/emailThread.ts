// Which saved emails belong to the same conversation as one that is open. Only emails already saved
// (the ones that involve the contact) are considered, never the whole Gmail thread, so what the
// Blocked Emails list and the contact search keep out of the database stays out of a thread.
//
// An email's Message-ID is its own name tag, shared by every mailbox's copy. Its References header
// lists the name tags of everything before it, starting with the email that began the conversation,
// so that first one is the same on every reply and names the thread.

/** The columns of EmailMessages that decide a thread, plus what a row of the thread shows. */
export type ThreadRow = {
  id: string;
  mailbox: string | null;
  google_message_id: string | null;
  google_thread_id: string | null;
  google_in_reply_to: string | null;
  google_references: string | null;
  from_address: string | null;
  to_addresses: string | null;
  cc_addresses: string | null;
  subject: string | null;
  date: string | null;
  snippet: string | null;
  direction: string | null;
  /** Null on a row a pull saved on this device, until the server's default syncs back: a normal email. */
  status: string | null;
  error_text: string | null;
};

type HeaderIds = Pick<ThreadRow, "google_message_id" | "google_in_reply_to" | "google_references">;

/** The Message-IDs in a header such as `<a@x> <b@x>`, lowercased, in order. */
export function messageIdsIn(header: string | null | undefined): string[] {
  if (!header) return [];
  const bracketed = header.match(/<[^>\s]+>/g);
  if (bracketed) return bracketed.map((id) => id.toLowerCase());
  const bare = header.trim().toLowerCase();
  return bare ? [bare] : [];
}

/**
 * The Message-ID of the email that started this one's thread: the first in References, else the
 * email it replies to, else itself. Null for an email saved without any of them.
 */
export function threadRoot(row: HeaderIds): string | null {
  return (
    messageIdsIn(row.google_references)[0] ??
    messageIdsIn(row.google_in_reply_to)[0] ??
    messageIdsIn(row.google_message_id)[0] ??
    null
  );
}

const timeOf = (row: ThreadRow) => {
  const time = row.date ? Date.parse(row.date) : NaN;
  return Number.isNaN(time) ? -Infinity : time;
};

/** A Gmail thread is only a thread inside one mailbox, so it is named by both. */
const gmailThreadOf = (row: Pick<ThreadRow, "mailbox" | "google_thread_id">) =>
  row.mailbox && row.google_thread_id ? `${row.mailbox}|${row.google_thread_id}` : null;

/** What ties rows to a thread: their roots, and their Gmail threads (as `mailbox|thread id`). */
export type ThreadKeys = { roots: string[]; gmailThreads: { mailbox: string; threadId: string }[] };

/** The roots and Gmail threads of `rows`, each once, sorted: what to look up to widen a thread. */
export function threadKeysOf(rows: ThreadRow[]): ThreadKeys {
  const roots = new Set<string>();
  const gmailThreads = new Map<string, { mailbox: string; threadId: string }>();
  for (const row of rows) {
    const root = threadRoot(row);
    if (root) roots.add(root);
    const key = gmailThreadOf(row);
    if (key) gmailThreads.set(key, { mailbox: row.mailbox!, threadId: row.google_thread_id! });
  }
  return {
    roots: [...roots].sort(),
    gmailThreads: [...gmailThreads.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([, v]) => v),
  };
}

/**
 * The emails of `openedId`'s thread out of `rows`, oldest first. Two emails are in one thread when
 * they share a root, or sit in the same Gmail thread of the same mailbox (Gmail's thread ids belong
 * to one mailbox, so they are never compared across mailboxes), and that is followed as far as it
 * goes: an email joined through its Gmail thread brings its own root's emails, and so on. So the
 * thread is the same whichever of its emails is opened, even when a mail client restarted the
 * References chain part-way, or the emails were saved before the headers were kept. An email in
 * several mailboxes is listed once, as the opened copy if it is that one. Empty when the opened
 * email is not among `rows`.
 */
export function selectThread(openedId: string, rows: ThreadRow[]): ThreadRow[] {
  const opened = rows.find((row) => row.id === openedId);
  if (!opened) return [];

  const roots = new Set<string>();
  const gmailThreads = new Set<string>();
  const inThread: ThreadRow[] = [];
  const taken = new Set<string>();
  const take = (row: ThreadRow) => {
    taken.add(row.id);
    inThread.push(row);
    const root = threadRoot(row);
    if (root) roots.add(root);
    const thread = gmailThreadOf(row);
    if (thread) gmailThreads.add(thread);
  };

  take(opened);
  for (let grew = true; grew; ) {
    grew = false;
    for (const row of rows) {
      if (taken.has(row.id)) continue;
      const root = threadRoot(row);
      const thread = gmailThreadOf(row);
      if ((root !== null && roots.has(root)) || (thread !== null && gmailThreads.has(thread))) {
        take(row);
        grew = true;
      }
    }
  }

  // One entry per email: the opened copy, else the copy with the lowest id.
  const byEmail = new Map<string, ThreadRow>();
  for (const row of [...inThread].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const key = messageIdsIn(row.google_message_id)[0] ?? `row:${row.id}`;
    const kept = byEmail.get(key);
    if (!kept || row.id === opened.id) byEmail.set(key, row);
  }

  return [...byEmail.values()].sort(
    (a, b) => timeOf(a) - timeOf(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
