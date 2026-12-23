import type { SupabaseClient } from "@supabase/supabase-js";
import * as postmark from "postmark";
import { guardUserRecipients } from "@/features/devEmailAllowlist/server/guardRecipients";
import type { Database } from "../../../../database.types";
import { buildMissedEmail, type MissedMessage } from "../utils/missedEmail";
import { chatName, conversationKinds } from "../kinds";

type Claim = { message_id: string; user_uuid: string };
type Send = (
  messages: postmark.Models.Message[],
) => Promise<{ ErrorCode: number; Message: string }[]>;

function must<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

/**
 * Emails each person the mentions and replies they have not read for an hour, once (spec 01 §16).
 * They are claimed first, so two runs never send the same one, and given back when sending fails.
 */
export async function sendMissedEmails(
  supabase: SupabaseClient<Database>,
  { from, appUrl, send }: { from: string; appUrl: string; send: Send },
): Promise<{ emails: number; failed: number }> {
  const claims = must<Claim[]>(await supabase.rpc("claim_conversation_missed_messages"));
  if (claims.length === 0) return { emails: 0, failed: 0 };

  let results: { ErrorCode: number; Message: string }[];
  try {
    const emails = await emailsFor(supabase, claims, from, appUrl);
    results = emails.length > 0 ? await send(emails) : [];
  } catch (err: unknown) {
    for (const { message_id, user_uuid } of claims) {
      await supabase
        .from("ConversationMissedEmails")
        .delete()
        .eq("message_id", message_id)
        .eq("user_uuid", user_uuid);
    }
    throw err;
  }
  // One address refused (it bounced before, say): trying again would not help.
  const failed = results.filter((r) => r.ErrorCode !== 0);
  for (const { Message } of failed) console.error("[missed-mentions] not sent:", Message);
  return { emails: results.length - failed.length, failed: failed.length };
}

async function emailsFor(
  supabase: SupabaseClient<Database>,
  claims: Claim[],
  from: string,
  appUrl: string,
): Promise<postmark.Models.Message[]> {
  const messageIds = [...new Set(claims.map((c) => c.message_id))];
  const messages = must(
    await supabase
      .from("ConversationMessages")
      .select("id, conversation_uuid, user_uuid, body, gif_url, gif_title, created_at")
      .in("id", messageIds)
      .order("created_at"),
  );
  const chatIds = [...new Set(messages.map((m) => m.conversation_uuid))];
  const userIds = [
    ...new Set([
      ...claims.map((c) => c.user_uuid),
      ...messages.flatMap((m) => (m.user_uuid ? [m.user_uuid] : [])),
    ]),
  ];
  const [files, events, tasks, users] = await Promise.all([
    supabase
      .from("ConversationMessageAttachments")
      .select("message_id, file_name, content_type")
      .in("message_id", messageIds)
      .is("deleted_at", null)
      .order("created_at")
      .then(must),
    supabase
      .from("Events")
      .select("conversation_uuid, event_name")
      .in("conversation_uuid", chatIds)
      .then(must),
    supabase
      .from("RoadmapTasks")
      .select("conversation_uuid, title")
      .in("conversation_uuid", chatIds)
      .then(must),
    supabase.from("Users").select("id, first_name, last_name, email").in("id", userIds).then(must),
  ]);

  const names = new Map<string | null, string>([
    ...events.map(
      (e) =>
        [
          e.conversation_uuid,
          chatName("event", e.event_name?.trim() || conversationKinds.event.untitled),
        ] as const,
    ),
    ...tasks.map(
      (t) =>
        [
          t.conversation_uuid,
          chatName("backlog", t.title?.trim() || conversationKinds.backlog.untitled),
        ] as const,
    ),
  ]);
  const nameOf = (id: string | null) => {
    const user = users.find((u) => u.id === id);
    const names = [user?.first_name, user?.last_name].map((name) => name?.trim());
    return names.filter(Boolean).join(" ") || "Someone";
  };

  const recipients = users.filter(
    (u) => Boolean(u.email) && claims.some((c) => c.user_uuid === u.id),
  );
  // Development only: drops anyone who is not on the allowed emails list.
  const { allowed } = await guardUserRecipients(supabase, recipients);

  return allowed.map((user) => {
    const mine = new Set(claims.filter((c) => c.user_uuid === user.id).map((c) => c.message_id));
    const missed = messages
      .filter((m) => mine.has(m.id))
      .map<MissedMessage>((m) => ({
        conversationUuid: m.conversation_uuid,
        chatName: names.get(m.conversation_uuid) ?? "a chat",
        senderName: nameOf(m.user_uuid),
        body: m.body ?? "",
        gifTitle: m.gif_url ? (m.gif_title ?? "") : null,
        files: files
          .filter((f) => f.message_id === m.id)
          .map((f) => ({ fileName: f.file_name, contentType: f.content_type })),
      }));
    const { subject, html, text } = buildMissedEmail(missed, appUrl);
    return {
      From: from,
      To: user.email!,
      Subject: subject,
      HtmlBody: html,
      TextBody: text,
      MessageStream: "outbound",
    };
  });
}
