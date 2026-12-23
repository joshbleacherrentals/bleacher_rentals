import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * A week that already has a QuickBooks bill is only ever updated: a second bill would be a second
 * payment to the driver, and the database refuses to record its id
 * (docs/specs/work-tracker-billed-week-lock.md D14).
 */

type Result = { data: unknown; error: unknown };

// What each table answers, whether the query ends in single(), maybeSingle() or a plain await.
let tables: Record<string, Result>;
let groupUpdates: { data: any; id: unknown }[];
let qboCalls: { method: string; url: string; body: any }[];
let billRead: { status: number; body: unknown };
// What QuickBooks answers a search for this week's bill, and what saving the group answers.
let billSearch: { status: number; bills: unknown[] };
let saveResult: Result;
// How many writes of a bill QuickBooks answers "too early" before it takes one.
let tooEarly: number;

// The two database functions only the server may call (spec D20): what each answers, and the order of
// everything that matters: snapshot, trackers read, bill written, group saved, settled.
let events: string[];
let snapshotResult: Result;
let settleResult: Result;
let settleArgs: unknown[];

vi.mock("@/utils/supabase/server", () => ({
  createServiceRoleClient: async () => ({
    rpc: async (name: string, args: unknown) => {
      if (name === "work_tracker_bill_snapshot") {
        events.push("snapshot");
        return snapshotResult;
      }
      events.push("settle");
      settleArgs.push(args);
      return settleResult;
    },
  }),
}));
vi.mock("@/features/userAccess/logic/requireAuth", () => ({
  requireAuth: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/features/quickbooks-integration/util", () => ({
  getBaseUrl: () => "https://qbo.test",
  getQboAccessTokenAndRealmId: vi.fn().mockResolvedValue({ accessToken: "t", realmId: "r" }),
}));
vi.mock("@/features/workTrackers/generatePdf", () => ({
  generateDriverPdfBuffer: vi.fn(),
}));
vi.mock("@/utils/supabase/getClerkSupabaseServerClient", () => ({
  createServerSupabaseClient: () => ({
    from: (table: string) => {
      const answer = () => {
        if (table === "WorkTrackers") events.push("trackers");
        return Promise.resolve(tables[table] ?? { data: [], error: null });
      };
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        gte: () => chain,
        lt: () => chain,
        single: answer,
        maybeSingle: answer,
        then: (resolve: any, reject: any) => answer().then(resolve, reject),
        update: (data: unknown) => ({
          eq: (_col: string, id: unknown) => {
            groupUpdates.push({ data, id });
            events.push("save group");
            const saved = () => Promise.resolve(saveResult);
            return {
              select: saved,
              then: (resolve: any, reject: any) => saved().then(resolve, reject),
            };
          },
        }),
      };
      return chain;
    },
  }),
}));

import { POST } from "./route";
import { NextRequest } from "next/server";

const DRIVER = "driver-1";
const WEEK = "2026-10-05";
const GROUP = "group-1";

function makeRequest(body: Record<string, unknown> = {}) {
  return new NextRequest("http://localhost:3000/api/quickbooks/create-bill", {
    method: "POST",
    body: JSON.stringify({
      driverUuid: DRIVER,
      startDate: WEEK,
      workTrackerGroupId: GROUP,
      ...body,
    }),
    headers: { "Content-Type": "application/json" },
  });
}

const weekGroup = (qboBillId: string | null): Result => ({
  data: { id: GROUP, driver_uuid: DRIVER, week_start: WEEK, qbo_bill_id: qboBillId },
  error: null,
});

