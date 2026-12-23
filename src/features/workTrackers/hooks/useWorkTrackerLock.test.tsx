import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import {
  Kysely,
  DummyDriver,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from "kysely";

const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (d) => new SqliteIntrospector(d),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

type Answer = { data: any[]; isLoading: boolean; isFetching: boolean };
const done = (data: any[]): Answer => ({ data, isLoading: false, isFetching: false });

// What the local database answers about a tracker and about a driver's week.
let trackerAnswer: (id: string) => Answer;
let weekAnswer: (driverUuid: string) => Answer;

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return testDb;
  },
}));

vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  useTypedQuery: (compiled: { sql: string; parameters: readonly string[] }) =>
    compiled.sql.includes("WorkTrackerGroups")
      ? weekAnswer(compiled.parameters[0])
      : trackerAnswer(compiled.parameters[0]),
}));

import { useWorkTrackerLock, type WorkTrackerLockInput } from "./useWorkTrackerLock";

function lockOf(input: Partial<WorkTrackerLockInput>) {
  let lock!: ReturnType<typeof useWorkTrackerLock>;
  function Probe() {
    lock = useWorkTrackerLock({
      workTrackerId: "wt-1",
      isAdmin: true,
      unlocked: false,
      next: { driverUuid: null, date: null },
      ...input,
    });
    return null;
  }
  renderToString(<Probe />);
  return lock;
}

const storedTracker = { id: "wt-1", driver_uuid: "driver-1", date: "2026-12-30" };
const billedWeek = {
  id: "group-1",
  driver_uuid: "driver-1",
  week_start: "2026-12-28",
  qbo_bill_id: "208",
};

describe("useWorkTrackerLock", () => {
  beforeEach(() => {
    trackerAnswer = (id) => done(id === "wt-1" ? [storedTracker] : []);
    weekAnswer = (driver) => done(driver === "driver-1" ? [billedWeek] : []);
  });

  // The Dashboard hands the window a tracker with no driver: the lock must not depend on it.
  it("locks a tracker of a billed week when all it is given is the id", () => {
    expect(lockOf({})).toMatchObject({
      isReady: true,
      billed: true,
      groupUuid: "group-1",
      lockState: "unlockable",
    });
    expect(lockOf({ isAdmin: false }).lockState).toBe("locked");
  });

  it("opens it for an administrator who has unlocked it", () => {
    expect(lockOf({ unlocked: true }).lockState).toBe("open");
  });

  it("does not count another day of the same week as a move", () => {
    const next = { driverUuid: "driver-1", date: "2027-01-01" };

    expect(lockOf({ unlocked: true, next }).intoBilledWeek).toBe(false);
  });

  it("is not ready while the stored tracker is still loading", () => {
    trackerAnswer = () => ({ data: [], isLoading: true, isFetching: true });

    expect(lockOf({}).isReady).toBe(false);
  });

  it("is not ready while the week's answer still belongs to the previous driver", () => {
    weekAnswer = () => ({
      data: [{ ...billedWeek, driver_uuid: "driver-9", qbo_bill_id: null }],
      isLoading: false,
      isFetching: true,
    });

    expect(lockOf({}).isReady).toBe(false);
  });

  it("is open for a week with no bill, and for a driver with no group at all", () => {
    weekAnswer = () => done([{ ...billedWeek, qbo_bill_id: null }]);
    expect(lockOf({})).toMatchObject({ isReady: true, lockState: "open" });

    weekAnswer = () => done([]);
    expect(lockOf({})).toMatchObject({ isReady: true, lockState: "open" });
  });

  it("lets a new tracker be edited but not saved into a billed week", () => {
    const next = { driverUuid: "driver-1", date: "2026-12-29" };

    expect(lockOf({ workTrackerId: null, next })).toMatchObject({
      isReady: true,
      lockState: "open",
      intoBilledWeek: true,
    });
  });
});
