// An email's HTML is written by a stranger, so it is never put in the page itself. It goes into a
// sandboxed iframe with an opaque origin (no access to our page or cookies) whose document also
// carries a Content-Security-Policy that blocks almost everything remote: no external styles, fonts
// or scripts. Images may load over https (signature logos, pictures linked rather than attached),
// as Gmail shows them, sent with no referrer; plain http and every other remote fetch stay blocked.
// The trade-off: a sender's tracking pixel can tell them the email was opened, as in Gmail. This is
// not a sanitizer; the sandbox and the policy are what keep it harmless.
//
// The one script allowed in the frame is ours, which reports how tall the email is so the page can
// stack several emails without each scrolling inside its own box, and takes in its inline images.
// The policy only runs a script carrying this document's random nonce, which the email cannot
// know, so scripts written into the email (tags and on* attributes alike) stay blocked. The sandbox
// must never gain allow-same-origin: together with allow-popups-to-escape-sandbox, a javascript:
// link in an email could then run in our origin.

import { collapseQuotedHtml } from "./emailQuotes";

/** The `type` of the message the frame posts to its parent with the email's height in pixels. */
export const EMAIL_FRAME_HEIGHT_MESSAGE = "br-email-height";

/** The `type` of the message the frame posts once its email is parsed: send it the images now. */
export const EMAIL_FRAME_READY_MESSAGE = "br-email-ready";

/** The `type` of the message the page posts into the frame: `urls`, data: URL by content id. */
export const EMAIL_FRAME_IMAGES_MESSAGE = "br-email-images";

const csp = (nonce: string) =>
  `default-src 'none'; img-src data: https:; font-src data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'`;

/** The iframe's `sandbox`: our height script runs and links may open in a new tab; nothing else. */
export const EMAIL_FRAME_SANDBOX = "allow-scripts allow-popups allow-popups-to-escape-sandbox";

/**
 * Posts the height of the email, now and whenever it changes (a folded quote is opened, an image
 * arrives). Once the email is parsed it says it is ready, and from then on it takes inline images
 * from its parent: only data:image URLs, only into the images marked by markCidImages. The images
 * come in this way, rather than in a new document, because a new `srcdoc` reloads the frame, and a
 * frame reloaded while it is still loading can stay blank.
 */
const FRAME_SCRIPT =
  "(function(){var root=document.documentElement;" +
  // The email's own height (its body, overflow and margins included, never the frame's), plus a
  // sideways scrollbar's height when it is too wide to fit even after FIT_STYLE: measuring only the
  // box left the frame that much short, so it scrolled up and down on its own. Measuring the body,
  // not the page, lets the frame shrink again when a quote is folded.
  "function size(){var b=document.body;if(!b)return root.offsetHeight;var st=getComputedStyle(b);" +
  "return b.scrollHeight+parseFloat(st.marginTop)+parseFloat(st.marginBottom)+(innerHeight-root.clientHeight)}" +
  `function send(){parent.postMessage({type:"${EMAIL_FRAME_HEIGHT_MESSAGE}",height:size()},"*")}` +
  "var watch=new ResizeObserver(send);watch.observe(root);" +
  'document.addEventListener("DOMContentLoaded",function(){watch.observe(document.body);send()});send();' +
  'addEventListener("message",function(e){var d=e.data;' +
  `if(e.source!==parent||!d||d.type!=="${EMAIL_FRAME_IMAGES_MESSAGE}"||!d.urls)return;` +
  'document.querySelectorAll("img[data-br-cid]").forEach(function(img){' +
  'var u=d.urls[img.getAttribute("data-br-cid")];' +
  'if(typeof u==="string"&&u.indexOf("data:image/")===0&&img.getAttribute("src")!==u)img.setAttribute("src",u)})});' +
  'document.addEventListener("DOMContentLoaded",function(){' +
  `parent.postMessage({type:"${EMAIL_FRAME_READY_MESSAGE}"},"*")})})()`;

/** A transparent pixel: where an inline image sits until the page sends it in. */
const BLANK_IMAGE = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

/** The key an inline image is sent under: its content id, decoded and in lower case. */
export function cidKey(contentId: string): string {
  let id = contentId;
  try {
    id = decodeURIComponent(contentId);
  } catch {
    // Not percent-encoded after all: use it as written.
  }
  return id.toLowerCase();
}

/**
 * The body with each `<img src="cid:…">` blank and marked with its content id (`data-br-cid`, see
 * cidKey), so the frame can put the image in when the page has fetched it. The frame cannot load
 * cid: or remote images itself.
 */
export function markCidImages(html: string): string {
  return html.replace(
    /(<img\b[^>]*?\s)src\s*=\s*(["']?)cid:([^"'\s>]+)\2/gi,
    (_match, before: string, _quote: string, raw: string) =>
      `${before}src="${BLANK_IMAGE}" data-br-cid="${cidKey(raw).replace(/"/g, "&quot;")}"`,
  );
}

/** `<meta http-equiv="refresh">` would navigate the frame to a remote page, so it is dropped. */
function stripMetaRefresh(html: string): string {
  return html.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, "");
}

/**
 * Makes an email fit its column, as Gmail does: long words and links wrap, and tables, images and
 * preformatted text are kept to the frame's width. The frame never scrolls up and down (it is as tall
 * as the email); only an email that still cannot fit, such as a wide newsletter, scrolls sideways.
 */
const FIT_STYLE =
  "html{overflow-y:hidden;overflow-x:auto}" +
  "body{overflow-wrap:anywhere}" +
  "table{max-width:100%}" +
  "img,video{max-width:100%;height:auto}" +
  "pre{white-space:pre-wrap}";

// The "•••" button that folds an email's quoted earlier messages (see emailQuotes.ts).
const QUOTE_BUTTON_STYLE =
  "details.br-quote>summary{list-style:none;display:inline-block;cursor:pointer;margin:6px 0;padding:1px 8px;border-radius:10px;background:#e8eaed;color:#5f6368;font-size:11px;line-height:12px;letter-spacing:1px;user-select:none}" +
  "details.br-quote>summary::-webkit-details-marker{display:none}" +
  "details.br-quote[open]>summary{background:#f1f3f4}";

/**
 * The full document to give an iframe's `srcDoc` for an email's HTML body. Quoted earlier messages
 * are folded behind a button. Every call makes a new nonce, so build it once per email (useMemo):
 * a changing document reloads the frame.
 */
export function buildEmailFrameDocument(html: string, nonce = crypto.randomUUID()): string {
  return [
    "<!doctype html><html><head>",
    '<meta charset="utf-8">',
    // Remote images are asked for without saying which page they are shown on.
    '<meta name="referrer" content="no-referrer">',
    `<meta http-equiv="Content-Security-Policy" content="${csp(nonce)}">`,
    '<base target="_blank">',
    // Before the email's markup, so nothing in it can swallow the script.
    `<script nonce="${nonce}">${FRAME_SCRIPT}</script>`,
    `<style>body{margin:12px;font-family:system-ui,sans-serif;font-size:14px}${FIT_STYLE}${QUOTE_BUTTON_STYLE}</style>`,
    "</head><body>",
    collapseQuotedHtml(stripMetaRefresh(html)),
    "</body></html>",
  ].join("");
}
