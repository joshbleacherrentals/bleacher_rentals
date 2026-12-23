import { describe, expect, it } from "vitest";
import { setWorkTrackerGroupStatus } from "./setWorkTrackerGroupStatus";

const clientAnswering = (result: { data: { id: string }[] | null; error: unknown }) =>
  ({
    from: () => ({ update: () => ({ eq: () => ({ select: async () => result }) }) }),
  }) as never;

describe("setWorkTrackerGroupStatus", () => {
  it("resolves when the week was changed", async () => {
    const client = clientAnswering({ data: [{ id: "g1" }], error: null });

    await expect(setWorkTrackerGroupStatus(client, "g1", "draft")).resolves.toBeUndefined();
  });

  // Row level security answers a refused update with no error and no rows.
  it("fails when the database changed nothing, so no success is shown", async () => {
    const client = clientAnswering({ data: [], error: null });

    await expect(setWorkTrackerGroupStatus(client, "g1", "draft")).rejects.toThrow("permission");
  });

  it("passes the database's error on", async () => {
    const client = clientAnswering({ data: null, error: { message: "boom" } });

    await expect(setWorkTrackerGroupStatus(client, "g1", "draft")).rejects.toThrow("boom");
  });
});
