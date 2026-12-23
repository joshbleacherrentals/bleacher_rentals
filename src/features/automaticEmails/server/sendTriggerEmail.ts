import type { SupabaseClient } from "@supabase/supabase-js";
import * as postmark from "postmark";
import {
  buildQuoteDocumentData,
  type QuoteDocumentData,
} from "@/features/quotesAndBookings/pdf/quoteDocumentData";
import { getTrigger } from "@/features/automaticEmails/triggers";
import {
  buildVariableValues,
  recipientEmail,
  renderTemplate,
} from "@/features/automaticEmails/variables";
import { logEmailSend } from "./logEmailSend";
import type { EmailSender } from "./senderForClerkUser";
import { fetchTemplateOffices, type TemplateOffice } from "./templateOffices";
import {
  PAYMENT_MADE_AM,
  QUOTE_LOST_CLIENT,
  QUOTE_SIGNED_AM,
} from "@/features/automaticEmails/triggers";
import {
  ALLOWED_EMAILS_PATH,
  emailAddressOf,
  splitRecipients,
} from "@/features/devEmailAllowlist/logic/allowlist";
import { guardEmailRecipients } from "@/features/devEmailAllowlist/server/guardRecipients";

// `postmarkException` is set only when Postmark threw (it refused the message or could not be
// reached), so a caller that used to see that as a thrown error can still tell it apart from a
// "not sent" decision such as a missing template.
export type SendResult =
  | { sent: true; to: string }
  | { sent: false; reason: string; postmarkException?: true };

// Finance wants a copy of every account-manager notification for these two
// triggers. Hard-coded on purpose — this isn't a per-office setting yet.
export const FINANCE_EMAIL = "finance@bleacherrentals.com";
const FINANCE_CC_TRIGGERS = new Set([QUOTE_SIGNED_AM, PAYMENT_MADE_AM]);

/**
 * Dispatch one automatic-email trigger for a booking.
 *
 * Server-only (service-role client — bypasses RLS; PowerSync is client-side).
 * Resolves the event's sales office, finds the (office, trigger) binding, and
 * if it's active with a template, substitutes variables and sends via Postmark.
 *
 * Best-effort: callers should wrap in try/catch and never fail their flow on a
 * send problem.
 */
export type EmailAttachment = {
  name: string;
  content: Buffer;
  contentType: string;
};

type ResolveOpts = {
  supabaseAdmin: SupabaseClient<any>;
  trigger: string;
  eventId: string;
  docData?: QuoteDocumentData | null;
  origin?: string;
  payment?: { amountPaidCents?: number; amountDueCents?: number; dueDate?: string };
  recipientOverride?: string;
  // The person who pressed the button. A client-facing email then goes out as them; without it
  // (automatic emails, nobody pressed anything) it goes out as the event's account manager.
  sender?: EmailSender;
  // The office whose template to use when the event has no sales office. "Quote lost" email only.
  templateOfficeId?: string | null;
};

export type ResolvedTriggerEmail = {
  templateId: string;
  from: string;
  to: string;
  cc: string | null;
  subject: string;
  htmlBody: string;
  storedAttachmentRows: {
    id: string;
    file_name: string;
    storage_path: string;
    mime_type: string | null;
    file_size_bytes?: number | null;
  }[];
  docData: QuoteDocumentData;
  // Set only when the event has no sales office: the offices to choose from, and the one used.
  templateOffices: { options: TemplateOffice[]; selectedId: string } | null;
};

export type ResolveResult =
  | { ok: true; email: ResolvedTriggerEmail }
  | { ok: false; reason: string; templateId: string | null };

/**
 * Everything about a trigger email except actually sending it: the office's active template with
 * variables substituted, the sender and the recipient. Shared by sending and by the quote send
 * preview, so what is previewed cannot drift from what goes out.
 */
