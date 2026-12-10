// How a file from someone's email is served from our own site. The file is a stranger's, so the
// browser is only allowed to show the types it shows safely (pictures and PDFs). Anything else, an
// HTML or SVG file above all, is sent as a download of unknown type, or it could run script on
// our site.

/** Types shown in the browser when asked. Everything else is always downloaded. */
const SHOWN = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/bmp",
  "application/pdf",
]);

/** `filename="..."` for old browsers (ASCII only) and `filename*=` with the real name. */
function contentDisposition(kind: "inline" | "attachment", filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export function attachmentHeaders(params: {
  filename: string;
  mimeType: string;
  size: number;
  /** Asked for as a download rather than to be shown. */
  download: boolean;
}): Record<string, string> {
  const type = params.mimeType.toLowerCase().split(";")[0].trim();
  const shown = SHOWN.has(type) && !params.download;
  return {
    "Content-Type": SHOWN.has(type) ? type : "application/octet-stream",
    "Content-Length": String(params.size),
    "Content-Disposition": contentDisposition(shown ? "inline" : "attachment", params.filename),
    "X-Content-Type-Options": "nosniff",
    // A sandbox stops anything in the file from running as our site. Chrome will not show a PDF
    // under a sandbox, and its viewer runs no script from the file as our site anyway.
    ...(type === "application/pdf"
      ? {}
      : { "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:" }),
    // A file in an email never changes. Kept in this browser only: it is someone's mail.
    "Cache-Control": "private, max-age=86400, immutable",
  };
}
