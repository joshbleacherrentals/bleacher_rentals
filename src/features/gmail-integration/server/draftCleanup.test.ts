import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./delegatedAuth", () => ({
  GMAIL_READONLY_SCOPE: "readonly-scope",
  getDelegatedAccessToken: async () => "token",
}));

const getMessageLabels = vi.fn();
const listMessageIds = vi.fn();
vi.mock("./gmailMessages", async () => {
  const actual = await vi.importActual<typeof import("./gmailMessages")>("./gmailMessages");
  return {
    GmailApiError: actual.GmailApiError,
    getMessageLabels: (...args: unknown[]) => getMessageLabels(...args),
    listMessageIds: (...args: unknown[]) => listMessageIds(...args),
  };
});

import { GmailApiError } from "./gmailMessages";
import {
  gmailLabelLookup,
  runDraftCleanup,
  searchableMessageId,
  type CleanupCandidate,
  type CleanupStore,
  type LabelLookup,
} from "./draftCleanup";

const row = (id: string): CleanupCandidate => ({
  id,
  mailbox: "katie@co.com",
  google_id: `g-${id}`,
  google_message_id: `<${id}@mail.gmail.com>`,
  subject: `Subject ${id}`,
  to_addresses: "allen@x.edu",
  date: "2026-12-11T15:09:24.000Z",
});

function memoryStore(rows: CleanupCandidate[]) {
  const removed: string[] = [];
  const store: CleanupStore = {
    async next(after, limit) {
      const rest = rows.filter((r) => !removed.includes(r.id) && (!after || r.id > after));
      return { rows: rest.slice(0, limit), total: rest.length };
    },
    async remove(ids) {
      removed.push(...ids);
    },
  };
  return { store, removed };
}

const labels: Record<string, string[] | "gone" | Error> = {
  "g-a": ["INBOX"],
  "g-b": ["DRAFT"],
  "g-c": "gone",
  "g-d": new Error("Gmail API 500: busy"),
  "g-e": ["SENT", "DRAFT"],
};
const lookup: LabelLookup = async ({ google_id }) => {
  const value = labels[google_id];
  if (value instanceof Error) throw value;
  return value;
};

describe("runDraftCleanup", () => {
  it("a check only lists the drafts and deletes nothing", async () => {
    const { store, removed } = memoryStore(["a", "b", "c", "d", "e"].map(row));
    const result = await runDraftCleanup({ store, lookup, after: null, dryRun: true });

    expect(result.drafts.map((d) => d.id).sort()).toEqual(["b", "e"]);
    expect(result.drafts[0]).not.toHaveProperty("google_id");
    expect(result.drafts[0]).not.toHaveProperty("google_message_id");
    expect(result.deleted).toBe(0);
    expect(removed).toEqual([]);
  });

  it("deletes only what Gmail calls a draft, keeping emails Gmail no longer has and failures", async () => {
    const { store, removed } = memoryStore(["a", "b", "c", "d", "e"].map(row));
    const result = await runDraftCleanup({ store, lookup, after: null, dryRun: false });

    expect(removed.sort()).toEqual(["b", "e"]);
    expect(result.deleted).toBe(2);
    expect(result.gone).toEqual(["c"]);
    expect(result.failed).toEqual([{ id: "d", error: "Gmail API 500: busy" }]);
    expect(result.checked).toBe(5);
  });

  it("pages through by id until every row is checked", async () => {
    const { store } = memoryStore(["a", "b", "c", "d", "e"].map(row));
    const first = await runDraftCleanup({ store, lookup, after: null, dryRun: true, limit: 2 });
    expect(first.nextAfter).toBe("b");
    expect(first.remaining).toBe(3);

    const second = await runDraftCleanup({ store, lookup, after: "b", dryRun: true, limit: 2 });
    expect(second.nextAfter).toBe("d");

    const last = await runDraftCleanup({ store, lookup, after: "d", dryRun: true, limit: 2 });
    expect(last.checked).toBe(1);
    expect(last.nextAfter).toBeNull();
    expect(last.remaining).toBe(0);
  });
});

describe("searchableMessageId", () => {
  it("drops the angle brackets of an ordinary Message-ID", () => {
    expect(searchableMessageId("<CAD4vGMU1RPv-5a53TwA@mail.gmail.com>")).toBe(
      "CAD4vGMU1RPv-5a53TwA@mail.gmail.com",
    );
  });

  it("refuses anything that could carry a Gmail search operator", () => {
    expect(searchableMessageId(null)).toBeNull();
    expect(searchableMessageId("<a b@x>")).toBeNull();
    expect(searchableMessageId("<a@x} OR {in:anywhere>")).toBeNull();
    expect(searchableMessageId('<"a"@x>')).toBeNull();
    expect(searchableMessageId("<no-at-sign>")).toBeNull();
  });
});

describe("gmailLabelLookup", () => {
  const katie = {
    mailbox: "katie@co.com",
    google_id: "old-id",
    google_message_id: "<m1@mail.gmail.com>",
  };
  const notFound = new GmailApiError(404, "Not Found");

  it("returns the labels when the saved id still exists", async () => {
    getMessageLabels.mockReset().mockResolvedValueOnce(["DRAFT"]);
    listMessageIds.mockReset();
    expect(await gmailLabelLookup()(katie)).toEqual(["DRAFT"]);
    expect(listMessageIds).not.toHaveBeenCalled();
  });

  it("finds a draft saved again under a new id by its Message-ID", async () => {
    getMessageLabels.mockReset().mockRejectedValueOnce(notFound).mockResolvedValueOnce(["DRAFT"]);
    listMessageIds.mockReset().mockResolvedValueOnce({ ids: ["new-id"], hasMore: false });

    expect(await gmailLabelLookup()(katie)).toEqual(["DRAFT"]);
    expect(listMessageIds).toHaveBeenCalledWith("token", "rfc822msgid:m1@mail.gmail.com", 5);
    expect(getMessageLabels).toHaveBeenLastCalledWith("token", "new-id");
  });

  it("is not a draft when a real copy shares the Message-ID", async () => {
    getMessageLabels
      .mockReset()
      .mockRejectedValueOnce(notFound)
      .mockResolvedValueOnce(["DRAFT"])
      .mockResolvedValueOnce(["SENT"]);
    listMessageIds.mockReset().mockResolvedValueOnce({ ids: ["d", "s"], hasMore: false });

    expect(await gmailLabelLookup()(katie)).toEqual(["SENT"]);
  });

  it("is gone when nothing in the mailbox has its Message-ID", async () => {
    getMessageLabels.mockReset().mockRejectedValueOnce(notFound);
    listMessageIds.mockReset().mockResolvedValueOnce({ ids: [], hasMore: false });
    expect(await gmailLabelLookup()(katie)).toBe("gone");
  });

  it("is gone without searching when the Message-ID is missing or unsafe", async () => {
    getMessageLabels.mockReset().mockRejectedValue(notFound);
    listMessageIds.mockReset();
    expect(await gmailLabelLookup()({ ...katie, google_message_id: null })).toBe("gone");
    expect(await gmailLabelLookup()({ ...katie, google_message_id: "<a b@x>" })).toBe("gone");
    expect(listMessageIds).not.toHaveBeenCalled();
  });

  it("passes on a real Gmail failure instead of calling it gone", async () => {
    getMessageLabels.mockReset().mockRejectedValueOnce(new GmailApiError(500, "busy"));
    await expect(gmailLabelLookup()(katie)).rejects.toThrow("Gmail API 500: busy");
  });
});