export async function resolveTriggerEmail(opts: ResolveOpts): Promise<ResolveResult> {
  const { supabaseAdmin, trigger, eventId } = opts;
  const fail = (reason: string, templateId: string | null = null): ResolveResult => ({
    ok: false,
    reason,
    templateId,
  });

  const def = getTrigger(trigger);
  if (!def) return fail(`Unknown trigger type: "${trigger}" — this is a code error`);
  if (!def.wired) return fail("This trigger is not yet active (coming soon)");

  const apiKey = process.env.POSTMARK_API_KEY;
  const fromEmail = process.env.POSTMARK_FROM_EMAIL;
  if (!apiKey || !fromEmail || apiKey === "your_postmark_api_key_here") {
    return fail("Email sending is not configured — missing Postmark credentials");
  }

  // Which office does this event belong to?
  const { data: event } = await supabaseAdmin
    .from("Events")
    .select("sales_office_uuid, created_by_user_uuid")
    .eq("id", eventId)
    .maybeSingle();
  let salesOfficeUuid: string | null = event?.sales_office_uuid ?? null;
  let templateOffices: ResolvedTriggerEmail["templateOffices"] = null;

  // Turning a customer down needs no sales office on the quote: the template is taken from the
  // office the person picked, or the first one offered. The quote itself is not changed. Every
  // other email still needs the quote's own office.
  if (trigger === QUOTE_LOST_CLIENT && event) {
    const chosen = opts.templateOfficeId || null;
    if (salesOfficeUuid) {
      // The quote got an office after the preview: do not send a message nobody looked at.
      if (chosen && chosen !== salesOfficeUuid)
        return fail("The quote's sales office has changed since this email was opened");
    } else {
      let options: TemplateOffice[];
      try {
        options = await fetchTemplateOffices(supabaseAdmin, trigger, event.created_by_user_uuid);
      } catch (e) {
        console.error("[automatic-emails] Could not load the template offices:", e);
        return fail("Could not load the sales offices' email templates. Try again");
      }
      if (options.length === 0)
        return fail(
          "No sales office has an active Quote lost template — activate one in Email Automation settings",
        );
      const selected = chosen ? options.find((o) => o.id === chosen) : options[0];
      if (!selected) return fail("The chosen sales office has no active Quote lost template");
      salesOfficeUuid = selected.id;
      templateOffices = { options, selectedId: selected.id };
    }
  }
  if (!salesOfficeUuid) return fail("This event has no sales office assigned");

  // Find the office's binding for this trigger.
  const { data: binding } = await supabaseAdmin
    .from("EmailTriggerBindings")
    .select("id")
    .eq("sales_office_uuid", salesOfficeUuid)
    .eq("trigger", trigger)
    .maybeSingle();

  if (!binding) return fail("No email template has been set up for this trigger in this office");

  // The active template is tracked on EmailTemplates (is_active = true), not
  // via a FK on the binding. Find whichever template is currently active.
  const { data: template } = await supabaseAdmin
    .from("EmailTemplates")
    .select("id, subject, html_body")
    .eq("trigger_uuid", binding.id)
    .eq("is_active", true)
    .is("deleted_at", null)
    .maybeSingle();
  if (!template)
    return fail("No active email template — activate one in Email Automation settings");

  // Resolve booking data (reuse a prebuilt doc when provided).
  const docData = opts.docData ?? (await buildQuoteDocumentData(eventId, opts.origin ?? ""));
  if (!docData) return fail("Could not load event data needed to send this email", template.id);

  const recipient = opts.recipientOverride?.trim() || recipientEmail(docData, def.recipient);
  if (!recipient) return fail("No recipient email address found for this event", template.id);

  // Who a client-facing email is from: the person who pressed the button, or, when nobody did
  // (automatic emails), the event's account manager. Internal (AM) emails send from the default
  // address. {{accountManager}} in the text is always the event's account manager; the person who
  // pressed the button is {{currentUser}}.
  const fromPerson =
    def.recipient === "client"
      ? (opts.sender ?? { name: docData.accountManager, email: docData.accountManagerEmail })
      : null;

  const values = buildVariableValues(docData, opts.payment, opts.sender);
  const subject =
    renderTemplate(template.subject || "", values).trim() ||
    `${def.label} — ${docData.quoteNumber}`;
  const htmlBody = renderTemplate(template.html_body || "", values);

  const { data: storedAttachmentRows } = await supabaseAdmin
    .from("EmailTemplateAttachments")
    .select("id, file_name, storage_path, mime_type, file_size_bytes")
    .eq("template_id", template.id)
    .order("created_at", { ascending: true });

  const from = fromPerson
    ? fromPerson.name
      ? `${fromPerson.name} <${fromPerson.email ?? fromEmail}>`
      : (fromPerson.email ?? fromEmail)
    : fromEmail;

  return {
    ok: true,
    email: {
      templateId: template.id,
      from,
      to: recipient,
      // No CC when finance is already the recipient (the manual "booked" notice).
      cc:
        FINANCE_CC_TRIGGERS.has(trigger) && recipient.toLowerCase() !== FINANCE_EMAIL
          ? FINANCE_EMAIL
          : null,
      subject,
      htmlBody,
      storedAttachmentRows: storedAttachmentRows ?? [],
      docData,
      templateOffices,
    },
  };
}

