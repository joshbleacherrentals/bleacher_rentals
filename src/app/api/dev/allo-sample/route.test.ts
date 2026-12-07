import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { WebRole } from "@/features/userAccess/logic/determineAccess";

// Dev Tools → Allô Sample: developers only (permissionPageData.ts, "Dev Tools"), and never on a
// deployed build. Anyone else is refused before Allô is called.

const auth = vi.fn(async (): Promise<{ userId: string | null }> => ({ userId: "clerk_1" }));
vi.mock("@clerk/nextjs/server", () => ({ auth: () => auth() }));

const resolveUserAccessForRequest = vi.fn();
vi.mock("@/features/userAccess/logic/resolveUserAccessForRequest", () => ({
  resolveUserAccessForRequest: (id: string) => resolveUserAccessForRequest(id),
}));

const alloRequest = vi.fn();
vi.mock("@/features/allo/server/alloApi", () => ({
  alloRequest: (path: string, init?: unknown) => alloRequest(path, init),
}));

import { GET } from "./route";

const as = (roles: WebRole[]) =>
  resolveUserAccessForRequest.mockResolvedValue({
    status: "active",
    roles,
    userId: "u1",
    accountManagerId: null,
  });
const get = (query = "") => GET(new NextRequest(`http://localhost/api/dev/allo-sample${query}`));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/dev/allo-sample", () => {
  it("is not found on a deployed build", async () => {
    vi.stubEnv("NODE_ENV", "production");
    as(["developer"]);
    expect((await get()).status).toBe(404);
    expect(alloRequest).not.toHaveBeenCalled();
  });

  it("refuses a signed-out request", async () => {
    auth.mockResolvedValueOnce({ userId: null });
    expect((await get()).status).toBe(401);
  });

  it.each([["admin"], ["account_manager"], ["viewer"]] as const)("refuses %s", async (role) => {
    as([role]);
    expect((await get()).status).toBe(403);
    expect(alloRequest).not.toHaveBeenCalled();
  });

  it("refuses a bad query before calling Allô", async () => {
    as(["developer"]);
    expect((await get("?size=50")).status).toBe(400);
    expect(alloRequest).not.toHaveBeenCalled();
  });

  it("returns the search and each item with its transcript, untouched", async () => {
    as(["developer"]);
    const search = { data: [{ id: "cll-1" }, { id: "msg-2" }], pagination: { total_count: 2 } };
    alloRequest.mockImplementation(async (path: string) =>
      path.endsWith("/search") ? search : { data: { id: path } },
    );

    const res = await get("?size=2&type=CALL&contactNumber=905-499-3654");

    expect(res.status).toBe(200);
    expect(alloRequest).toHaveBeenCalledWith("/v2/api/conversations/items/search", {
      method: "POST",
      body: { size: 2, type: "CALL", contact_number: "+19054993654" },
    });
    expect(await res.json()).toEqual({
      search,
      items: [
        { data: { id: "/v2/api/conversations/items/cll-1?extend=transcript" } },
        { data: { id: "/v2/api/conversations/items/msg-2?extend=transcript" } },
      ],
    });
  });

  it("passes Allô's refusal back as a 502", async () => {
    as(["developer"]);
    alloRequest.mockRejectedValue(new Error("Allô 403: missing scope"));
    const res = await get();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Allô 403: missing scope" });
  });
});
