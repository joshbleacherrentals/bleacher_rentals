import type { SupabaseClient } from "@supabase/supabase-js";
import { FINANCE_EMAIL } from "@/features/automaticEmails/server/sendTriggerEmail";
import { guardEmailRecipients } from "@/features/devEmailAllowlist/server/guardRecipients";
import {
  getDelegatedAccessToken,
  GMAIL_SEND_SCOPE,
} from "@/features/gmail-integration/server/delegatedAuth";
import { sendRawMessage } from "@/features/gmail-integration/server/gmailMessages";
import { supabaseNoticeStore } from "./lockedEditNotice";

/** What both routes that email finance about a locked work tracker are built from. */
export function lockedEditNoticeDeps(admin: SupabaseClient<any>) {
  return {
    store: supabaseNoticeStore(admin),
    financeEmail: FINANCE_EMAIL,
    guard: async (to: string) => {
      const guarded = await guardEmailRecipients(admin, { to });
      return { to: guarded.to, blocked: guarded.blocked };
    },
    getAccessToken: (subject: string) =>
      getDelegatedAccessToken({ subject, scopes: [GMAIL_SEND_SCOPE] }),
    send: (accessToken: string, raw: string) => sendRawMessage(accessToken, raw),
  };
}
