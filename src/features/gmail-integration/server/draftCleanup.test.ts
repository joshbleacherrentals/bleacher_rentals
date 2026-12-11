import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./delegatedAuth", () => ({
  GMAIL_READONLY_SCOPE: "readonly-scope",
  getDelegatedAccessToken: vi.fn(),
}));

import {
  runDraftCleanup,
  type CleanupCandidate,
  type CleanupStore,
  type LabelLookup,
} from "./draftCleanup";

const row = (id: string): CleanupCandidate => ({
  id,
  mailbox: "katie@co.com",
  google_id: `g-${id}`,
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
const lookup: LabelLookup = async (_mailbox, googleId) => {
  const value = labels[googleId];
  if (value instanceof Error) throw value;
  return value;
};

describe("runDraftCleanup", () => {
  it("a check only lists the drafts and deletes nothing", async () => {
    const { store, removed } = memoryStore(["a", "b", "c", "d", "e"].map(row));
    const result = await runDraftCleanup({ store, lookup, after: null, dryRun: true });

    expect(result.drafts.map((d) => d.id).sort()).toEqual(["b", "e"]);
    expect(result.drafts[0]).not.toHaveProperty("google_id");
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
