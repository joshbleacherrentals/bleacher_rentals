import { beforeEach, describe, expect, it, vi } from "vitest";

const row = (id: string, status: string, date: string) => ({
  workTracker: { id, status, date, driver_uuid: "driver-1" },
});

let weekRows: ReturnType<typeof row>[];

vi.mock("@/components/providers/SystemProvider", () => ({ db: {} }));
vi.mock("@/lib/powersync/typedQuery", () => ({ typedExecute: vi.fn() }));
vi.mock("./notifications", () => ({
  buildReleaseAllNotification: vi.fn(),
  insertDriverNotification: vi.fn(),
}));
vi.mock("./db", () => ({
  fetchWorkTrackersForUserUuidAndStartDate: vi.fn(async () => ({ workTrackers: weekRows })),
}));
// The week of 2026-12-28 has a QuickBooks bill.
vi.mock("./workTrackerBilledWeek", () => ({
  fetchBilledWeekKeys: vi.fn(async () => new Set(["driver-1|2026-12-28"])),
}));

import { fetchReleasableDrafts } from "./releaseAllDraftWorkTrackers";

describe("fetchReleasableDrafts", () => {
  beforeEach(() => {
    weekRows = [
      row("billed-draft", "draft", "2026-12-30"),
      row("open-draft", "draft", "2027-01-05"),
      row("released", "released", "2027-01-05"),
    ];
  });

  // The preview counts these, so it must not promise the driver a trip that stays locked.
  it("is the drafts that Release All can release: none of a billed week", async () => {
    const drafts = await fetchReleasableDrafts({} as never, "user-1", "2026-12-28");

    expect(drafts.map((d) => d.workTracker.id)).toEqual(["open-draft"]);
  });
});
