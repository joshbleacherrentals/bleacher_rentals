import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { WebRole } from "@/features/userAccess/logic/determineAccess";

// Dev Tools → Allô Backfill: developers only (permissionPageData.ts, "Dev Tools"). Anyone else
// is refused before Allô or the database is touched. The copying itself is tested in
// backfillPage.test.ts.

const auth = vi.fn(async (): Promise<{ userId: string | null }> => ({ userId: "clerk_1" }));
vi.mock("@clerk/nextjs/server", () => ({ auth: () => auth() }));

const resolveUserAccessForRequest = vi.fn();
vi.mock("@/features/userAccess/logic/resolveUserAccessForRequest", () => ({
  resolveUserAccessForRequest: (id: string) => resolveUserAccessForRequest(id),
}));

const backfillPage = vi.fn();
vi.mock("@/features/allo/server/backfillPage", () => ({
  backfillPage: (page: number, deps: unknown) => backfillPage(page, deps),
}));
vi.mock("@/features/allo/server/alloApi", () => ({ alloRequest: vi.fn() }));
vi.mock("@/utils/supabase/server", () => ({ createServiceRoleClient: async () => ({}) }));

import { POST } from "./route";

const as = (roles: WebRole[]) =>
  resolveUserAccessForRequest.mockResolvedValue({
    status: "active",
    roles,
    userId: "u1",
    accountManagerId: null,
  });
const post = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/allo/backfill", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => vi.clearAllMocks());

describe("POST /api/allo/backfill", () => {
  it("refuses a signed-out request", async () => {
    auth.mockResolvedValueOnce({ userId: null });
    expect((await post({ page: 1 })).status).toBe(401);
  });

  it.each([["admin"], ["account_manager"], ["viewer"], ["accountant"]] as const)(
    "refuses %s",
    async (role) => {
      as([role]);
      expect((await post({ page: 1 })).status).toBe(403);
      expect(backfillPage).not.toHaveBeenCalled();
    },
  );

  it.each([{}, { page: 0 }, { page: 1.5 }, { page: "1" }])("refuses body %j", async (body) => {
    as(["developer"]);
    expect((await post(body)).status).toBe(400);
    expect(backfillPage).not.toHaveBeenCalled();
  });

  it("runs the page and returns its counts", async () => {
    as(["developer"]);
    const result = { page: 2, totalPages: 9, hasMore: true, added: 3 };
    backfillPage.mockResolvedValue(result);

    const res = await post({ page: 2 });

    expect(res.status).toBe(200);
    expect(backfillPage).toHaveBeenCalledWith(2, expect.any(Object));
    expect(await res.json()).toEqual(result);
  });

  it("returns Allô's or the database's error as a 502", async () => {
    as(["developer"]);
    backfillPage.mockRejectedValue(new Error("Allô 429: slow down"));
    const res = await post({ page: 1 });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Allô 429: slow down" });
  });
});
