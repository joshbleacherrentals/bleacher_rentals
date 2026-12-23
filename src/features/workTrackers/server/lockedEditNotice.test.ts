import { describe, expect, it, vi } from "vitest";
import {
  processLockedEditNotice,
  sendPendingLockedEditNotices,
  type NoticeDeps,
  type SweepStore,
  type UnlockRow,
} from "./lockedEditNotice";

const admin = { id: "u-admin", email: "ada@bleacherrentals.com", name: "Ada Admin", isAdmin: true };

const row = (over: Partial<UnlockRow> = {}): UnlockRow => ({
  id: "e1",
  work_tracker_uuid: "t1",
  worktracker_group_uuid: "g1",
  edited_by_user_uuid: "u-admin",
  reason: "Pay was wrong",
  changes: [
    { table: "WorkTrackers", op: "update", fields: { pay_cents: { from: 10000, to: 12000 } } },
  ],
  bill_changed: true,
  created_at: "2026-12-21T15:05:00.000Z",
  closed_at: "2026-12-21T15:05:02.000Z",
  emailed_at: null,
  ...over,
});

function setup(unlock: UnlockRow | null = row(), claim = true) {
  const store: SweepStore = {
    listUnsent: vi.fn(async () => (unlock ? [unlock] : [])),
    getEditor: vi.fn(async () => ({ email: "ada@bleacherrentals.com", name: "Ada Admin" })),
    getUnlock: vi.fn(async () => unlock),
    claim: vi.fn(async () => claim),
    release: vi.fn(async () => {}),
    getGroup: vi.fn(async () => ({ driver_uuid: "d1", week_start: "2026-09-21" })),
    namesFor: vi.fn(async () => ({
      drivers: { d1: "Dan Driver" },
      types: {},
      bleachers: {},
    })),
  };
  const deps: NoticeDeps = {
    store,
    financeEmail: "finance@bleacherrentals.com",
    guard: vi.fn(async (to: string) => ({ to, blocked: [] as string[] })),
    getAccessToken: vi.fn(async () => "token"),
    send: vi.fn(async () => {}),
  };
  return { store, deps };
}

