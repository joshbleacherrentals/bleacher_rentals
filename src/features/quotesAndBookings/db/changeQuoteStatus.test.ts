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

const logSingleChange = vi.fn((..._args: unknown[]) => Promise.resolve());
vi.mock("./logEventChanges", () => ({
  logSingleChange: (...args: unknown[]) => logSingleChange(...args),
}));

const triage = vi.fn((..._args: unknown[]) => Promise.resolve());
vi.mock("@/features/alerts/triage", () => ({ triage: (...args: unknown[]) => triage(...args) }));

const postFinanceBookedNotice = vi.fn();
vi.mock("../utils/notifyFinanceBooked", async () => ({
  ...(await vi.importActual<typeof import("../utils/notifyFinanceBooked")>(
    "../utils/notifyFinanceBooked",
  )),
  postFinanceBookedNotice: (...args: unknown[]) => postFinanceBookedNotice(...args),
}));

import { changeQuoteStatus } from "./changeQuoteStatus";

const supabase = {} as never;

beforeEach(() => {
  executed.length = 0;
  logSingleChange.mockClear();
  triage.mockClear();
  postFinanceBookedNotice.mockClear();
});

describe("changeQuoteStatus", () => {
  it("writes the status to the event, with the booked date when it becomes booked", async () => {
    await changeQuoteStatus(
      { eventId: "ev-1", from: "quoted", to: "booked", refreshAlerts: true },
      supabase,
      "user-1",
    );

    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toMatch(/^update "Events" set /);
    expect(executed[0].sql).toContain('"event_status" = ?');
    expect(executed[0].sql).toContain('"booked_at" = coalesce("booked_at", ?)');
    expect(executed[0].sql).toContain('"lost_reason" = ?');
    expect(executed[0].parameters).toContain("booked");
    expect(executed[0].parameters).toContain("ev-1");
  });

  it("keeps the first booked date when a quote is booked again", async () => {
    await changeQuoteStatus(
      { eventId: "ev-1", from: "quoted", to: "booked", refreshAlerts: true },
      supabase,
      "user-1",
    );

    expect(executed[0].sql).toContain('"booked_at" = coalesce("booked_at", ?)');
  });

  it("keeps the booked date of a quote coming back from unsigned changes", async () => {
    await changeQuoteStatus(
      { eventId: "ev-1", from: "unsigned_changes", to: "booked", refreshAlerts: true },
      supabase,
      "user-1",
    );

    expect(executed[0].sql).toContain('"booked_at" = coalesce("booked_at", ?)');
  });

  it("keeps the booked date when a booked quote is sent again", async () => {
    await changeQuoteStatus(
      { eventId: "ev-1", from: "booked", to: "quoted", refreshAlerts: true },
      supabase,
      "user-1",
    );

    expect(executed[0].sql).not.toContain('"booked_at"');
  });

  it("keeps the booked date when a booked quote is marked lost, so undoing it loses nothing", async () => {
    await changeQuoteStatus(
      {
        eventId: "ev-1",
        from: "booked",
        to: "lost",
        lostReason: "price_too_high",
        refreshAlerts: true,
      },
      supabase,
      "user-1",
    );

    expect(executed[0].sql).not.toContain('"booked_at"');
  });

  it("logs the change on the event", async () => {
    await changeQuoteStatus(
      { eventId: "ev-1", from: "quoted", to: "booked", refreshAlerts: true },
      supabase,
      "user-1",
    );

    expect(logSingleChange).toHaveBeenCalledWith(
      supabase,
      "ev-1",
      "user-1",
      "event_status",
      "quoted",
      "booked",
      "status_change",
    );
  });

  it("refreshes the alerts of the event when the device holds them", async () => {
    await changeQuoteStatus(
      {
        eventId: "ev-1",
        from: "quoted",
        to: "lost",
        lostReason: "price_too_high",
        refreshAlerts: true,
      },
      supabase,
      "user-1",
    );

    expect(triage).toHaveBeenCalledTimes(1);
    expect(triage).toHaveBeenCalledWith("Events", { id: "ev-1" }, supabase);
  });

  // An accountant's device does not sync Alerts, UserAlerts or BleacherEvents (sync_rules.yaml:
  // "Deliberately not synced"). Run there, the cascade finds no alert to update, reads the event as
  // having no bleachers and uploads new Alerts rows for it. The cost is stale alerts (nothing
  // server-side re-derives an event's alerts), which is the lesser harm.
  it("does not refresh the alerts when the device does not hold them (an accountant's)", async () => {
    await changeQuoteStatus(
      { eventId: "ev-1", from: "quoted", to: "booked", refreshAlerts: false },
      supabase,
      "user-1",
    );

    expect(executed).toHaveLength(1);
    expect(logSingleChange).toHaveBeenCalledTimes(1);
    expect(triage).not.toHaveBeenCalled();
  });

  it("tells finance when a quote becomes booked, whoever booked it", async () => {
    await changeQuoteStatus(
      { eventId: "ev-1", from: "quoted", to: "booked", refreshAlerts: false },
      supabase,
      "user-1",
    );
    expect(postFinanceBookedNotice).toHaveBeenCalledWith("ev-1");

    postFinanceBookedNotice.mockClear();
    await changeQuoteStatus(
      { eventId: "ev-1", from: "booked", to: "quoted", refreshAlerts: false },
      supabase,
      "user-1",
    );
    expect(postFinanceBookedNotice).not.toHaveBeenCalled();
  });

  it("refuses a change the quote may not make, and writes nothing", async () => {
    await expect(
      changeQuoteStatus(
        { eventId: "ev-1", from: "booked", to: "draft", refreshAlerts: true },
        supabase,
        "user-1",
      ),
    ).rejects.toThrow(/cannot be changed to/i);

    expect(executed).toHaveLength(0);
    expect(logSingleChange).not.toHaveBeenCalled();
    expect(triage).not.toHaveBeenCalled();
  });

  it("does nothing when the status is the one it already has", async () => {
    await changeQuoteStatus(
      { eventId: "ev-1", from: "quoted", to: "quoted", refreshAlerts: true },
      supabase,
      "user-1",
    );

    expect(executed).toHaveLength(0);
    expect(logSingleChange).not.toHaveBeenCalled();
    expect(triage).not.toHaveBeenCalled();
  });
});
