// Where an email's page goes back to: the page its link was on (a contact's page, or a quote's
// Messages), carried in the link as `?back=`. Only a path of this app is ever used, so a link
// made elsewhere cannot send anyone off the site.

const MAX_BACK_LENGTH = 1000;
const QUOTE_PATH =
  /^\/quotes-bookings\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[?#]|$)/i;

/** An email's page, going back to `back` (the page the link is on) when there is one. */
export function emailMessageHref(contactUuid: string, emailKey: string, back?: string | null) {
  const path = `/contacts/${contactUuid}/email-message/${emailKey}`;
  return back ? `${path}?${new URLSearchParams({ back })}` : path;
}

/** `value` when it is a path of this app ("/…", not "//…" or "/\…"), else null. */
export function safeBackPath(value: string | null | undefined): string | null {
  if (!value || value.length > MAX_BACK_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  if (/[\u0000-\u001f\\]/.test(value)) return null;
  return value;
}

/** The quote a back path is on (a quote's page), or null. */
export function quoteOfBackPath(path: string | null): string | null {
  return path ? (QUOTE_PATH.exec(path)?.[1]?.toLowerCase() ?? null) : null;
}

/** The page's current path and query, to come back to. */
export function currentLocation(pathname: string, search: string): string {
  return search ? `${pathname}?${search}` : pathname;
}
