import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/features/userAccess/logic/requireAdminOrAccountManager", () => ({
  requireAdminOrAccountManager: vi.fn(async () => undefined),
}));

const getQboAccessTokenAndRealmId = vi.fn(async () => ({
  accessToken: "token",
  realmId: "realm",
}));

vi.mock("@/features/quickbooks-integration/util", () => ({
  getQboAccessTokenAndRealmId: (...args: unknown[]) =>
    (getQboAccessTokenAndRealmId as any)(...args),
  getBaseUrl: () => "https://quickbooks.example/v3/company",
}));

import { GET } from "./route";
import { NextRequest } from "next/server";

const url = (params: Record<string, string>) =>
  new NextRequest(
    `http://localhost:3000/api/quickbooks/tax-percent?${new URLSearchParams(params).toString()}`,
  );

describe("GET /api/quickbooks/tax-percent — Canadian addresses", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Network is closed off: the Canadian cases assert fetch is never called,
    // and the US case relies on the outbound call failing.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network disabled in test");
      }),
    );
  });

  it("returns the Ontario rate without contacting QuickBooks", async () => {
    const res = await GET(url({ connectionId: "conn-1", state: "Ontario", subtotal: "100" }));

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.taxPercent).toBe(13);
    expect(json.taxMode).toBe("canada_static");
    expect(globalThis.fetch).not.toHaveBeenCalled();
    // No token is fetched either — a Canadian office needs no live connection.
    expect(getQboAccessTokenAndRealmId).not.toHaveBeenCalled();
  });

  it("combines GST and QST for Quebec", async () => {
    const res = await GET(url({ connectionId: "conn-1", state: "QC", subtotal: "200" }));

    const json = await res.json();
    expect(json.taxPercent).toBe(14.975);
    expect(json.totalTax).toBe(29.95);
    expect(json.totalWithTax).toBe(229.95);
  });

  it("accepts the two-letter code as well as the full province name", async () => {
    const byCode = await (await GET(url({ connectionId: "c", state: "ON" }))).json();
    const byName = await (await GET(url({ connectionId: "c", state: "Ontario" }))).json();
    expect(byCode.taxPercent).toBe(byName.taxPercent);
  });

  it("still requires a connectionId", async () => {
    const res = await GET(url({ state: "Ontario" }));
    expect(res.status).toBe(400);
  });

  it("falls through to the QuickBooks path for a US state", async () => {
    // Proves the Canadian branch does not swallow US addresses: the estimate
    // path runs and hits the stubbed fetch.
    const res = await GET(url({ connectionId: "conn-1", state: "California" }));

    expect(getQboAccessTokenAndRealmId).toHaveBeenCalled();
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.taxMode).toBeUndefined();
  });
});

/** A stubbed QuickBooks: answers each call the route makes by its URL. */
function stubQuickBooks(estimate: Record<string, unknown>) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: { method?: string }) => {
      calls.push(`${init?.method ?? "GET"} ${input}`);
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      if (input.includes("/preferences")) {
        return json({ Preferences: { TaxPrefs: { PartnerTaxEnabled: true } } });
      }
      if (input.includes("FROM%20Customer")) {
        return json({ QueryResponse: { Customer: [{ Id: "1", DisplayName: "Customer" }] } });
      }
      if (input.includes("FROM%20Item")) {
        return json({ QueryResponse: { Item: [{ Id: "7", Name: "Service" }] } });
      }
      if (input.includes("FROM%20TaxCode") || input.includes("FROM%20TaxRate")) {
        return json({ QueryResponse: {} });
      }
      if (input.includes("operation=delete")) return json({});
      if (input.includes("/estimate"))
        return json({ Estimate: { Id: "99", SyncToken: "0", ...estimate } });
      throw new Error(`unexpected call: ${input}`);
    }),
  );
  return calls;
}

describe("GET /api/quickbooks/tax-percent — US addresses, the zero-tax rule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 0% when QuickBooks says so with a tax block (Oregon has no sales tax)", async () => {
    stubQuickBooks({ TxnTaxDetail: { TotalTax: 0, TaxLine: [{ Amount: 0 }] } });

    const res = await GET(
      url({ connectionId: "conn-1", state: "Oregon", city: "Portland", subtotal: "100" }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.taxPercent).toBe(0);
    expect(json.taxMode).toBe("automated");
  });

  it("returns the rate when QuickBooks charged tax", async () => {
    stubQuickBooks({ TxnTaxDetail: { TotalTax: 6.5, TaxLine: [] } });

    const res = await GET(url({ connectionId: "conn-1", state: "FL", subtotal: "100" }));

    expect((await res.json()).taxPercent).toBe(6.5);
  });

  it("is an error, not 0%, when QuickBooks returns no tax block at all", async () => {
    stubQuickBooks({});

    const res = await GET(url({ connectionId: "conn-1", state: "FL", subtotal: "100" }));

    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.error).toMatch(/tax/i);
    expect(json.taxPercent).toBeUndefined();
  });

  it("is an error when the tax block has no numeric TotalTax", async () => {
    stubQuickBooks({ TxnTaxDetail: { TaxLine: [] } });

    const res = await GET(url({ connectionId: "conn-1", state: "FL", subtotal: "100" }));

    expect(res.status).toBe(502);
  });

  it("still deletes the temporary estimate when it reports the error", async () => {
    const calls = stubQuickBooks({});

    await GET(url({ connectionId: "conn-1", state: "FL", subtotal: "100" }));

    expect(calls.some((c) => c.startsWith("POST") && c.includes("operation=delete"))).toBe(true);
  });
});
