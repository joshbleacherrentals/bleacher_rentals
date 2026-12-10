import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  copyKey,
  planContactEmailSave,
} from "@/features/companiesContacts/logic/planContactEmailSave";
import { checkBlockedCustomerEmail, type BlockedCheck } from "./blockedEmails";
import {
  isSafeSearchAddress,
  MAX_LIMIT,
  pullContactEmails,
  type ContactEmail,
} from "./contactEmails";
import { resolveDomainMailboxes } from "./domainMailboxes";
import { fillEmailDetails, supabaseDetailsStore, targetsWithoutDetails } from "./emailDetails";
import { supabaseEmailStore, type EmailStore } from "./saveSyncedEmails";

// A contact's email history: everything exchanged with their address in every company mailbox,
// saved for them once per address, on the server. New emails reach a contact by themselves (Gmail
// push and the daily sync); this brings the ones from before the contact existed or before their
// email changed. Contacts.emails_pulled_address records which address is done (see 20261209120000),
// so a new contact, a changed email and every contact from before all need the same one pull, and
// a run that stops part-way skips the contacts it finished. Nobody has to press anything: a contact
// is pulled when it is saved (POST /api/gmail/contact-history), by a daily sweep, and by the
// backfill page.

/** Pages of up to 500 per mailbox before a contact counts as done: 2,000 emails with one mailbox. */
const MAX_PAGES = 4;
const LOOKUP_CHUNK = 100;
const INSERT_CHUNK = 100;

export type HistoryContact = { id: string; email: string };

export type ContactPullResult =
  | { status: "pulled"; emailsAdded: number; linksAdded: number; newEmailIds: string[] }
  /** A company address or one on Blocked Emails: nothing is saved, and it counts as done. */
  | { status: "blocked" }
  | { status: "failed"; error: string };

/** What a pull reads and writes. The real one is supabaseHistoryStore; tests use their own. */
export type HistoryStore = Pick<EmailStore, "findLinkedIds" | "insertEmails" | "insertLinks"> & {
  /** Saved copies with one of these Gmail ids, in any mailbox. */
  findCopies(googleIds: string[]): Promise<{ id: string; mailbox: string; google_id: string }[]>;
  /** Records the address as done, unless the contact's email changed meanwhile. */
  markPulled(contactUuid: string, address: string): Promise<void>;
};

export type HistoryDeps = {
  store: HistoryStore;
  isBlocked: (address: string) => Promise<BlockedCheck>;
  /** Everything with `address` in every mailbox, merged (one entry per email, all its copies). */
  search: (address: string) => Promise<ContactEmail[]>;
  now: () => string;
  newId: () => string;
};

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Pulls one contact's history and saves it: an email row for every mailbox copy not saved yet and
 * one link from the contact to each email, exactly as the contact page's Pull from Gmail does
 * (planContactEmailSave). Then marks the address done. Bodies are not read here; the caller fills
 * them for `newEmailIds` while it has time, and the rest load when opened.
 */
export async function pullContactHistory(
  deps: HistoryDeps,
  contact: HistoryContact,
): Promise<ContactPullResult> {
  const address = contact.email.trim().toLowerCase();
  try {
    if (!isSafeSearchAddress(address)) {
      // Not an address Gmail can be searched for: nothing to pull, ever.
      await deps.store.markPulled(contact.id, address);
      return { status: "blocked" };
    }
    const check = await deps.isBlocked(address);
    if (check.status === "unreadable") {
      return { status: "failed", error: `Could not read Blocked Emails: ${check.message}` };
    }
    if (check.status === "blocked") {
      await deps.store.markPulled(contact.id, address);
      return { status: "blocked" };
    }

    const emails = await deps.search(address);

    const googleIds = [...new Set(emails.flatMap((e) => e.copies.map((c) => c.id)))];
    const savedCopies = new Map<string, string>();
    for (const part of chunks(googleIds, LOOKUP_CHUNK)) {
      for (const copy of await deps.store.findCopies(part)) {
        savedCopies.set(copyKey(copy.mailbox, copy.google_id), copy.id);
      }
    }
    const linkedIds = new Set<string>();
    for (const part of chunks([...savedCopies.values()], LOOKUP_CHUNK)) {
      for (const id of await deps.store.findLinkedIds(contact.id, part)) linkedIds.add(id);
    }

    const { newEmails, newLinks } = planContactEmailSave({
      contactUuid: contact.id,
      emails,
      savedCopies,
      linkedIds,
      now: deps.now(),
      newId: deps.newId,
    });
    // Emails before links, since a link points at an email.
    for (const part of chunks(newEmails, INSERT_CHUNK)) await deps.store.insertEmails(part);
    for (const part of chunks(newLinks, INSERT_CHUNK)) await deps.store.insertLinks(part);

    await deps.store.markPulled(contact.id, address);
    return {
      status: "pulled",
      emailsAdded: newEmails.length,
      linksAdded: newLinks.length,
      newEmailIds: newEmails.map((row) => row.id),
    };
  } catch (error: any) {
    return { status: "failed", error: String(error?.message ?? error) };
  }
}

