import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  draftPreview,
  onDraftChangedElsewhere,
  readDraft,
  removeExpiredDrafts,
  saveDraft,
  subscribeToDrafts,
  type ChatDraft,
} from "./drafts";

const DAY = 24 * 60 * 60 * 1000;
const file = {
  id: "f1",
  storagePath: "me/m/f1/a.png",
  fileName: "a.png",
  contentType: "image/png",
  sizeBytes: 10,
  width: 1,
  height: 1,
};
const draft = (more: Partial<ChatDraft> = {}): ChatDraft => ({
  body: "hello",
  replyTarget: null,
  files: [],
  ...more,
});

let store: Record<string, string>;
let events: EventTarget;

beforeEach(() => {
  // As in a browser: the entries are the object's own keys, the methods are not.
  store = Object.create({
    getItem(key: string) {
      return Object.hasOwn(store, key) ? store[key] : null;
    },
    setItem(key: string, value: string) {
      store[key] = value;
    },
    removeItem(key: string) {
      delete store[key];
    },
  });
  events = new EventTarget();
  vi.stubGlobal("window", {
    localStorage: store,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  });
});
afterEach(() => vi.unstubAllGlobals());

const otherTab = (key: string | null) =>
  events.dispatchEvent(Object.assign(new Event("storage"), { key }));

describe("saveDraft and readDraft", () => {
  it("gives back the text, the reply and the files", () => {
    const full = draft({
      replyTarget: { messageId: "m1", authorName: "Ann", bodyPreview: "hi" },
      files: [file],
    });
    saveDraft("me", "c1", full);
    expect(readDraft("me", "c1")).toEqual(full);
  });

  it("keeps each chat and each account apart", () => {
    saveDraft("me", "c1", draft());
    expect(readDraft("me", "c2")).toBeNull();
    expect(readDraft("you", "c1")).toBeNull();
  });

  it("removes it once the box is empty, but not while it has a file", () => {
    saveDraft("me", "c1", draft({ files: [file] }));
    saveDraft("me", "c1", draft({ body: "", files: [file] }));
    expect(readDraft("me", "c1")?.files).toEqual([file]);
    saveDraft("me", "c1", draft({ body: " \n" }));
    expect(Object.keys(store)).toEqual([]);
  });

  it("does not get newer by being opened", () => {
    saveDraft("me", "c1", draft(), 0);
    saveDraft("me", "c1", draft(), 20 * DAY);
    expect(readDraft("me", "c1", 29 * DAY)).toEqual(draft());
    expect(readDraft("me", "c1", 31 * DAY)).toBeNull();
  });

  it("ignores what it cannot read, and a browser that blocks storage", () => {
    store["chat-draft:me:c1"] = "{oops";
    store["chat-draft:me:c2"] = "null";
    expect(readDraft("me", "c1")).toBeNull();
    expect(readDraft("me", "c2")).toBeNull();
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new Error("blocked");
      },
    });
    expect(() => saveDraft("me", "c1", draft())).not.toThrow();
    expect(readDraft("me", "c1")).toBeNull();
  });
});

describe("draftPreview", () => {
  it("is the words on one line, or what the files are", () => {
    saveDraft("me", "c1", draft({ body: "one\ntwo" }));
    expect(draftPreview("me", "c1")).toBe("one two");
    saveDraft("me", "c1", draft({ body: "", files: [file] }));
    expect(draftPreview("me", "c1")).toBe("Photo");
    expect(draftPreview("me", "c2")).toBeNull();
  });
});

describe("listening", () => {
  it("tells of changes here and in another tab, and only real ones", () => {
    const listener = vi.fn();
    const stop = subscribeToDrafts(listener);
    saveDraft("me", "c1", draft());
    saveDraft("me", "c1", draft());
    expect(listener).toHaveBeenCalledTimes(1);
    otherTab("chat-draft:me:c2");
    otherTab("something-else");
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    otherTab("chat-draft:me:c2");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("hands over this chat's draft from another tab, or null once it is sent there", () => {
    const callback = vi.fn();
    onDraftChangedElsewhere("me", "c1", callback);
    saveDraft("me", "c1", draft());
    expect(callback).not.toHaveBeenCalled();
    otherTab("chat-draft:me:c1");
    expect(callback).toHaveBeenLastCalledWith(draft());
    saveDraft("me", "c1", draft({ body: "" }));
    otherTab("chat-draft:me:c1");
    expect(callback).toHaveBeenLastCalledWith(null);
  });
});

describe("removeExpiredDrafts", () => {
  const now = 100 * DAY;
  beforeEach(() => {
    saveDraft("me", "old", draft({ files: [file] }), now - 31 * DAY);
    saveDraft("me", "new", draft(), now - 29 * DAY);
    saveDraft("you", "old", draft(), now - 31 * DAY);
  });

  it("removes only this user's old ones, with their files", async () => {
    const removeFiles = vi.fn(async () => {});
    await removeExpiredDrafts("me", removeFiles, now);
    expect(removeFiles.mock.calls).toEqual([[[file.storagePath]]]);
    expect(Object.keys(store).sort()).toEqual(["chat-draft:me:new", "chat-draft:you:old"]);
  });

  it("keeps one whose files could not be deleted, also when its chat is opened", async () => {
    await removeExpiredDrafts("me", () => Promise.reject(new Error("offline")), now);
    saveDraft("me", "old", draft({ body: "" }), now);
    expect(Object.keys(store)).toContain("chat-draft:me:old");
  });

  it("keeps one that was written again meanwhile", async () => {
    await removeExpiredDrafts(
      "me",
      async () => saveDraft("me", "old", draft({ body: "again" }), now),
      now,
    );
    expect(readDraft("me", "old", now)?.body).toBe("again");
  });
});
