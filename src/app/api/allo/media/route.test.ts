import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { WebRole } from "@/features/userAccess/logic/determineAccess";

// Recordings and pictures on the Calls and Texts tabs: the roles that can read calls
// (canReadAlloCommunications, permissionPageData.ts "Calls and texts"). Anyone else is refused
// before Allô is asked.

const auth = vi.fn(async (): Promise<{ userId: string | null }> => ({ userId: "clerk_1" }));
vi.mock("@clerk/nextjs/server", () => ({ auth: () => auth() }));

const resolveUserAccessForRequest = vi.fn();
vi.mock("@/features/userAccess/logic/resolveUserAccessForRequest", () => ({
  resolveUserAccessForRequest: (id: string) => resolveUserAccessForRequest(id),
}));

const alloRequest = vi.fn();
vi.mock("@/features/allo/server/alloApi", () => ({
  alloRequest: (path: string) => alloRequest(path),
}));

import { GET } from "./route";

const as = (roles: WebRole[]) =>
  resolveUserAccessForRequest.mockResolvedValue({
    status: "active",
    roles,
    userId: "u1",
    accountManagerId: null,
  });
const get = (query: string) => GET(new NextRequest(`http://localhost/api/allo/media${query}`));

beforeEach(() => vi.clearAllMocks());

describe("GET /api/allo/media", () => {
  it("refuses a signed-out request", async () => {
    auth.mockResolvedValueOnce({ userId: null });
    expect((await get("?id=cll-1")).status).toBe(401);
  });

  it.each([["developer"], ["maintainer"], ["driver"]] as const)("refuses %s", async (role) => {
    as([role]);
    expect((await get("?id=cll-1")).status).toBe(403);
    expect(alloRequest).not.toHaveBeenCalled();
  });

  it.each(["", "?id=../me", "?id=fax-1", "?id=msg-1"])("refuses %s", async (query) => {
    as(["admin"]);
    expect((await get(query)).status).toBe(400);
    expect(alloRequest).not.toHaveBeenCalled();
  });

  it("returns a fresh recording link for a call", async () => {
    as(["viewer"]);
    alloRequest.mockResolvedValue({
      data: { url: "https://rec", expires_at: "2026-12-07T20:00Z" },
    });

    const res = await get("?id=cll-ABC");

    expect(alloRequest).toHaveBeenCalledWith("/v2/api/conversations/items/cll-ABC/recording");
    expect(await res.json()).toEqual({ url: "https://rec", expiresAt: "2026-12-07T20:00Z" });
  });

  it("returns the named picture's fresh link for a text", async () => {
    as(["account_manager"]);
    alloRequest.mockResolvedValue({
      data: {
        attachments: [
          { file_name: "a.png", download_url: "https://a" },
          { file_name: "b.png", download_url: "https://b", download_expires_at: "soon" },
        ],
      },
    });

    const res = await get("?id=msg-1&file=b.png");

    expect(alloRequest).toHaveBeenCalledWith("/v2/api/conversations/items/msg-1");
    expect(await res.json()).toEqual({ url: "https://b", expiresAt: "soon" });
  });

  it("says when Allô no longer has the file or recording", async () => {
    as(["accountant"]);
    alloRequest.mockResolvedValue({ data: { attachments: [] } });
    expect((await get("?id=msg-1&file=gone.png")).status).toBe(404);
    alloRequest.mockResolvedValue({ data: {} });
    expect((await get("?id=cll-1")).status).toBe(404);
  });

  it("passes Allô's failure back as a 502", async () => {
    as(["admin"]);
    alloRequest.mockRejectedValue(new Error("Allô 500: down"));
    const res = await get("?id=cll-1");
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Allô 500: down" });
  });
});