/** The bills written to QuickBooks: a payload with no Id is a new bill. */
const billsSent = () => qboCalls.filter((c) => c.method === "POST");
const billReads = () => qboCalls.filter((c) => c.method === "GET" && c.url.includes("/bill/"));
const requestIdOf = (call: { url: string }) => new URL(call.url).searchParams.get("requestid");

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  groupUpdates = [];
  qboCalls = [];
  events = [];
  settleArgs = [];
  snapshotResult = { data: [{ id: "wt-1", pay_cents: 12000 }], error: null };
  settleResult = { data: false, error: null };
  billRead = { status: 200, body: { Bill: { Id: "BILL-1", SyncToken: "7" } } };
  billSearch = { status: 200, bills: [] };
  saveResult = { data: [{ id: GROUP }], error: null };
  tooEarly = 0;
  tables = {
    WorkTrackerGroups: weekGroup("BILL-1"),
    Drivers: {
      data: {
        id: DRIVER,
        vendor_uuid: "vendor-1",
        user_uuid: null,
        vendor: { id: "vendor-1", qbo_vendor_id: "V1", qbo_connection_uuid: "conn-1" },
      },
      error: null,
    },
    QboConnections: { data: { qbo_tax_code_id: "NON" }, error: null },
    WorkTrackers: {
      data: [{ id: "wt-1", pay_cents: 12000, work_tracker_type_uuid: "type-1" }],
      error: null,
    },
    ZoneQboClasses: { data: [], error: null },
    WorkTrackerTypeQboAccounts: {
      data: [{ work_tracker_type_uuid: "type-1", qbo_account_id: "A1" }],
      error: null,
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { method: string; body?: string }) => {
      const body = init.body ? JSON.parse(init.body) : null;
      qboCalls.push({ method: init.method, url, body });
      if (init.method === "POST") events.push("bill written");
      if (url.includes("/query?")) {
        return new Response(JSON.stringify({ QueryResponse: { Bill: billSearch.bills } }), {
          status: billSearch.status,
        });
      }
      if (init.method === "GET") {
        return new Response(JSON.stringify(billRead.body), { status: billRead.status });
      }
      if (tooEarly > 0) {
        tooEarly -= 1;
        return new Response("{}", { status: 425 });
      }
      return new Response(JSON.stringify({ Bill: { Id: body.Id ?? "BILL-NEW" } }));
    }),
  );
});

