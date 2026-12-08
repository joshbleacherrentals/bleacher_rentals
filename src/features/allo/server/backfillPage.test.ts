import { describe, expect, it, vi } from "vitest";
import {
  BACKFILL_PAGE_SIZE,
  DETAIL_START_INTERVAL_MS,
  backfillPage,
  type BackfillDeps,
} from "./backfillPage";
import type { AlloItem } from "../logic/toCommunicationRow";

const base = {
  direction: "INBOUND",
  allo_number: "+19055813833",
  contact_number: "+17064904772",
  date: "2026-12-07T17:00:00Z",
};
const callStub = (id: string): AlloItem => ({ ...base, id, type: "CALL", result: "ANSWERED" });
const sms = (id: string): AlloItem => ({ ...base, id, type: "SMS", content: "hi" });

function deps(items: AlloItem[], have: string[] = [], hasMore = true) {
  const d = {
    search: vi.fn(async ({ page }: { page: number; size: number }) => ({
      data: items,
      pagination: { page, total_pages: 9, total_count: 420, has_more: hasMore },
    })),
    getItem: vi.fn(async (id: string) => ({ ...callStub(id), summary: `summary of ${id}` })),
    existingIds: vi.fn(async (ids: string[]) => new Set(ids.filter((id) => have.includes(id)))),
    save: vi.fn(async (_rows: Parameters<BackfillDeps["save"]>[0]) => {}),
    now: () => "2026-12-07T19:00:00.000Z",
    sleep: vi.fn(async (_ms: number) => {}),
  } satisfies BackfillDeps;
  return d;
}

describe("backfillPage", () => {
  it("asks Allô for the requested page", async () => {
    const d = deps([]);
    await backfillPage(3, d);
    expect(d.search).toHaveBeenCalledWith({ page: 3, size: BACKFILL_PAGE_SIZE });
  });

  it("copies only what is new: calls fetched with their summary, texts as found", async () => {
    const d = deps([callStub("cll-old"), callStub("cll-new"), sms("msg-new")], ["cll-old"]);

    const result = await backfillPage(1, d);

    expect(d.getItem).toHaveBeenCalledTimes(1);
    expect(d.getItem).toHaveBeenCalledWith("cll-new");
    const saved = d.save.mock.calls[0][0];
    expect(saved.map((s) => [s.row.allo_id, s.row.summary])).toEqual([
      ["cll-new", "summary of cll-new"],
      ["msg-new", null],
    ]);
    expect(result).toEqual({
      page: 1,
      totalPages: 9,
      totalCount: 420,
      hasMore: true,
      scanned: 3,
      alreadyHad: 1,
      added: 2,
      skipped: 0,
    });
  });

  it("adds nothing and calls Allô only once on a page it already copied", async () => {
    const d = deps([callStub("cll-1"), sms("msg-1")], ["cll-1", "msg-1"]);

    const result = await backfillPage(2, d);

    expect(d.getItem).not.toHaveBeenCalled();
    expect(d.save).not.toHaveBeenCalled();
    expect(result).toMatchObject({ alreadyHad: 2, added: 0, skipped: 0 });
  });

  it("skips faxes without asking for them", async () => {
    const d = deps([{ ...base, id: "fax-1", type: "FAX" }, sms("msg-1")]);

    const result = await backfillPage(1, d);

    expect(d.existingIds).toHaveBeenCalledWith(["msg-1"]);
    expect(result).toMatchObject({ scanned: 2, added: 1, skipped: 1 });
  });

  it("counts an item missing its basics as skipped, not added", async () => {
    const d = deps([{ ...sms("msg-1"), contact_number: undefined }]);
    const result = await backfillPage(1, d);
    expect(d.save).not.toHaveBeenCalled();
    expect(result).toMatchObject({ added: 0, skipped: 1 });
  });

  it("reports the last page", async () => {
    const result = await backfillPage(9, deps([], [], false));
    expect(result).toMatchObject({ hasMore: false, scanned: 0 });
  });

  it("fails the whole page when Allô fails, so nothing half-copied is counted", async () => {
    const d = deps([callStub("cll-1")]);
    d.getItem.mockRejectedValueOnce(new Error("Allô 429: too many requests"));
    await expect(backfillPage(1, d)).rejects.toThrow("Allô 429");
    expect(d.save).not.toHaveBeenCalled();
  });

  it("spaces out call fetches so Allô's 20 a second is never reached", async () => {
    vi.useFakeTimers();
    try {
      const d = deps([callStub("cll-1"), sms("msg-1"), callStub("cll-2"), callStub("cll-3")]);
      await backfillPage(1, d);
      // Texts need no fetch; the three calls start 0, 1 and 2 intervals in.
      expect(d.sleep.mock.calls).toEqual([
        [DETAIL_START_INTERVAL_MS],
        [2 * DETAIL_START_INTERVAL_MS],
      ]);
      expect(1000 / DETAIL_START_INTERVAL_MS).toBeLessThan(20);
      const saved = d.save.mock.calls[0][0].map((s) => s.row.allo_id);
      expect(saved).toEqual(["cll-1", "msg-1", "cll-2", "cll-3"]);
    } finally {
      vi.useRealTimers();
    }
  });
});
