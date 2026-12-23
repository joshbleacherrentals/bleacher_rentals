// Is the person looking at this chat? An open chat alone does not say so: they may be on their phone
// or at another screen (docs/specs/conversations-01-internal-chat.md §16).

/** Without a mouse move, scroll or key for this long, nobody seems to be there. */
export const LOOKING_MS = 30_000;

const keyOf = (conversationUuid: string) => `chat-looking:${conversationUuid}`;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** In the browser's storage, because another Dash tab may be the one that makes the sound. */
function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function noteLooking(conversationUuid: string, now = Date.now(), store = browserStore()) {
  try {
    store?.setItem(keyOf(conversationUuid), String(now));
  } catch {
    // Full: the chat makes a sound although it is being read.
  }
}

export function stopLooking(conversationUuid: string, store = browserStore()) {
  store?.removeItem(keyOf(conversationUuid));
}

export function isLookingAt(
  conversationUuid: string,
  now = Date.now(),
  store = browserStore(),
): boolean {
  const at = Number(store?.getItem(keyOf(conversationUuid)) ?? NaN);
  return now - at < LOOKING_MS;
}