export async function sendTriggerEmail(opts: {
  supabaseAdmin: SupabaseClient<any>;
  trigger: string;
  eventId: string;
  // Pass a prebuilt doc to avoid re-rendering; otherwise it's fetched.
  docData?: QuoteDocumentData | null;
  origin?: string;
  payment?: { amountPaidCents?: number; amountDueCents?: number; dueDate?: string };
  // Optional file attachments forwarded directly to Postmark.
  attachments?: EmailAttachment[];
  // Override the resolved recipient (e.g. to CC a finance contact).
  recipientOverride?: string;
  // The person who pressed the button; a client-facing email goes out as them (see ResolveOpts).
  sender?: EmailSender;
  // The office picked for a "Quote lost" email of a quote with no sales office (see ResolveOpts).
  templateOfficeId?: string | null;
  // Per-send overrides (the quote send dialog). `cc` replaces the resolved Cc, `bcc` is new, and a
  // blank `subject` keeps the template's. All are optional.
  cc?: string[];
  bcc?: string[];
  subject?: string;
  // The message body the person edited in the dialog. Used as it is, in place of the template's
  // (variables are already filled in); blank keeps the template's.
  htmlBody?: string;
  // Template attachment rows to leave out, by row id. Caller-supplied `attachments` are never
  // affected (the quote PDF is passed that way and cannot be removed).
  omitAttachmentKeys?: string[];
}): Promise<SendResult> {
  const { supabaseAdmin, trigger, eventId } = opts;

  // Always log the outcome before returning so every fire attempt is recorded
  // in EventEmailLog, whether it succeeded or failed.
  const resolve = (
    result: SendResult,
    templateId: string | null,
    details?: Parameters<typeof logEmailSend>[1]["details"],
  ): Promise<SendResult> =>
    logEmailSend(supabaseAdmin, { eventId, trigger, result, templateId, details }).then(
      () => result,
    );

  const resolved = await resolveTriggerEmail(opts);
  if (!resolved.ok) return resolve({ sent: false, reason: resolved.reason }, resolved.templateId);
  const { email } = resolved;

  // The final lists. An address that appears in more than one field is sent once, in the first of
  // To, Cc, Bcc (the dialog already refuses this; this is defensive).
  const seen = new Set<string>();
  const firstOnly = (list: string[]) =>
    list.filter((a) => {
      const key = emailAddressOf(a);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const toList = firstOnly(splitRecipients(email.to));
  const ccList = firstOnly(opts.cc ?? splitRecipients(email.cc));
  const bccList = firstOnly(opts.bcc ?? []);
  const subject = opts.subject?.trim() || email.subject;
  const htmlBody = opts.htmlBody?.trim() ? opts.htmlBody : email.htmlBody;

  // Development only: an address that is not on the allowed emails list gets nothing. The attempt
  // is logged as failed so the quote's Automatic Emails tab says why. Bcc is filtered too.
  const guarded = await guardEmailRecipients(supabaseAdmin, {
    to: toList.join(", "),
    cc: ccList.join(", ") || null,
    bcc: bccList.join(", ") || null,
  });
  const details = { cc: guarded.cc, bcc: guarded.bcc, subject };
  if (!guarded.to) {
    return resolve(
      {
        sent: false,
        reason: `Blocked in development — not on the allowed emails list (${ALLOWED_EMAILS_PATH}): ${guarded.blocked.join(", ")}`,
      },
      email.templateId,
      details,
    );
  }

  const storedAttachments: EmailAttachment[] = [];
  const omitted = new Set(opts.omitAttachmentKeys ?? []);
  for (const row of email.storedAttachmentRows) {
    if (omitted.has(row.id)) continue;
    const { data: fileData, error: downloadError } = await supabaseAdmin.storage
      .from("email-attachments")
      .download(row.storage_path);
    if (downloadError || !fileData) {
      console.warn(
        `sendTriggerEmail: could not download attachment ${row.storage_path}:`,
        downloadError?.message,
      );
      continue;
    }
    storedAttachments.push({
      name: row.file_name,
      content: Buffer.from(await fileData.arrayBuffer()),
      contentType: row.mime_type ?? "application/octet-stream",
    });
  }

  // Merge caller-supplied attachments (e.g. the quote PDF) with stored ones.
  const allAttachments = [...(opts.attachments ?? []), ...storedAttachments];

  const attachmentNames = allAttachments.map((a) => a.name).join(", ") || null;
  const client = new postmark.ServerClient(process.env.POSTMARK_API_KEY!);
  try {
    await client.sendEmail({
      From: email.from,
      To: guarded.to,
      ...(guarded.cc ? { Cc: guarded.cc } : {}),
      ...(guarded.bcc ? { Bcc: guarded.bcc } : {}),
      Subject: subject,
      HtmlBody: htmlBody,
      MessageStream: "outbound",
      ...(allAttachments.length
        ? {
            Attachments: allAttachments.map((a) => ({
              Name: a.name,
              Content: a.content.toString("base64"),
              ContentType: a.contentType,
              ContentID: "",
            })),
          }
        : {}),
    });
  } catch (e) {
    // Postmark refused the message (bad address, over the size limit, inactive recipient...) or
    // could not be reached. Record why instead of throwing, so the sender sees the reason.
    const reason = `Postmark could not send the email: ${e instanceof Error ? e.message : String(e)}`;
    console.error("[automatic-emails] Postmark send failed:", e);
    return resolve({ sent: false, reason, postmarkException: true }, email.templateId, {
      ...details,
      attachmentNames,
    });
  }

  return resolve({ sent: true, to: guarded.to }, email.templateId, {
    ...details,
    attachmentNames,
  });
}
