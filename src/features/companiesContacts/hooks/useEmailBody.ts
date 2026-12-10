"use client";

import { useQuery } from "@tanstack/react-query";
import { useClerkSupabaseClient } from "@/utils/supabase/useClerkSupabaseClient";
import { pendingBody } from "../logic/pendingBodies";

export type EmailBody = { bodyText: string | null; bodyHtml: string | null };

/** How long an opened body stays in memory, so reopening it shows it at once. */
const KEEP_MS = 30 * 60 * 1000;

/**
 * An email's body. Bodies are not synced through PowerSync (they are big): one the server has saved
 * (`detailsId` set) is read straight from Supabase; one it has not is saved by the server now, from
 * Gmail (POST /api/gmail/email), and returned. An email just sent from this tab shows the text that
 * was typed until the server has saved it. A body never changes, so it is kept for the session.
 *
 * `body` is null while loading. Pass `enabled: false` to not load it yet.
 */
export function useEmailBody(
  email: { id: string; detailsId: string | null } | null,
  enabled = true,
): { body: EmailBody | null; error: string | null; retry: () => void } {
  const supabase = useClerkSupabaseClient();
  const typed = email && !email.detailsId ? pendingBody(email.id) : null;

  const query = useQuery({
    queryKey: ["email-body", email?.id, email?.detailsId ?? null],
    enabled: enabled && !!email && typed === null,
    staleTime: Infinity,
    gcTime: KEEP_MS,
    retry: false,
    queryFn: async (): Promise<EmailBody> => {
      if (email!.detailsId) {
        const { data, error } = await supabase
          .from("EmailMessageDetails")
          .select("body_text, body_html")
          .eq("id", email!.detailsId)
          .maybeSingle();
        if (error) throw new Error(error.message);
        if (data) return { bodyText: data.body_text, bodyHtml: data.body_html };
        // Not readable yet (just saved, or not this user's to read): let the server answer.
      }
      const res = await fetch("/api/gmail/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailMessageUuid: email!.id }),
      });
      const body: (EmailBody & { error?: string }) | null = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? `Could not load the email (${res.status}).`);
      return { bodyText: body?.bodyText ?? null, bodyHtml: body?.bodyHtml ?? null };
    },
  });

  if (typed !== null)
    return { body: { bodyText: typed.text, bodyHtml: typed.html }, error: null, retry: () => {} };
  return {
    body: query.data ?? null,
    error: query.error ? query.error.message : null,
    retry: () => void query.refetch(),
  };
}