describe("POST /api/quickbooks/create-bill — a week that already has a bill", () => {
  it("updates that bill when asked to create one (Try Again after a failed update)", async () => {
    const res = await POST(makeRequest());

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ billId: "BILL-1", updated: true });
    expect(billReads().map((c) => c.url)).toEqual([
      "https://qbo.test/r/bill/BILL-1?minorversion=40",
    ]);
    expect(billsSent()).toHaveLength(1);
    expect(billsSent()[0].body).toMatchObject({ Id: "BILL-1", SyncToken: "7" });
    expect(groupUpdates).toEqual([
      {
        id: GROUP,
        data: { qbo_bill_id: "BILL-1", status: "qbo_bill_created" },
      },
    ]);
  });

  it("records the update on the week's group when the request names none", async () => {
    await POST(makeRequest({ workTrackerGroupId: null }));

    expect(billsSent()[0].body).toMatchObject({ Id: "BILL-1" });
    expect(groupUpdates.map((u) => u.id)).toEqual([GROUP]);
  });

  it("sends nothing when QuickBooks cannot give the bill back, and marks the week errored", async () => {
    billRead = { status: 400, body: { Fault: { Error: [{ Message: "Object Not Found" }] } } };

    const res = await POST(makeRequest());

    expect(res.status).toBe(400);
    expect(billsSent()).toEqual([]);
    expect(groupUpdates).toEqual([{ id: GROUP, data: { status: "qbo_bill_error" } }]);
  });

  it("sends nothing when the bill comes back without a version", async () => {
    billRead = { status: 200, body: {} };

    const res = await POST(makeRequest());

    expect(res.status).toBe(500);
    expect(billsSent()).toEqual([]);
  });

  it("uses the version the window already holds for Update Bill", async () => {
    await POST(makeRequest({ billId: "BILL-1", syncToken: "3" }));

    expect(billReads()).toEqual([]);
    expect(billsSent()[0].body).toMatchObject({ Id: "BILL-1", SyncToken: "3" });
  });

  it("updates the week's own bill even when the request names another", async () => {
    await POST(makeRequest({ billId: "BILL-OTHER", syncToken: "3" }));

    expect(billsSent()).toHaveLength(1);
    expect(billsSent()[0].body).toMatchObject({ Id: "BILL-1", SyncToken: "7" });
  });

  it("creates a bill for a week that has none", async () => {
    tables.WorkTrackerGroups = weekGroup(null);

    const res = await POST(makeRequest());

    expect(await res.json()).toMatchObject({ billId: "BILL-NEW", updated: false });
    expect(billReads()).toEqual([]);
    expect(billsSent()[0].body.Id).toBeUndefined();
  });

  it("sends nothing when the week's bill cannot be looked up", async () => {
    tables.WorkTrackerGroups = { data: null, error: { message: "timeout" } };

    const res = await POST(makeRequest({ workTrackerGroupId: null }));

    expect(res.status).toBe(500);
    expect(qboCalls).toEqual([]);
  });

  describe("never a second bill", () => {
    beforeEach(() => {
      tables.WorkTrackerGroups = weekGroup(null);
    });

    it("records a new bill on the week's group when the request names none", async () => {
      await POST(makeRequest({ workTrackerGroupId: null }));

      expect(groupUpdates.map((u) => [u.id, u.data.qbo_bill_id])).toEqual([[GROUP, "BILL-NEW"]]);
    });

    it("creates nothing for a week that has no group to record the bill on", async () => {
      tables.WorkTrackerGroups = { data: null, error: null };

      const res = await POST(makeRequest({ workTrackerGroupId: null }));

      expect(res.status).toBe(409);
      expect(billsSent()).toEqual([]);
    });

    it("sends the same requestid for the same week, so a repeat gets the same bill", async () => {
      await POST(makeRequest());
      await POST(makeRequest());

      const ids = billsSent().map(requestIdOf);
      expect(ids[0]).toBeTruthy();
      expect(ids[0]!.length).toBeLessThanOrEqual(50);
      expect(ids[1]).toBe(ids[0]);
    });

    it("marks the bill with the week's group, so it can be found again", async () => {
      await POST(makeRequest());

      expect(billsSent()[0].body.PrivateNote).toBe(`Dash bill ${GROUP}`);
    });

    it("updates the bill QuickBooks already holds for this week, when saving it had failed", async () => {
      billSearch.bills = [{ Id: "BILL-7", SyncToken: "2", PrivateNote: `Dash bill ${GROUP}` }];

      const res = await POST(makeRequest());

      expect(await res.json()).toMatchObject({ billId: "BILL-7", updated: true });
      expect(billsSent()).toHaveLength(1);
      expect(billsSent()[0].body).toMatchObject({ Id: "BILL-7", SyncToken: "2" });
      expect(groupUpdates.map((u) => u.data.qbo_bill_id)).toEqual(["BILL-7"]);
    });

    it("leaves another driver's bill with the same number alone", async () => {
      billSearch.bills = [{ Id: "BILL-7", SyncToken: "2", PrivateNote: "Dash bill other-group" }];

      await POST(makeRequest());

      expect(billsSent()[0].body.Id).toBeUndefined();
    });

    it("sends nothing when QuickBooks cannot be searched", async () => {
      billSearch = { status: 500, bills: [] };

      const res = await POST(makeRequest());

      expect(res.status).toBe(500);
      expect(billsSent()).toEqual([]);
    });

    it.each([
      ["the database refuses the write", { data: null, error: { message: "timeout" } }],
      ["the write changes no row", { data: [], error: null }],
    ])("answers with an error when %s", async (_why, result) => {
      saveResult = result;

      const res = await POST(makeRequest());

      expect(res.status).toBe(500);
      expect((await res.json()).error).toMatch(/BILL-NEW[^]*not be saved/);
    });

    it("does not update a bill the request names for a week that has none", async () => {
      await POST(makeRequest({ billId: "BILL-OTHER", syncToken: "3" }));

      expect(billsSent()[0].body.Id).toBeUndefined();
    });

    it("waits for the bill another request is making, instead of failing the week", async () => {
      vi.useFakeTimers();
      tooEarly = 2;

      const pending = POST(makeRequest());
      await vi.runAllTimersAsync();
      const res = await pending;
      vi.useRealTimers();

      expect(await res.json()).toMatchObject({ billId: "BILL-NEW" });
      expect(new Set(billsSent().map(requestIdOf)).size).toBe(1);
      expect(groupUpdates.map((u) => u.data.status)).toEqual(["qbo_bill_created"]);
    });
  });
});