describe("processLockedEditNotice", () => {
  it("emails finance as the administrator and marks the row emailed", async () => {
    const { store, deps } = setup();
    const out = await processLockedEditNotice(deps, admin, "e1");
    expect(out).toEqual({ status: 200, body: { ok: true } });
    expect(deps.getAccessToken).toHaveBeenCalledWith("ada@bleacherrentals.com");
    expect(deps.send).toHaveBeenCalledTimes(1);
    const raw = Buffer.from((deps.send as any).mock.calls[0][1], "base64url").toString("utf8");
    expect(raw).toContain("To: finance@bleacherrentals.com");
    expect(raw).toContain("From:");
    expect(raw).toContain("ada@bleacherrentals.com");
    expect(store.claim).toHaveBeenCalledWith("e1");
    expect(store.release).not.toHaveBeenCalled();
  });

  it("refuses a user who is not an administrator, before reading anything", async () => {
    const { store, deps } = setup();
    const out = await processLockedEditNotice(deps, { ...admin, isAdmin: false }, "e1");
    expect(out.status).toBe(403);
    expect(store.getUnlock).not.toHaveBeenCalled();
    expect(deps.send).not.toHaveBeenCalled();
  });

  it("answers 404 for a row that does not exist, or that is another administrator's", async () => {
    expect((await processLockedEditNotice(setup(null).deps, admin, "e1")).status).toBe(404);
    const other = setup(row({ edited_by_user_uuid: "u-other" }));
    expect((await processLockedEditNotice(other.deps, admin, "e1")).status).toBe(404);
    expect(other.deps.send).not.toHaveBeenCalled();
  });

  it("answers 409 while the Save is still running, and when it was already emailed", async () => {
    const open = setup(row({ closed_at: null }));
    expect((await processLockedEditNotice(open.deps, admin, "e1")).status).toBe(409);
    const done = setup(row({ emailed_at: "2026-12-21T15:06:00.000Z" }));
    expect((await processLockedEditNotice(done.deps, admin, "e1")).status).toBe(409);
    expect(open.deps.send).not.toHaveBeenCalled();
    expect(done.deps.send).not.toHaveBeenCalled();
  });

  it("sends once: a second request that loses the claim answers 409 and sends nothing", async () => {
    const { deps } = setup(row(), false);
    const out = await processLockedEditNotice(deps, admin, "e1");
    expect(out.status).toBe(409);
    expect(deps.send).not.toHaveBeenCalled();
  });

  it("gives the claim back when Google refuses, so a retry can send", async () => {
    const { store, deps } = setup();
    (deps.send as any).mockRejectedValue(new Error("gmail down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await processLockedEditNotice(deps, admin, "e1");
    err.mockRestore();
    expect(out.status).toBe(502);
    expect(store.release).toHaveBeenCalledWith("e1");
  });

  it("gives the claim back when the mailbox cannot be used", async () => {
    const { store, deps } = setup();
    (deps.getAccessToken as any).mockRejectedValue(new Error("no delegation"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await processLockedEditNotice(deps, admin, "e1");
    err.mockRestore();
    expect(out.status).toBe(502);
    expect(store.release).toHaveBeenCalledWith("e1");
  });

  it("refuses, and gives the claim back, when the development allowlist blocks finance", async () => {
    const { store, deps } = setup();
    (deps.guard as any).mockResolvedValue({ to: null, blocked: ["finance@bleacherrentals.com"] });
    const out = await processLockedEditNotice(deps, admin, "e1");
    expect(out.status).toBe(403);
    expect(deps.send).not.toHaveBeenCalled();
    expect(store.release).toHaveBeenCalledWith("e1");
  });
});

describe("sendPendingLockedEditNotices (the daily job, D21)", () => {
  const now = new Date("2026-12-22T12:00:00.000Z");

  it("emails a Save the browser never sent, from the administrator who made it", async () => {
    const { store, deps } = setup();
    const out = await sendPendingLockedEditNotices({ ...deps, store }, now);
    expect(out).toEqual({ sent: 1, failed: 0 });
    expect(deps.getAccessToken).toHaveBeenCalledWith("ada@bleacherrentals.com");
    expect(store.claim).toHaveBeenCalledWith("e1");
  });

  it("asks for rows that are closed, or opened more than two minutes ago", async () => {
    const { store, deps } = setup();
    await sendPendingLockedEditNotices({ ...deps, store }, now);
    expect(store.listUnsent).toHaveBeenCalledWith("2026-12-22T11:58:00.000Z");
  });

  it("sends nothing another request has already claimed", async () => {
    const { store, deps } = setup(row(), false);
    const out = await sendPendingLockedEditNotices({ ...deps, store }, now);
    expect(out).toEqual({ sent: 0, failed: 0 });
    expect(deps.send).not.toHaveBeenCalled();
  });

  it("gives the claim back when the email fails, and goes on to the next", async () => {
    const { store, deps } = setup();
    (store.listUnsent as any).mockResolvedValue([row(), row({ id: "e2" })]);
    (deps.send as any).mockRejectedValueOnce(new Error("gmail down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await sendPendingLockedEditNotices({ ...deps, store }, now);
    err.mockRestore();
    expect(out).toEqual({ sent: 1, failed: 1 });
    expect(store.release).toHaveBeenCalledWith("e1");
  });

  it("leaves a Save whose editor has no company mailbox to send from", async () => {
    const { store, deps } = setup();
    (store.getEditor as any).mockResolvedValue({ email: "ada@gmail.com", name: "Ada" });
    const out = await sendPendingLockedEditNotices({ ...deps, store }, now);
    expect(out).toEqual({ sent: 0, failed: 1 });
    expect(store.claim).not.toHaveBeenCalled();
    expect(deps.send).not.toHaveBeenCalled();
  });
});
