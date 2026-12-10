// The sender's Gmail signature in an email sent from the app. The signature is the one set in the
// sender's own Gmail (Settings > Signature), read from Gmail, so nobody keeps a second copy in the
// app. What is typed is plain text; with a signature the email goes out as text and HTML, the way
// Gmail sends it: the typed text, then "-- " and the signature. Used by the server, which sends
// it, and by the page, which shows the email just sent until the server has saved its body.

/** The line a forward's block starts with (see emailForward.ts): the signature goes above it. */
const FORWARD_MARKER = "---------- Forwarded message ---------";

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code =
        name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/**
 * A signature's HTML as plain text, for the text part of the email: line breaks where the HTML
 * breaks lines, cells of a row side by side, images and styling left out.
 */
export function signatureText(html: string): string {
  const text = html
    .replace(/<(style|script|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<br\b[^>]*>/gi, "\n")
    .replace(/<\/(p|div|tr|table|li|h[1-6])\s*>/gi, "\n")
    .replace(/<\/td\s*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    // Line breaks in the HTML's source are spaces; the lines are the ones made above.
    .replace(/[ \t\r\f\v]*\n[ \t\r\f\v]*/g, "\n");
  return (
    decodeEntities(
      text
        .split("\n")
        .map((line) => line.replace(/\s+/g, " ").trim())
        .join("\n"),
    )
      .split("\n")
      .map((line) => line.replace(/ /g, " ").trim())
      .join("\n")
      // Nested blocks close together; a blank line is never worth keeping in a signature.
      .replace(/\n{2,}/g, "\n")
      .trim()
  );
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Typed text as HTML: escaped, its line breaks kept. */
function textHtml(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, "<br>");
}

/**
 * The bodies of an email as sent: the typed text and, when there is a signature, the HTML too.
 * The signature goes after what was typed, and in a forward above the forwarded email, as Gmail
 * places it. With no signature the email is the typed text alone, with no HTML.
 */
export function composeEmailBodies(
  text: string,
  signatureHtml: string | null,
): { text: string; html: string | null } {
  const signature = signatureHtml?.trim() ? signatureHtml.trim() : null;
  if (!signature) return { text, html: null };

  const at = text.indexOf(FORWARD_MARKER);
  const note = (at === -1 ? text : text.slice(0, at)).replace(/\s+$/, "");
  const forwarded = at === -1 ? "" : text.slice(at);

  const plainSignature = signatureText(signature);
  const plain =
    `${note}\n\n-- \n${plainSignature}` + (forwarded ? `\n\n${forwarded.replace(/\s+$/, "")}` : "");

  const html =
    `<div dir="ltr">${textHtml(note)}</div>` +
    `<br><span class="gmail_signature_prefix">-- </span><br>` +
    `<div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature">${signature}</div>` +
    (forwarded
      ? `<br><div class="gmail_quote">${textHtml(forwarded.replace(/\s+$/, ""))}</div>`
      : "");

  return { text: plain, html };
}
