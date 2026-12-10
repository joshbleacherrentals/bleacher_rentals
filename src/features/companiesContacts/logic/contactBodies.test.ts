import { describe, expect, it, vi } from "vitest";
import { saveBodiesUntilDone, type ContactBodiesCall } from "./contactBodies";

const answer = (over: Partial<ContactBodiesCall>): ContactBodiesCall => ({
  saved: 0,
  gone: 0,
  failed: [],
  notStarted: 0,
  remaining: 0,
  ...over,
});

describe("saveBodiesUntilDone", () => {
  it("calls again after a call that ran out of time, until nothing is left", async () => {
    const call = vi
      .fn()
      .mockResolvedValueOnce(answer({ saved: 120, notStarted: 80, remaining: 130 }))
      .mockResolvedValueOnce(answer({ saved: 130, remaining: 0 }));
    const progress: number[] = [];

    const result = await saveBodiesUntilDone({ call, onProgress: (left) => progress.push(left) });

    expect(result).toEqual({ left: 0 });
    expect(call).toHaveBeenCalledTimes(2);
    expect(progress).toEqual([130, 0]);
  });

  it("skips the emails that failed on the next call", async () => {
    const call = vi
      .fn()
      .mockResolvedValueOnce(
        answer({ saved: 5, failed: [{ id: "bad", error: "500" }], notStarted: 3, remaining: 4 }),
      )
      .mockResolvedValueOnce(answer({ saved: 3, remaining: 1 }))
      .mockResolvedValueOnce(answer({ remaining: 1 }));

    const result = await saveBodiesUntilDone({ call });

    expect(call.mock.calls[1][0]).toEqual(["bad"]);
    expect(result).toEqual({ left: 1 });
  });

  it("stops when a call gets nothing done, leaving the rest for when they are opened", async () => {
    const call = vi
      .fn()
      .mockResolvedValue(answer({ failed: [{ id: "a", error: "500" }], remaining: 2 }));

    expect(await saveBodiesUntilDone({ call })).toEqual({ left: 2 });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("passes on a call that throws", async () => {
    const call = vi.fn().mockRejectedValue(new Error("offline"));
    await expect(saveBodiesUntilDone({ call })).rejects.toThrow("offline");
  });
});
