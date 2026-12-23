import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { createClient } from "@supabase/supabase-js";
import { resolveTriggerEmail } from "@/features/automaticEmails/server/sendTriggerEmail";
import { senderForClerkUser } from "@/features/automaticEmails/server/senderForClerkUser";
import { QUOTE_PDF_KEY, parseSendKind } from "@/features/quotesAndBookings/utils/sendQuote";
import { QUOTE_LOST_CLIENT, QUOTE_SENT_CLIENT } from "@/features/automaticEmails/triggers";

// What the send route would email, without sending. Uses the same resolver as sending.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const kind = parseSendKind(req.nextUrl.searchParams.get("kind"));
  if (!kind) return NextResponse.json({ ok: false, reason: "Unknown email kind" });
  const recipients = (req.nextUrl.searchParams.get("recipients") ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  if (recipients.length === 0) {
    return NextResponse.json({ ok: false, reason: "At least one recipient email is required" });
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  const resolved = await resolveTriggerEmail({
    supabaseAdmin,
    trigger: kind === "rejection" ? QUOTE_LOST_CLIENT : QUOTE_SENT_CLIENT,
    eventId: id,
    origin: req.nextUrl.origin,
    recipientOverride: [...new Set(recipients)].join(","),
    // Same sender as the send route, so the From line in the preview is what goes out.
    sender: await senderForClerkUser(supabaseAdmin, userId),
    templateOfficeId: req.nextUrl.searchParams.get("templateOffice"),
  });
  if (!resolved.ok) return NextResponse.json({ ok: false, reason: resolved.reason });

  const { email } = resolved;

  // Template files live in a private bucket, so each gets a short-lived link the person can open.
  const templateFiles = await Promise.all(
    email.storedAttachmentRows.map(async (row) => {
      const { data } = await supabaseAdmin.storage
        .from("email-attachments")
        .createSignedUrl(row.storage_path, 60 * 60);
      return data?.signedUrl
        ? {
            key: row.id,
            name: row.file_name,
            url: data.signedUrl,
            sizeBytes: row.file_size_bytes ?? null,
          }
        : null;
    }),
  );

  return NextResponse.json({
    ok: true,
    from: email.from,
    to: email.to,
    subject: email.subject,
    htmlBody: email.htmlBody,
    templateOffices: email.templateOffices,
    attachments: [
      // A rejection does not attach the quote.
      ...(kind === "quote"
        ? [
            {
              key: QUOTE_PDF_KEY,
              name: `${email.docData.quoteNumber}.pdf`,
              url: `/api/quotes/${id}/pdf`,
              sizeBytes: null,
            },
          ]
        : []),
      ...templateFiles.filter((f): f is NonNullable<typeof f> => f !== null),
    ],
  });
}
