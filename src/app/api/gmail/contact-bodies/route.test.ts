import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const requireContactEmailPuller = vi.fn();
vi.mock("@/features/userAccess/logic/requireContactEmailAccess", () => ({
  requireContactEmailPuller: () => requireContactEmailPuller(),
}));
vi.mock("@/utils/supabase/server", () => ({ createServiceRoleClient: async () => ({}) }));

const fillContactBodies = vi.fn();
vi.mock("@/features/gmail-integration/server/contactBodies", () => ({
  fillContactBodies: (...args: unknown[]) => fillContactBodies(...args),
}));

import { POST } from "./route";

const CONTACT = "0b8c7c64-9d3e-4c32-9a43-3c1a6f0e4b11";
const FAILED = "1b8c7c64-9d3e-4c32-9a43-3c1a6f0e4b11";
const call = (body: unknown) =>
  POST(
    new NextRequest("http://localhost:3000/api/gmail/contact-bodies", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  requireContactEmailPuller.mockResolvedValue("clerk_1");
  fillContactBodies.mockResolvedValue({
    saved: 3,
    gone: 0,
    failed: [],
    notStarted: 0,
    remaining: 0,
  });
});

describe("POST /api/gmail/contact-bodies", () => {
  it("fills the contact's bodies, passing on the ids to skip, and says what is left", async () => {
    const res = await call({ contactUuid: CONTACT, skip: [FAILED, "not-a-uuid", 5] });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      saved: 3,
      gone: 0,
      failed: [],
      notStarted: 0,
      remaining: 0,
    });
    expect(fillContactBodies).toHaveBeenCalledWith({}, CONTACT, [FAILED], expect.any(Number));
  });

  it("refuses a request without a contact id", async () => {
    const res = await call({ contactUuid: "nope" });
    expect(res.status).toBe(400);
    expect(fillContactBodies).not.toHaveBeenCalled();
  });

  it("refuses someone who may not pull", async () => {
    requireContactEmailPuller.mockRejectedValue(new Response(null, { status: 403 }));
    const res = await call({ contactUuid: CONTACT });
    expect(res.status).toBe(403);
    expect(fillContactBodies).not.toHaveBeenCalled();
  });
});
