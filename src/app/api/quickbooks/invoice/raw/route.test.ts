import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A debugging address with no button anywhere: GET ?eventId=… shows the quote's invoice exactly as
// QuickBooks sends it. Any signed-in person with an active account may open it (decision of the
// product owner); 401/403 come from requireActiveUser. 400 for a missing or non-uuid eventId; 404
// for no such event, for no invoice link, and for an invoice QuickBooks no longer has; 409 when the
// quote's sales office has no QuickBooks connection. The answer is formatted JSON.

const requireActiveUser = vi.fn(async (): Promise<string> => "clerk_user");
vi.mock("@/features/userAccess/logic/requireActiveUser", () => ({
  requireActiveUser: () => requireActiveUser(),
}));

const stored = {
  event: { id: "event", qbo_invoice_id: "145", sales_office_uuid: "office" } as {
    id: string;
    qbo_invoice_id: string | null;
    sales_office_uuid: string | null;
  } | null,
  office: { quickbook_uuid: "connection-1" } as { quickbook_uuid: string | null } | null,
  error: null as { message: string } | null,
};
const getSupabaseAdmin = vi.fn(() => ({
  from: (table: string) => {
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => ({
        data: table === "Events" ? stored.event : stored.office,
        error: stored.error,
      }),
    };
    return chain;
  },
}));
vi.mock("@/features/quickbooks-integration/invoice/createInvoice", () => ({
  getSupabaseAdmin: () => getSupabaseAdmin(),
}));

const readRawQboInvoice = vi.fn();
vi.mock("@/features/quickbooks-integration/invoice/qboInvoiceApi", () => ({
  readRawQboInvoice: (...args: unknown[]) => readRawQboInvoice(...args),
}));

import { GET } from "./route";
import { NextRequest } from "next/server";

const EVENT_ID = "6f1d2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b";

const request = (query = `?eventId=${EVENT_ID}`) =>
  new NextRequest(`http://localhost:3000/api/quickbooks/invoice/raw${query}`);

const refusal = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const RAW_INVOICE = { Id: "145", DocNumber: "333466408", BillAddr: { Line1: "Bryce Jack" } };

describe("GET /api/quickbooks/invoice/raw", () => {
  const originalEnvironment = process.env.QBO_ENVIRONMENT;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.QBO_ENVIRONMENT = "production";
    requireActiveUser.mockImplementation(async () => "clerk_user");
    stored.event = { id: EVENT_ID, qbo_invoice_id: "145", sales_office_uuid: "office" };
    stored.office = { quickbook_uuid: "connection-1" };
    stored.error = null;
    readRawQboInvoice.mockResolvedValue(RAW_INVOICE);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    if (originalEnvironment === undefined) delete process.env.QBO_ENVIRONMENT;
    else process.env.QBO_ENVIRONMENT = originalEnvironment;
  });

  it("answers 401 for a missing session and reads nothing", async () => {
    requireActiveUser.mockImplementation(async () => {
      throw refusal(401, "Unauthorized");
    });

    const res = await GET(request());

    expect(res.status).toBe(401);
    expect(getSupabaseAdmin).not.toHaveBeenCalled();
    expect(readRawQboInvoice).not.toHaveBeenCalled();
  });

  it("answers 403 for an inactive account and reads nothing", async () => {
    requireActiveUser.mockImplementation(async () => {
      throw refusal(403, "Forbidden");
    });

    const res = await GET(request());

    expect(res.status).toBe(403);
    expect(readRawQboInvoice).not.toHaveBeenCalled();
  });

  it.each([
    ["", "missing"],
    ["?eventId=not-a-uuid", "not a uuid"],
  ])("answers 400 for an eventId that is %s", async (query) => {
    const res = await GET(request(query));

    expect(res.status).toBe(400);
    expect(getSupabaseAdmin).not.toHaveBeenCalled();
  });

  it("answers 404 when there is no such event", async () => {
    stored.event = null;

    const res = await GET(request());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Quote not found." });
    expect(readRawQboInvoice).not.toHaveBeenCalled();
  });

  it("answers 404 with its own message when the quote has no invoice link", async () => {
    stored.event = { id: EVENT_ID, qbo_invoice_id: null, sales_office_uuid: "office" };

    const res = await GET(request());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "This quote has no QuickBooks invoice yet." });
  });

  it("answers 409 when the sales office has no QuickBooks connection", async () => {
    stored.office = { quickbook_uuid: null };

    const res = await GET(request());

    expect(res.status).toBe(409);
    expect(readRawQboInvoice).not.toHaveBeenCalled();
  });

  it("answers 404 when QuickBooks no longer has the invoice", async () => {
    readRawQboInvoice.mockResolvedValue(null);

    const res = await GET(request());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "QuickBooks has no invoice 145 in this company." });
  });

  it("returns the invoice as QuickBooks sent it, with the environment, as formatted JSON", async () => {
    const res = await GET(request());

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    const text = await res.text();
    expect(text).toContain("\n  ");
    expect(JSON.parse(text)).toEqual({
      eventId: EVENT_ID,
      qboEnvironment: "production",
      qboInvoiceId: "145",
      invoice: RAW_INVOICE,
    });
    expect(readRawQboInvoice).toHaveBeenCalledWith("connection-1", "145");
  });

  it("says sandbox when the server talks to the QuickBooks sandbox", async () => {
    process.env.QBO_ENVIRONMENT = "sandbox";

    const res = await GET(request());

    expect((await res.json()).qboEnvironment).toBe("sandbox");
  });

  it("answers 500 with the message when QuickBooks fails", async () => {
    readRawQboInvoice.mockRejectedValue(new Error("QuickBooks invoice read failed: 500"));

    const res = await GET(request());

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "QuickBooks invoice read failed: 500" });
  });
});
