import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  Kysely,
  DummyDriver,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
  type CompiledQuery,
} from "kysely";

const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (d) => new SqliteIntrospector(d),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

const executed: CompiledQuery[] = [];

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return testDb;
  },
}));
vi.mock("@/lib/powersync/typedQuery", () => ({
  typedExecute: (compiled: CompiledQuery) => {
    executed.push(compiled);
    return Promise.resolve();
  },
}));

import { changeSigningLikelihood } from "./changeSigningLikelihood";

beforeEach(() => {
  executed.length = 0;
});

// Spec: docs/specs/signing-likelihood.md §3.3. No Log row (D10) and no Supabase call: the only
// write is the local one.
describe("changeSigningLikelihood", () => {
  it.each([0, 40, 100])(
    "writes %i to this event's signing_likelihood and nothing else",
    async (to) => {
      const changed = await changeSigningLikelihood({ eventId: "ev-1", from: null, to });

      expect(changed).toBe(true);
      expect(executed).toHaveLength(1);
      expect(executed[0].sql).toBe(`update "Events" set "signing_likelihood" = ? where "id" = ?`);
      expect(executed[0].parameters).toEqual([to, "ev-1"]);
    },
  );

  it("writes null to clear the value", async () => {
    expect(await changeSigningLikelihood({ eventId: "ev-1", from: 40, to: null })).toBe(true);
    expect(executed[0].parameters).toEqual([null, "ev-1"]);
  });

  it("writes nothing when the value is the one already stored", async () => {
    expect(await changeSigningLikelihood({ eventId: "ev-1", from: 40, to: 40 })).toBe(false);
    expect(await changeSigningLikelihood({ eventId: "ev-1", from: 0, to: 0 })).toBe(false);
    expect(await changeSigningLikelihood({ eventId: "ev-1", from: null, to: null })).toBe(false);
    expect(executed).toHaveLength(0);
  });

  it.each([-1, 101, 37.5, NaN])("refuses %s and writes nothing", async (to) => {
    await expect(changeSigningLikelihood({ eventId: "ev-1", from: null, to })).rejects.toThrow(
      "Enter a whole number from 0 to 100",
    );
    expect(executed).toHaveLength(0);
  });
});
