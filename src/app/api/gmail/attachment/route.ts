import { attachmentHeaders } from "@/features/gmail-integration/server/attachmentResponse";
import { isSafeSearchAddress } from "@/features/gmail-integration/server/contactEmails";
import { getEmailAttachment } from "@/features/gmail-integration/server/emailContent";
import { GmailApiError } from "@/features/gmail-integration/server/gmailMessages";
import { isSavedContactEmail } from "@/features/gmail-integration/server/savedContactEmail";
import { requireContactEmailReader } from "@/features/userAccess/logic/requireContactEmailAccess";
import { createServiceRoleClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";

/** Bytes per chunk of the streamed file. */
const CHUNK = 256 * 1024;

/**
 * One file of an email, fetched from Gmail each time it is opened (nothing is stored). Pictures and
 * PDFs are shown in the browser; anything else, or `download=1`, comes as a download. How it is
 * served is in attachmentResponse.ts.
 *
 * Who may call it: whoever may open the email (requireContactEmailReader: an admin, an account
 * manager, an accountant or a viewer).
 *
 *   /api/gmail/attachment?mailbox=paul@bleacherrentals.com&id=1a15f4ce83c6ef44&part=2[&download=1]
 *     mailbox  the mailbox the copy lives in (EmailMessages.mailbox)
 *     id       Gmail's id for that copy (EmailMessages.google_id)
 *     part     the file's Gmail partId (EmailMessageAttachments.part_id)
 *
 * As for /api/gmail/email, the mailbox and id must name an email saved onto a contact, so Google is
 * not asked about anything else.
 */
export async function GET(req: NextRequest) {
  try {
    await requireContactEmailReader();

    const params = req.nextUrl.searchParams;
    const mailbox = params.get("mailbox")?.trim().toLowerCase() ?? "";
    if (!isSafeSearchAddress(mailbox)) {
      return NextResponse.json({ error: "Pass a mailbox address as ?mailbox=" }, { status: 400 });
    }
    const id = params.get("id")?.trim() ?? "";
    if (!/^[0-9a-f]{8,32}$/i.test(id)) {
      return NextResponse.json({ error: "Pass Gmail's message id as ?id=" }, { status: 400 });
    }
    const partId = params.get("part")?.trim() ?? "";
    if (!/^\d+(\.\d+)*$/.test(partId)) {
      return NextResponse.json({ error: "Pass the file's part as ?part=" }, { status: 400 });
    }

    if (!(await isSavedContactEmail(await createServiceRoleClient(), { mailbox, googleId: id }))) {
      return NextResponse.json(
        { error: "That mailbox has no email with that id on a contact" },
        { status: 404 },
      );
    }

    const file = await getEmailAttachment({ mailbox, id, partId });
    if (!file) {
      return NextResponse.json({ error: "That email has no such file" }, { status: 404 });
    }

    // Streamed in chunks: a whole large file in one response can be over the host's size limit.
    const { bytes } = file;
    let offset = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (offset >= bytes.length) {
          controller.close();
          return;
        }
        controller.enqueue(new Uint8Array(bytes.subarray(offset, offset + CHUNK)));
        offset += CHUNK;
      },
    });

    return new Response(body, {
      headers: attachmentHeaders({
        filename: file.filename,
        mimeType: file.mimeType,
        size: bytes.length,
        download: params.get("download") === "1",
      }),
    });
  } catch (error: any) {
    if (error instanceof Response) return error;
    if (error instanceof GmailApiError && (error.status === 404 || error.status === 400)) {
      return NextResponse.json(
        { error: "That mailbox has no email with that id" },
        { status: 404 },
      );
    }
    console.error("Gmail attachment error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
