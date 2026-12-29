import { beforeEach, describe, expect, it, vi } from "vitest";
import { canEditWorkTrackerByUuid } from "./workTrackerEditAccess";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";

const borrowedBy = vi.hoisted(() => ({ zones: [] as string[] }));

vi.mock("@/components/providers/SystemProvider", async () => {
  const { DummyDriver, Kysely, SqliteAdapter, SqliteIntrospector, SqliteQueryCompiler } =
    await import("kysely");
  return {
    db: new Kysely({
      dialect: {
        createAdapter: () => new SqliteAdapter(),
        createDriver: () => new DummyDriver(),
        createIntrospector: (kysely) => new SqliteIntrospector(kysely),
        createQueryCompiler: () => new SqliteQueryCompiler(),
      },
    }),
  };
});

// A released tracker the user made, on a bleacher of "zone-home".
vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  typedGetAll: async (compiled: { sql: string }) =>
    compiled.sql.includes("SubrentalEvents")
      ? borrowedBy.zones.map((zoneUuid) => ({ bleacherUuid: "bleacher-1", zoneUuid }))
      : [
          {
            created_by_user_uuid: "me",
            driver_uuid: null,
            status: "released",
            date: "2027-01-05",
            bleacher_uuid: "bleacher-1",
            zone_uuid: "zone-home",
            pickup_address_uuid: null,
            dropoff_address_uuid: null,
          },
        ],
}));

vi.mock("./workTrackerBilledWeek", () => ({ isWeekBilled: async () => false }));

// An account manager of the bleacher's zone and of "zone-b", lead of "zone-b" only.
const accountManager = (leadZoneIds: string[]) =>
  usePermissionsStore.setState({
    isAdmin: false,
    isAccountManager: true,
    accountManagerZoneIds: ["zone-home", "zone-b"],
    leadZoneIds,
    userId: "me",
  });

describe("canEditWorkTrackerByUuid — a released tracker on a lent bleacher", () => {
  beforeEach(() => {
    borrowedBy.zones = ["zone-b"];
  });

  it("lets the lead of the borrowing zone change it", async () => {
    accountManager(["zone-b"]);
    await expect(canEditWorkTrackerByUuid("wt-1")).resolves.toBe(true);
  });

  it("refuses an account manager who leads neither zone", async () => {
    accountManager([]);
    await expect(canEditWorkTrackerByUuid("wt-1")).resolves.toBe(false);
  });

  it("refuses that lead when their zone does not borrow the bleacher on that date", async () => {
    borrowedBy.zones = [];
    accountManager(["zone-b"]);
    await expect(canEditWorkTrackerByUuid("wt-1")).resolves.toBe(false);
  });
});
