// What the app knows about a file, whatever feature it belongs to: its kind, its size in words, a
// safe name to store it under. docs/STYLE_GUIDE.md, "Files, images and videos".

export type FileKind = "image" | "video" | "pdf" | "sheet" | "doc" | "other";

// HEIC and HEIF are an iPhone's photos; heic.ts makes them show in every browser.
const IMAGE = /^image\/(png|jpe?g|gif|webp|bmp|hei[cf])$/i;
const VIDEO = /^video\/(mp4|webm|quicktime|x-m4v)$/i;

/** What kind of file it is, for its icon and whether the media viewer can show it. */
export function fileKind(contentType: string | null | undefined, fileName: string): FileKind {
  const type = contentType ?? "";
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (
    IMAGE.test(type) ||
    ["png", "jpg", "jpeg", "gif", "webp", "bmp", "heic", "heif"].includes(ext)
  ) {
    return "image";
  }
  if (VIDEO.test(type) || ["mp4", "webm", "mov", "m4v"].includes(ext)) return "video";
  if (type === "application/pdf" || ext === "pdf") return "pdf";
  if (/sheet|excel|csv/i.test(type) || ["xls", "xlsx", "csv"].includes(ext)) return "sheet";
  if (
    /word|document|msword|rtf|text\/plain/i.test(type) ||
    ["doc", "docx", "txt", "rtf"].includes(ext)
  ) {
    return "doc";
  }
  return "other";
}

/** "48 KB", "1.2 MB". Empty when the size is not known. */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/**
 * A file's name made safe for a Supabase Storage key, which refuses anything outside a small ASCII
 * set (a Mac screenshot's narrow space before "AM", accents, # or brackets): each such character
 * becomes "_". Keep the real name on the file's row.
 */
export function safeStorageName(fileName: string): string {
  return (
    fileName
      .normalize("NFC")
      .replace(/\//g, "_")
      .replace(/[^\w!\-.*'() &$@=;:+,?]/g, "_")
      .replace(/^\.+/, "_")
      .trim()
      .slice(0, 150) || "file"
  );
}

/** A signed Supabase Storage link that saves the file under `fileName` instead of showing it. */
export function signedDownloadUrl(signedUrl: string, fileName: string): string {
  const url = new URL(signedUrl);
  url.searchParams.set("download", fileName);
  return url.toString();
}
