import { messageSummary, type NewAttachment } from "./attachments";
import { truncateReplyPreview, type ChatReplyTarget } from "./replyPreview";

// The message being written in each chat, kept in this browser until it is sent
// (docs/specs/conversations-01-internal-chat.md §15). One entry per user and chat, so another account
// on the same computer does not get it.

const PREFIX = "chat-draft:";
export const DRAFT_DAYS = 30;

export type ChatDraft = {
  body: string;
  replyTarget: ChatReplyTarget | null;
  /** Already uploaded. They stay in storage for as long as the draft names them. */
  files: NewAttachment[];
};

type StoredDraft = ChatDraft & { savedAt: number };

const keyOf = (userUuid: string, conversationUuid: string) =>
  `${PREFIX}${userUuid}:${conversationUuid}`;

function parse(raw: string | null): StoredDraft | null {
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw) as Partial<StoredDraft> | null;
    if (typeof draft?.body !== "string" || typeof draft.savedAt !== "number") return null;
    return {
      body: draft.body,
      replyTarget: draft.replyTarget ?? null,
      files: Array.isArray(draft.files) ? draft.files : [],
      savedAt: draft.savedAt,
    };
  } catch {
    return null;
  }
}

/** Null too when the browser blocks its storage: the chat then works without drafts. */
function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

const isExpired = (draft: StoredDraft, now: number) =>
  now - draft.savedAt > DRAFT_DAYS * 24 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export function readDraft(
  userUuid: string,
  conversationUuid: string,
  now = Date.now(),
): ChatDraft | null {
  const draft = parse(readRaw(keyOf(userUuid, conversationUuid)));
  if (!draft || isExpired(draft, now)) return null;
  const { savedAt: _, ...rest } = draft;
  return rest;
}

/** Saves the draft, or removes it when there is nothing in it (a reply with no words is nothing). */
export function saveDraft(
  userUuid: string,
  conversationUuid: string,
  draft: ChatDraft,
  now = Date.now(),
): void {
  const key = keyOf(userUuid, conversationUuid);
  const before = parse(readRaw(key));
  const { body, replyTarget, files } = draft;
  try {
    if (!body.trim() && files.length === 0) {
      // An expired one still names files to delete: `removeExpiredDrafts` sees to it.
      if (!before || isExpired(before, now)) return;
      window.localStorage.removeItem(key);
    } else {
      const same =
        before &&
        JSON.stringify([before.body, before.replyTarget, before.files]) ===
          JSON.stringify([body, replyTarget, files]);
      // Only opening the chat does not make a draft newer.
      if (same) return;
      window.localStorage.setItem(key, JSON.stringify({ body, replyTarget, files, savedAt: now }));
    }
  } catch {
    // Storage is full or blocked: the text stays in the box, as it did before drafts.
    return;
  }
  changed();
}

/** "Draft: …" in a list of chats: its words, or what its files are. Null without a draft. */
export function draftPreview(userUuid: string, conversationUuid: string): string | null {
  const draft = readDraft(userUuid, conversationUuid);
  return draft && truncateReplyPreview(messageSummary(draft.body, draft.files, null));
}

/** Calls back when any draft changes, in this tab or another. */
export function subscribeToDrafts(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(PREFIX)) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Calls back when another tab changes this chat's draft (a browser tells the other tabs only). */
export function onDraftChangedElsewhere(
  userUuid: string,
  conversationUuid: string,
  callback: (draft: ChatDraft | null) => void,
): () => void {
  const key = keyOf(userUuid, conversationUuid);
  const onStorage = (event: StorageEvent) => {
    if (event.key === key) callback(readDraft(userUuid, conversationUuid));
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

/**
 * Removes this user's drafts older than `DRAFT_DAYS`. A draft goes only once `removeFiles` has deleted
 * its files, so one that fails (offline) is tried again next time.
 */
export async function removeExpiredDrafts(
  userUuid: string,
  removeFiles: (storagePaths: string[]) => Promise<void>,
  now = Date.now(),
): Promise<void> {
  let keys: string[] = [];
  try {
    keys = Object.keys(window.localStorage).filter((k) => k.startsWith(`${PREFIX}${userUuid}:`));
  } catch {
    return;
  }
  for (const key of keys) {
    const raw = readRaw(key);
    const draft = parse(raw);
    if (draft && !isExpired(draft, now)) continue;
    try {
      if (draft?.files.length) await removeFiles(draft.files.map((f) => f.storagePath));
      // Written again meanwhile: it is a new draft.
      if (readRaw(key) === raw) window.localStorage.removeItem(key);
    } catch {
      continue;
    }
  }
}
