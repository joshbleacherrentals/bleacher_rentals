import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { checkBlockedCustomerEmail, type BlockedCheck } from "./blockedEmails";
import { getDelegatedAccessToken, GMAIL_READONLY_SCOPE } from "./delegatedAuth";
import { fillEmailDetails, supabaseDetailsStore, targetsWithoutDetails } from "./emailDetails";
import { supabaseSyncState, syncMailbox, type SyncOutcome } from "./mailboxSync";
import { saveSyncedEmails, supabaseEmailStore } from "./saveSyncedEmails";

/**
 * The Blocked Emails check, remembering its answers for as long as it is used: a sync looks at the
 * same few contact addresses again and again, and each check reads the whole list.
 */
export function cachedBlockedCheck(admin: SupabaseClient<any>) {
  const answers = new Map<string, Promise<BlockedCheck>>();
  return (address: string): Promise<BlockedCheck> => {
    let answer = answers.get(address);
    if (!answer) {
      answer = checkBlockedCustomerEmail(admin, address);
      answers.set(address, answer);
    }
    return answer;
  };
}

/** A token that acts as `mailbox` with read access: what both watching and syncing need. */
export function getMailboxToken(mailbox: string): Promise<string> {
  return getDelegatedAccessToken({ subject: mailbox, scopes: [GMAIL_READONLY_SCOPE] });
}

/**
 * Brings a mailbox up to date from Gmail, for real: its place is kept in GmailMailboxSync, the
 * emails that involve a contact are saved to Supabase (see saveSyncedEmails), and then their bodies
 * and files too (see emailDetails.ts), so opening one never waits for Gmail. Pass `accessToken`
 * when one is already in hand. A mailbox with no row yet is given one first, and starts from now.
 *
 * A body that cannot be saved is logged and left for the first open to fetch: the emails are saved
 * and the place has moved on, which matters more.
 */
export async function syncMailboxFromGmail(
  admin: SupabaseClient<any>,
  mailbox: string,
  options: { accessToken?: string; createRow?: boolean } = {},
): Promise<SyncOutcome> {
  const state = supabaseSyncState(admin);
  if (options.createRow) await state.ensure(mailbox);

  const emailStore = supabaseEmailStore(admin);
  const savedIds: string[] = [];
  const store = {
    ...emailStore,
    async insertEmails(rows: Parameters<typeof emailStore.insertEmails>[0]) {
      await emailStore.insertEmails(rows);
      savedIds.push(...rows.map((row) => row.id));
    },
  };
  const isBlocked = cachedBlockedCheck(admin);

  const outcome = await syncMailbox({
    mailbox,
    accessToken: options.accessToken ?? (await getMailboxToken(mailbox)),
    state,
    save: (emails) =>
      saveSyncedEmails({
        store,
        isBlocked,
        mailbox,
        emails,
        now: new Date().toISOString(),
        newId: () => crypto.randomUUID(),
      }),
  });

  if (savedIds.length > 0) {
    try {
      const filled = await fillEmailDetails({
        targets: await targetsWithoutDetails(admin, savedIds),
        store: supabaseDetailsStore(admin),
      });
      for (const failure of filled.failed) {
        console.error(`Gmail sync: could not save the body of ${failure.id}:`, failure.error);
      }
    } catch (error) {
      console.error(`Gmail sync: could not save the bodies of ${mailbox}'s new emails:`, error);
    }
  }
  return outcome;
}
