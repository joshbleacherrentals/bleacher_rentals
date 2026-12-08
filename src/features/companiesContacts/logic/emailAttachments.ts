// The files on a received email. Only their list is saved (EmailMessageAttachments); the files stay
// in Gmail and /api/gmail/attachment fetches one when it is opened.

/** One file as /api/gmail/email lists it (EmailAttachment on the server). */
export type ListedAttachment = {
  partId: string | null;
  filename: string;
  mimeType: string;
  size: number;
  inline: boolean;
  contentId: string | null;
};

/** A saved attachment, as the email view uses it. */
export type EmailAttachmentView = {
  id: string;
  partId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number | null;
  contentId: string | null;
  isInline: boolean;
};

export type AttachmentRow = {
  id: string;
  created_at: string;
  email_message_uuid: string;
  part_id: string;
  file_name: string;
  content_type: string | null;
  size_bytes: number | null;
  content_id: string | null;
  is_inline: 0 | 1;
};

/**
 * The rows to save for an email's files. A file without a partId cannot be fetched again, so it is
 * left out, and so is a second file claiming the same partId.
 */
export function toAttachmentRows(
  emailMessageUuid: string,
  files: readonly ListedAttachment[],
  now: string,
  newId: () => string = () => crypto.randomUUID(),
): AttachmentRow[] {
  const seen = new Set<string>();
  const rows: AttachmentRow[] = [];
  for (const f of files) {
    if (!f.partId || seen.has(f.partId)) continue;
    seen.add(f.partId);
    rows.push({
      id: newId(),
      created_at: now,
      email_message_uuid: emailMessageUuid,
      part_id: f.partId,
      file_name: f.filename || "(unnamed)",
      content_type: f.mimeType || null,
      size_bytes: Number.isFinite(f.size) ? f.size : null,
      content_id: f.contentId,
      is_inline: f.inline ? 1 : 0,
    });
  }
  return rows;
}

/** Orders Gmail partIds the way they sit in the email: "2" before "10", "1.2" before "1.10". */
export function comparePartIds(a: string, b: string): number {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? -1) - (y[i] ?? -1);
    if (d !== 0) return d;
  }
  return 0;
}

/** Where to fetch one file. `download` asks for it as a download instead of shown in the browser. */
export function attachmentUrl(params: {
  mailbox: string;
  googleId: string;
  partId: string;
  download?: boolean;
}): string {
  const q = new URLSearchParams({
    mailbox: params.mailbox,
    id: params.googleId,
    part: params.partId,
  });
  if (params.download) q.set("download", "1");
  return `/api/gmail/attachment?${q.toString()}`;
}

/** "48 KB", "1.2 MB": the way Gmail writes a file's size. */
export function formatFileSize(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

export type FileKind = "image" | "pdf" | "sheet" | "doc" | "other";

const IMAGE = /^image\/(png|jpe?g|gif|webp|bmp)$/i;

/** What kind of file it is, for its icon and whether it can be previewed. */
export function fileKind(contentType: string, fileName: string): FileKind {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (IMAGE.test(contentType) || ["png", "jpg", "jpeg", "gif", "webp", "bmp"].includes(ext)) {
    return "image";
  }
  if (contentType === "application/pdf" || ext === "pdf") return "pdf";
  if (/sheet|excel|csv/i.test(contentType) || ["xls", "xlsx", "csv"].includes(ext)) return "sheet";
  if (
    /word|document|msword|rtf|text\/plain/i.test(contentType) ||
    ["doc", "docx", "txt", "rtf"].includes(ext)
  ) {
    return "doc";
  }
  return "other";
}

/** Images and PDFs open in the preview; anything else is downloaded. */
export const canPreview = (kind: FileKind) => kind === "image" || kind === "pdf";

/**
 * The cards under an email: every file except the images shown inside the body. An inline file the
 * body never refers to (some mailers mark every file inline) is still shown as a card, or it would
 * be nowhere.
 */
export function attachmentCards(
  attachments: readonly EmailAttachmentView[],
  bodyHtml: string | null,
): EmailAttachmentView[] {
  return attachments.filter(
    (a) => !a.isInline || !a.contentId || !bodyHtml || !refersToCid(bodyHtml, a.contentId),
  );
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function refersToCid(html: string, contentId: string): boolean {
  return new RegExp(`cid:${escapeRegExp(contentId)}(?=["'\\s>)])`, "i").test(html);
}

/** The inline images the body refers to as cid:, which have to be fetched for it to show them. */
export function inlineImages(
  attachments: readonly EmailAttachmentView[],
  bodyHtml: string | null,
): EmailAttachmentView[] {
  if (!bodyHtml) return [];
  return attachments.filter(
    (a) =>
      a.contentId &&
      fileKind(a.contentType, a.fileName) === "image" &&
      refersToCid(bodyHtml, a.contentId),
  );
}

/**
 * The body with each `cid:<id>` it refers to replaced by that image's data: URL. The email frame
 * only loads data: images (see emailFrame.ts), so inline images are fetched by the page and put
 * into the body this way. A cid without a fetched image is left as it is.
 */
export function replaceCidImages(html: string, dataUrls: ReadonlyMap<string, string>): string {
  if (dataUrls.size === 0) return html;
  const byId = new Map([...dataUrls].map(([id, url]) => [id.toLowerCase(), url]));
  return html.replace(/cid:([^"'\s>)]+)/gi, (match, raw: string) => {
    let id = raw;
    try {
      id = decodeURIComponent(raw);
    } catch {
      // Not percent-encoded after all: use it as written.
    }
    return byId.get(id.toLowerCase()) ?? match;
  });
}
