import { fileKind, safeStorageName } from "@/lib/files/files";
import type { MessageGif } from "./gifs";

// Files and photos on a conversation's message (docs/specs/conversations-01-internal-chat.md §11).

export const CONVERSATION_ATTACHMENTS_BUCKET = "conversation-attachments";

/** The bucket's own limit for one file. */
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;

/** At most this many files on one message. */
export const MAX_ATTACHMENTS = 10;

/** A file already uploaded, as it is written with its message. */
export type NewAttachment = {
  id: string;
  storagePath: string;
  fileName: string;
  contentType: string | null;
  sizeBytes: number;
  width: number | null;
  height: number | null;
};

/** A file of a message, as the chat shows it. */
export type MessageAttachment = NewAttachment;

/** Which of `adding` fit on a message that already has `countSoFar` files, and why the others do not. */
export function acceptAttachments<T extends { name: string; size: number }>(
  adding: readonly T[],
  countSoFar: number,
): { accepted: T[]; refused: string[] } {
  const accepted: T[] = [];
  const refused: string[] = [];
  let tooMany = false;
  for (const file of adding) {
    if (file.size <= 0) {
      refused.push(`${file.name} is empty.`);
    } else if (file.size > MAX_ATTACHMENT_BYTES) {
      refused.push(`${file.name} is over the 50 MB limit.`);
    } else if (countSoFar + accepted.length >= MAX_ATTACHMENTS) {
      tooMany = true;
    } else {
      accepted.push(file);
    }
  }
  if (tooMany) refused.push(`A message can have at most ${MAX_ATTACHMENTS} files.`);
  return { accepted, refused };
}

/** `<user>/<message>/<attachment>/<name>`: the user's folder is the only one they may write in. */
export function attachmentPath(
  userUuid: string,
  messageId: string,
  attachmentId: string,
  fileName: string,
): string {
  return `${userUuid}/${messageId}/${attachmentId}/${safeStorageName(fileName)}`;
}

/**
 * The files a paste adds to the message: a screenshot, a copied image, files copied in Finder or
 * Explorer. None when the clipboard also holds formatted text: Excel and Word add a picture of what
 * was copied, and the text is what is wanted. (Finder's own text is the file's name, not formatted.)
 */
export function pastedFiles(clipboard: {
  files: ArrayLike<File>;
  getData: (type: string) => string;
}): File[] {
  const files = Array.from(clipboard.files);
  if (files.length === 0) return [];
  const formattedText =
    clipboard.getData("text/html") !== "" && clipboard.getData("text/plain").trim() !== "";
  return formattedText ? [] : files;
}

type NamedFile = Pick<MessageAttachment, "fileName" | "contentType">;

/** What a message says in one line, where its files are not drawn: a quote, a list of activity. */
export function messageSummary(
  body: string,
  files: readonly NamedFile[],
  gif: MessageGif | null,
): string {
  if (!body.trim() && gif) return "GIF";
  if (body.trim() || files.length === 0) return body;
  if (files.length === 1) {
    const kind = fileKind(files[0].contentType, files[0].fileName);
    return kind === "image" ? "Photo" : kind === "video" ? "Video" : files[0].fileName;
  }
  const allPhotos = files.every((f) => fileKind(f.contentType, f.fileName) === "image");
  return `${files.length} ${allPhotos ? "photos" : "files"}`;
}

/** The message as an email quotes it. No files go in emails, so their names are listed. */
export function messageTextForEmail(body: string, files: readonly NamedFile[]): string {
  const text = body.trim();
  if (files.length === 0) return text;
  const names = files.map((f) => f.fileName).join(", ");
  const list = `${files.length === 1 ? "File" : "Files"}: ${names}`;
  return text ? `${text} (${list})` : list;
}

/** The size an image is drawn at: its own, or smaller to fit. A square until its size is known. */
export function fitImage(
  width: number | null,
  height: number | null,
  max: { width: number; height: number },
): { width: number; height: number } {
  if (!width || !height) {
    const side = Math.min(max.width, max.height);
    return { width: side, height: side };
  }
  const scale = Math.min(1, max.width / width, max.height / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