/**
 * A week can lose its last work tracker after its bill was made (an unlocked delete). The bill is
 * not deleted and no other is made: Update Bill brings the same one to $0 (D19).
 */
describe("POST /api/quickbooks/create-bill — a billed week with no work trackers left", () => {
  const line = {
    Id: "1",
    DetailType: "AccountBasedExpenseLineDetail",
    Amount: 120,
    Description: "From A to B",
    AccountBasedExpenseLineDetail: {
      AccountRef: { value: "A1", name: "Hauling" },
      TaxCodeRef: { value: "NON" },
      ClassRef: { value: "C1" },
      BillableStatus: "NotBillable",
    },
  };

  beforeEach(() => {
    tables.WorkTrackers = { data: [], error: null };
    billRead = { status: 200, body: { Bill: { Id: "BILL-1", SyncToken: "7", Line: [line] } } };
  });

  it("writes the same bill with one $0 line on the account it was billed to", async () => {
    const res = await POST(makeRequest({ billId: "BILL-1", syncToken: "3" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ billId: "BILL-1", updated: true, totalAmount: 0 });
    expect(billsSent()).toHaveLength(1);
    expect(billsSent()[0].body).toMatchObject({ Id: "BILL-1", SyncToken: "7" });
    expect(billsSent()[0].body.Line).toEqual([
      {
        DetailType: "AccountBasedExpenseLineDetail",
        Amount: 0,
        Description: "No work trackers this week",
        AccountBasedExpenseLineDetail: {
          AccountRef: { value: "A1", name: "Hauling" },
          TaxCodeRef: { value: "NON" },
          ClassRef: { value: "C1" },
        },
      },
    ]);
    expect(groupUpdates).toEqual([
      {
        id: GROUP,
        data: { qbo_bill_id: "BILL-1", status: "qbo_bill_created" },
      },
    ]);
  });

  it("does the same for Try Again, which names no bill", async () => {
    const res = await POST(makeRequest());

    expect(res.status).toBe(200);
    expect(billsSent()[0].body.Line).toHaveLength(1);
    expect(billsSent()[0].body.Line[0].Amount).toBe(0);
  });

  it("sends nothing when the bill has no account line to keep", async () => {
    billRead = { status: 200, body: { Bill: { Id: "BILL-1", SyncToken: "7", Line: [] } } };

    const res = await POST(makeRequest());

    expect(res.status).toBe(500);
    expect((await res.json()).error).toMatch(/no expense line/);
    expect(billsSent()).toEqual([]);
  });

  it("has nothing to make for a week with no bill", async () => {
    tables.WorkTrackerGroups = weekGroup(null);

    const res = await POST(makeRequest());

    expect(res.status).toBe(404);
    expect(billsSent()).toEqual([]);
  });
});

describe("POST /api/quickbooks/create-bill — a tracker changed while the bill was made", () => {
  it("snapshots before reading the trackers and settles after saving the bill", async () => {
    const res = await POST(makeRequest());

    expect(res.status).toBe(200);
    expect(events).toEqual(["snapshot", "trackers", "bill written", "save group", "settle"]);
    expect(settleArgs).toEqual([{ p_group: GROUP, p_billed: snapshotResult.data }]);
    expect((await res.json()).needsUpdate).toBe(false);
  });

  it("says the bill has to be updated again when the database finds a difference", async () => {
    settleResult = { data: true, error: null };

    const res = await POST(makeRequest());

    expect((await res.json()).needsUpdate).toBe(true);
  });

  it("sends nothing to QuickBooks when the snapshot cannot be taken", async () => {
    snapshotResult = { data: null, error: { message: "down" } };

    const res = await POST(makeRequest());

    expect(res.status).toBe(500);
    expect(billsSent()).toEqual([]);
  });

  it("does not report success when the bill could not be checked", async () => {
    settleResult = { data: null, error: { message: "down" } };

    const res = await POST(makeRequest());

    expect(res.status).toBe(500);
    expect((await res.json()).error).toMatch(/Update QuickBooks Bill/);
  });
});
