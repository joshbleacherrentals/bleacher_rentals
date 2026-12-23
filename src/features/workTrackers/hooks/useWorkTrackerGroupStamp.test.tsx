import { describe, expect, it, vi } from "vitest";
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

let rows: object[] = [];

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return testDb;
  },
}));
vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  useTypedQuery: () => ({ data: rows }),
}));

import { useWorkTrackerGroupStamp } from "./useWorkTrackerGroupStamp";

function stamp() {
  let value: string | null = null;
  function Probe() {
    value = useWorkTrackerGroupStamp("driver-1", "2026-12-28");
    return null;
  }
  renderToString(<Probe />);
  return value;
}

describe("useWorkTrackerGroupStamp", () => {
  it("changes when the week is marked Bill needs update", () => {
    rows = [{ status: "qbo_bill_created", qbo_bill_id: "208", bill_needs_update: 0 }];
    const before = stamp();
    rows = [{ status: "qbo_bill_created", qbo_bill_id: "208", bill_needs_update: 1 }];

    expect(stamp()).not.toBe(before);
  });

  it("is null for a week with no group", () => {
    rows = [];

    expect(stamp()).toBeNull();
  });
});
