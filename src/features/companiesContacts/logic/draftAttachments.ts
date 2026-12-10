// Files attached to an email written in the app. Each is uploaded, as soon as it is added, to the
// private `email-draft-attachments` bucket under the writer's own folder, and listed on the draft (an
// EmailMessageAttachments row with its storage_path). The server reads them from there when it
// sends the email. Gmail takes at most 25 MB of files in one email, so that is the limit here too.

export const EMAIL_DRAFT_ATTACHMENTS_BUCKET = "email-draft-attachments";

/** Gmail's own limit for the files of one email. */
export const MAX_ATTACHMENTS_BYTES = 25 * 1024 * 1024;

/** At most this many files on one email. */
export const MAX_ATTACHMENTS = 50;

/** A file's size the way Gmail writes it under a draft: "51K", "1.2M". */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}K`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1).replace(/\.0$/, "") : Math.round(mb)}M`;
}

/**
 * Which of `adding` can be attached, in order, without going over the limits with what is already
 * there (`bytesSoFar` in `countSoFar` files), and why each other one cannot. An empty file is
 * refused too: there is nothing to send.
 */
export function acceptFiles<T extends { name: string; size: number }>(
  adding: T[],
  bytesSoFar: number,
  countSoFar: number,
): { accepted: T[]; refused: { file: T; reason: string }[] } {
  const accepted: T[] = [];
  const refused: { file: T; reason: string }[] = [];
  let bytes = bytesSoFar;
  let count = countSoFar;
  for (const file of adding) {
    if (file.size <= 0) {
      refused.push({ file, reason: `${file.name} is empty.` });
    } else if (count >= MAX_ATTACHMENTS) {
      refused.push({ file, reason: `An email can carry at most ${MAX_ATTACHMENTS} files.` });
    } else if (bytes + file.size > MAX_ATTACHMENTS_BYTES) {
      refused.push({
        file,
        reason: `${file.name} would take the email over Gmail's 25 MB limit for files.`,
      });
    } else {
      accepted.push(file);
      bytes += file.size;
      count += 1;
    }
  }
  return { accepted, refused };
}

/**
 * Where a file is stored: `<writer>/<draft>/<file id>/<name>`. The writer's folder is the only one
 * they may write in (the bucket's policies), and the name is kept readable but safe for a key.
 */
export function attachmentStoragePath(
  ownerUuid: string,
  draftId: string,
  attachmentId: string,
  fileName: string,
): string {
  // Supabase Storage refuses a key with anything outside a small ASCII set (a Mac screenshot's
  // narrow space before "AM", accents, # or brackets): each such character becomes "_". The real
  // name is kept on the file's row.
  const safe =
    fileName
      .normalize("NFC")
      .replace(/\//g, "_")
      .replace(/[^\w!\-.*'() &$@=;:+,?]/g, "_")
      .replace(/^\.+/, "_")
      .trim()
      .slice(0, 150) || "file";
  return `${ownerUuid}/${draftId}/${attachmentId}/${safe}`;
}

/** The part id an uploaded file is listed under: it has no Gmail part until the email is sent. */
export const uploadPartId = (attachmentId: string) => `upload:${attachmentId}`;
