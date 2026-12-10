import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { fillMissingBodiesUntil } from "./missingBodies";

const target = (id: string) => ({ id, mailbox: "a@bleacherrentals.com", googleId: `g-${id}` });

/** A fake inbox of emails without a body; `failing` ids always fail, and each fill costs `msEach`. */
function fakes(ids: string[], opts: { failing?: string[]; msEach?: number } = {}) {
  let now = 0;
  const missing = new Set(ids);
  const asked: string[][] = [];
  return {
    clock: () => now,
    asked,
    missing,
    next: async (limit: number, skip: readonly string[]) => {
      asked.push([...skip]);
      return [...missing]
        .filter((id) => !skip.includes(id))
        .slice(0, limit)
        .map(target);
    },
    fill: async (targets: { id: string }[], stopAt: number) => {
      const result = {
        saved: 0,
        gone: 0,
        failed: [] as { id: string; error: string }[],
        notStarted: 0,
      };
      for (const t of targets) {
        if (now >= stopAt) {
          result.notStarted++;
          continue;
        }
        now += opts.msEach ?? 100;
        if (opts.failing?.includes(t.id)) result.failed.push({ id: t.id, error: "nope" });
        else {
          missing.delete(t.id);
          result.saved++;
        }
      }
      return result;
    },
  };
}

describe("fillMissingBodiesUntil", () => {
  it("keeps taking batches until no email is left without a body", async () => {
    const f = fakes(Array.from({ length: 25 }, (_, i) => `e${i}`));
    const result = await fillMissingBodiesUntil({ ...f, stopAt: 1_000_000, batch: 10 });
    expect(result).toEqual({ saved: 25, gone: 0, failed: 0, batches: 3 });
    expect(f.missing.size).toBe(0);
  });

  it("stops at the deadline, leaving the rest for the next night", async () => {
    const f = fakes(
      Array.from({ length: 100 }, (_, i) => `e${i}`),
      { msEach: 100 },
    );
    const result = await fillMissingBodiesUntil({ ...f, stopAt: 1_500, batch: 10 });
    expect(result.saved).toBe(15);
    expect(f.missing.size).toBe(85);
  });

  it("skips an email that failed, so it cannot stall the rest", async () => {
    const f = fakes(["bad", "e1", "e2"], { failing: ["bad"] });
    const result = await fillMissingBodiesUntil({ ...f, stopAt: 1_000_000, batch: 1 });
    expect(result).toMatchObject({ saved: 2, failed: 1 });
    expect(f.asked.at(-1)).toContain("bad");
  });
});
