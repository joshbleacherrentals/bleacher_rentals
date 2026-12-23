import { describe, expect, it, vi } from "vitest";
import {
  DummyDriver,
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from "kysely";

const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new SqliteIntrospector(db),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return testDb;
  },
}));

import {
  buildCloseLockedEdit,
  buildOpenLockedEdit,
  runLockedEdit,
  sendLockedEditNotice,
} from "./workTrackerLockedEdit";

const input = {
  reason: "  pay was wrong  ",
  workTrackerUuid: "t1",
  groupUuid: "g1",
  userUuid: "u1",
};

describe("buildOpenLockedEdit", () => {
  it("inserts an open, empty row with the trimmed reason", () => {
    const q = buildOpenLockedEdit({ ...input, id: "e1", nowIso: "2026-12-21T10:00:00.000Z" });
    expect(q.sql).toContain('insert into "WorkTrackerLockedEdits"');
    expect(q.parameters).toEqual(
      expect.arrayContaining([
        "e1",
        "t1",
        "g1",
        "u1",
        "pay was wrong",
        "2026-12-21T10:00:00.000Z",
        "[]",
        0,
      ]),
    );
    // Open: no closed_at and no emailed_at are written.
    expect(q.sql).not.toContain("closed_at");
    expect(q.sql).not.toContain("emailed_at");
  });
});

describe("buildCloseLockedEdit", () => {
  it("sets closed_at on that row only", () => {
    const q = buildCloseLockedEdit("e1", "2026-12-21T10:00:01.000Z");
    expect(q.sql).toContain('update "WorkTrackerLockedEdits"');
    expect(q.sql).toContain('"closed_at"');
    expect(q.parameters).toEqual(["2026-12-21T10:00:01.000Z", "e1"]);
  });
});

describe("runLockedEdit", () => {
  function deps() {
    const calls: string[] = [];
    return {
      calls,
      deps: {
        execute: vi.fn(async (statements: { sql: string }[]) => {
          calls.push(statements[0].sql.startsWith("insert") ? "open" : "close");
        }),
        newId: () => "e1",
        now: () => "2026-12-21T10:00:00.000Z",
      },
    };
  }

  it("opens the unlock, then does the work, then closes it, and returns both", async () => {
    const { calls, deps: d } = deps();
    const work = vi.fn(async () => {
      calls.push("work");
      return "saved";
    });
    const out = await runLockedEdit(d, input, work);
    expect(calls).toEqual(["open", "work", "close"]);
    expect(out).toEqual({ id: "e1", result: "saved" });
  });

  it("closes the unlock even when the work throws, and rethrows", async () => {
    const { calls, deps: d } = deps();
    const work = async () => {
      calls.push("work");
      throw new Error("save failed");
    };
    await expect(runLockedEdit(d, input, work)).rejects.toThrow("save failed");
    expect(calls).toEqual(["open", "work", "close"]);
  });

  it("does not let a failed close hide the work's own error", async () => {
    const { deps: d } = deps();
    let n = 0;
    d.execute.mockImplementation(async () => {
      n += 1;
      if (n === 2) throw new Error("close failed");
    });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      runLockedEdit(d, input, async () => {
        throw new Error("save failed");
      }),
    ).rejects.toThrow("save failed");
    err.mockRestore();
  });

  it("refuses a blank reason before anything is written", async () => {
    const { calls, deps: d } = deps();
    await expect(runLockedEdit(d, { ...input, reason: "   " }, async () => 1)).rejects.toThrow(
      /reason/i,
    );
    expect(calls).toEqual([]);
  });
});

describe("sendLockedEditNotice", () => {
  it("waits for the upload queue, then asks the server, and answers true on success", async () => {
    const order: string[] = [];
    const ok = await sendLockedEditNotice("e1", {
      waitForUploads: async () => {
        order.push("wait");
        return true;
      },
      post: async (id) => {
        order.push(`post ${id}`);
        return { ok: true };
      },
    });
    expect(order).toEqual(["wait", "post e1"]);
    expect(ok).toBe(true);
  });

  it("answers false, without asking, when the upload did not finish in time", async () => {
    const post = vi.fn();
    const ok = await sendLockedEditNotice("e1", { waitForUploads: async () => false, post });
    expect(ok).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it("answers false when the server refuses or cannot be reached", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      await sendLockedEditNotice("e1", {
        waitForUploads: async () => true,
        post: async () => ({ ok: false }),
      }),
    ).toBe(false);
    expect(
      await sendLockedEditNotice("e1", {
        waitForUploads: async () => true,
        post: async () => {
          throw new Error("offline");
        },
      }),
    ).toBe(false);
    err.mockRestore();
  });
});
