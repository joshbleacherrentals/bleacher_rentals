import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const auth = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: () => auth() }));
const resolveUserAccessForRequest = vi.fn();
vi.mock("@/features/userAccess/logic/resolveUserAccessForRequest", () => ({
  resolveUserAccessForRequest: (id: string) => resolveUserAccessForRequest(id),
}));
vi.mock("@/utils/supabase/server", () => ({ createServiceRoleClient: async () => ({}) }));
const runContactHistoryBatch = vi.fn();
vi.mock("@/features/gmail-integration/server/contactHistory", () => ({
  runContactHistoryBatch: (...args: unknown[]) => runContactHistoryBatch(...args),
}));

import { POST } from "./route";

const CONTACT = "0b8c7c64-9d3e-4c32-9a43-3c1a6f0e4b11";
const call = (body: unknown) =>
  POST(
    new NextRequest("http://localhost:3000/api/gmail/contact-history", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ userId: "clerk_1" });
  resolveUserAccessForRequest.mockResolvedValue({ status: "active", roles: ["viewer"] });
  runContactHistoryBatch.mockResolvedValue({ pulled: 1, remaining: 0 });
});

describe("POST /api/gmail/contact-history", () => {
  it("pulls only that contact, whatever the role of whoever saved it", async () => {
    const res = await call({ contactUuid: CONTACT });

    expect(res.status).toBe(200);
    expect(runContactHistoryBatch).toHaveBeenCalledWith(
      {},
      { only: [CONTACT], startedAt: expect.any(Number) },
    );
  });

  it("refuses someone signed out or not active", async () => {
    auth.mockResolvedValueOnce({ userId: null });
    expect((await call({ contactUuid: CONTACT })).status).toBe(401);

    resolveUserAccessForRequest.mockResolvedValueOnce({ status: "blocked" });
    expect((await call({ contactUuid: CONTACT })).status).toBe(403);
    expect(runContactHistoryBatch).not.toHaveBeenCalled();
  });

  it("refuses a request without a contact id", async () => {
    expect((await call({ contactUuid: "x" })).status).toBe(400);
  });
});