/** Merges searches of the same address: one entry per email, every copy once. */
export function mergeContactEmails(lists: ContactEmail[][]): ContactEmail[] {
  const byKey = new Map<string, ContactEmail>();
  for (const email of lists.flat()) {
    const key =
      email.messageId?.trim().toLowerCase() || `${email.copies[0]?.mailbox}:${email.copies[0]?.id}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...email, copies: [...email.copies] });
      continue;
    }
    for (const copy of email.copies) {
      if (!existing.copies.some((c) => c.mailbox === copy.mailbox && c.id === copy.id)) {
        existing.copies.push(copy);
      }
    }
    if (email.direction === "sent") existing.direction = "sent";
  }
  return [...byKey.values()].sort((a, b) => (b.internalDate ?? 0) - (a.internalDate ?? 0));
}

/**
 * The real search: every mailbox, 500 at a time, paging back in the mailboxes that have more, up to
 * MAX_PAGES. A mailbox that fails (Gmail rate-limiting a big run, a token that would not come)
 * fails the whole search, so the contact is not marked done with that mailbox's emails missing:
 * it is tried again by the next batch, run or sweep.
 */
export function searchEveryMailbox(mailboxes: string[]) {
  return async (address: string): Promise<ContactEmail[]> => {
    const lists: ContactEmail[][] = [];
    const failedIn = (results: { mailbox: string; error?: string }[]) => {
      const failed = results.filter((m) => m.error);
      if (failed.length > 0) {
        throw new Error(
          `Gmail could not search ${failed.map((m) => `${m.mailbox} (${m.error})`).join(", ")}`,
        );
      }
    };
    let page = await pullContactEmails({ address, mailboxes, limit: MAX_LIMIT });
    failedIn(page.mailboxes);
    lists.push(page.messages);
    for (let i = 1; i < MAX_PAGES; i++) {
      const more = page.mailboxes.filter((m) => m.hasMore && m.nextBefore !== null);
      if (more.length === 0) break;
      const pages = await Promise.all(
        more.map((m) =>
          pullContactEmails({
            address,
            mailboxes: [m.mailbox],
            limit: MAX_LIMIT,
            before: String(m.nextBefore),
          }),
        ),
      );
      failedIn(pages.flatMap((p) => p.mailboxes));
      lists.push(...pages.map((p) => p.messages));
      page = { ...page, mailboxes: pages.flatMap((p) => p.mailboxes) };
    }
    return mergeContactEmails(lists);
  };
}

/** The store for the real database, through the service-role client (row-level security off). */
export function supabaseHistoryStore(admin: SupabaseClient<any>): HistoryStore {
  const base = supabaseEmailStore(admin);
  return {
    findLinkedIds: base.findLinkedIds,
    insertEmails: base.insertEmails,
    insertLinks: base.insertLinks,
    async findCopies(googleIds) {
      const { data, error } = await admin
        .from("EmailMessages")
        .select("id, mailbox, google_id")
        .in("google_id", googleIds);
      if (error) throw new Error(error.message);
      return (data as { id: string; mailbox: string | null; google_id: string | null }[]).filter(
        (row): row is { id: string; mailbox: string; google_id: string } =>
          !!row.mailbox && !!row.google_id,
      );
    },
    async markPulled(contactUuid, address) {
      const { error } = await admin.rpc("mark_contact_emails_pulled", {
        p_contact: contactUuid,
        p_address: address,
      });
      if (error) throw new Error(error.message);
    },
  };
}

export type HistoryBatchResult = {
  pulled: number;
  blocked: number;
  failed: { id: string; error: string }[];
  emailsAdded: number;
  bodiesSaved: number;
  /** Contacts still needing a pull after this batch, failures included. */
  remaining: number;
};

/** How long a batch keeps starting new contacts, then how long it keeps saving their bodies. */
export const HISTORY_CONTACTS_BUDGET_MS = 25_000;
export const HISTORY_BODIES_BUDGET_MS = 42_000;

/**
 * Pulls contacts that need it, one after another, until HISTORY_CONTACTS_BUDGET_MS has passed, then
 * saves the new emails' bodies until HISTORY_BODIES_BUDGET_MS (both from `startedAt`), inside a
 * 60-second route. `only` limits it to these contacts (a contact just saved); otherwise it takes
 * the next ones needing a pull, newest first, leaving out `skip`.
 */
export async function runContactHistoryBatch(
  admin: SupabaseClient<any>,
  params: { only?: string[]; skip?: string[]; startedAt?: number },
): Promise<HistoryBatchResult> {
  const startedAt = params.startedAt ?? Date.now();
  const skip = params.skip ?? [];
  const result: HistoryBatchResult = {
    pulled: 0,
    blocked: 0,
    failed: [],
    emailsAdded: 0,
    bodiesSaved: 0,
    remaining: 0,
  };

  // Asked of Google only once there is a contact to pull, so a call with nothing to do is cheap.
  let mailboxes: Promise<string[]> | null = null;
  const everyMailbox = () =>
    (mailboxes ??= resolveDomainMailboxes({ source: "directory" }).then((r) => {
      if (r.mailboxes.length === 0) throw new Error("No mailboxes were found to search");
      return r.mailboxes;
    }));

  const blockedCache = new Map<string, Promise<BlockedCheck>>();
  const deps: HistoryDeps = {
    store: supabaseHistoryStore(admin),
    isBlocked: (address) => {
      let check = blockedCache.get(address);
      if (!check) {
        check = checkBlockedCustomerEmail(admin, address);
        blockedCache.set(address, check);
      }
      return check;
    },
    search: async (address) => searchEveryMailbox(await everyMailbox())(address),
    now: () => new Date().toISOString(),
    newId: () => crypto.randomUUID(),
  };

  const newEmailIds: string[] = [];
  const tried = new Set(skip);
  while (Date.now() - startedAt < HISTORY_CONTACTS_BUDGET_MS) {
    let next: HistoryContact[];
    if (params.only) {
      next = await neededAmong(
        admin,
        params.only.filter((id) => !tried.has(id)),
      );
    } else {
      const { data, error } = await admin.rpc("contacts_needing_email_pull", {
        p_limit: 10,
        p_skip: [...tried],
      });
      if (error) throw new Error(error.message);
      next = data as HistoryContact[];
    }
    if (next.length === 0) break;

    for (const contact of next) {
      if (Date.now() - startedAt >= HISTORY_CONTACTS_BUDGET_MS) break;
      tried.add(contact.id);
      const pulled = await pullContactHistory(deps, contact);
      if (pulled.status === "pulled") {
        result.pulled++;
        result.emailsAdded += pulled.emailsAdded;
        newEmailIds.push(...pulled.newEmailIds);
      } else if (pulled.status === "blocked") {
        result.blocked++;
      } else {
        result.failed.push({ id: contact.id, error: pulled.error });
      }
    }
  }

  if (newEmailIds.length > 0) {
    const targets = await targetsWithoutDetails(admin, newEmailIds);
    const bodies = await fillEmailDetails({
      targets,
      store: supabaseDetailsStore(admin),
      concurrency: 6,
      stopAt: startedAt + HISTORY_BODIES_BUDGET_MS,
    });
    result.bodiesSaved = bodies.saved + bodies.gone;
  }

  if (params.only) {
    result.remaining = (await neededAmong(admin, params.only)).length;
  } else {
    const { data, error } = await admin.rpc("count_contacts_needing_email_pull");
    if (error) throw new Error(error.message);
    result.remaining = Number(data ?? 0);
  }
  return result;
}

/** Of these contacts, the ones still needing a pull, with their address as the pull uses it. */
async function neededAmong(admin: SupabaseClient<any>, ids: string[]): Promise<HistoryContact[]> {
  if (ids.length === 0) return [];
  const { data, error } = await admin
    .from("Contacts")
    .select("id, email, emails_pulled_address")
    .in("id", ids)
    .eq("deleted", false);
  if (error) throw new Error(error.message);
  return (data as { id: string; email: string | null; emails_pulled_address: string | null }[])
    .map((row) => ({ ...row, email: row.email?.trim().toLowerCase() ?? "" }))
    .filter((row) => row.email && row.email !== row.emails_pulled_address)
    .map(({ id, email }) => ({ id, email }));
}
