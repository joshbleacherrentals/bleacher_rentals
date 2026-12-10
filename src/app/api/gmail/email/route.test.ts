import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const requireContactEmailReader = vi.fn();
vi.mock("@/features/userAccess/logic/requireContactEmailAccess", () => ({
  requireContactEmailReader: () => requireContactEmailReader(),
}));

// The saved body, as the database returns it.
let savedBody: { body_text: string | null; body_html: string | null } | null;
vi.mock("@/utils/supabase/server", () => ({
  createServiceRoleClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: savedBody, error: null }) }),
      }),
    }),
  }),
}));

const targetsWithoutDetails = vi.fn();
const fillEmailDetails = vi.fn();
vi.mock("@/features/gmail-integration/server/emailDetails", () => ({
  targetsWithoutDetails: (...args: unknown[]) => targetsWithoutDetails(...args),
  fillEmailDetails: (...args: unknown[]) => fillEmailDetails(...args),
  supabaseDetailsStore: () => ({}),
}));

import { POST } from "./route";

const ID = "0b8c7c64-9d3e-4c32-9a43-3c1a6f0e4b11";
const call = (body: unknown) =>
  POST(
    new NextRequest("http://localhost:3000/api/gmail/email", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  requireContactEmailReader.mockResolvedValue("clerk_1");
  targetsWithoutDetails.mockResolvedValue([]);
  fillEmailDetails.mockResolvedValue({ saved: 1, gone: 0, failed: [], notStarted: 0 });
  savedBody = { body_text: "hello", body_html: "<p>hello</p>" };
});

describe("POST /api/gmail/email", () => {
  it("refuses whoever may not open contact emails", async () => {
    requireContactEmailReader.mockRejectedValue(new Response(null, { status: 403 }));
    const res = await call({ emailMessageUuid: ID });
    expect(res.status).toBe(403);
    expect(targetsWithoutDetails).not.toHaveBeenCalled();
  });

  it("wants an email id", async () => {
    const res = await call({ emailMessageUuid: "nope" });
    expect(res.status).toBe(400);
  });

  it("returns a body that is already saved, without asking Gmail", async () => {
    const res = await call({ emailMessageUuid: ID });
    expect(await res.json()).toEqual({ bodyText: "hello", bodyHtml: "<p>hello</p>" });
    expect(fillEmailDetails).not.toHaveBeenCalled();
  });

  it("saves the body from Gmail first when it is not saved yet", async () => {
    const target = { id: ID, mailbox: "paul@x.com", googleId: "1a15f4ce83c6ef44" };
    targetsWithoutDetails.mockResolvedValue([target]);

    const res = await call({ emailMessageUuid: ID });

    expect(fillEmailDetails).toHaveBeenCalledWith(expect.objectContaining({ targets: [target] }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ bodyText: "hello", bodyHtml: "<p>hello</p>" });
  });

  it("says why when Gmail could not give the body", async () => {
    targetsWithoutDetails.mockResolvedValue([{ id: ID, mailbox: "paul@x.com", googleId: "1a" }]);
    fillEmailDetails.mockResolvedValue({
      saved: 0,
      gone: 0,
      failed: [{ id: ID, error: "Gmail API 500: oops" }],
      notStarted: 0,
    });

    const res = await call({ emailMessageUuid: ID });
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/Gmail API 500/);
  });

  it("is a 404 for an email that is not saved at all", async () => {
    savedBody = null;
    const res = await call({ emailMessageUuid: ID });
    expect(res.status).toBe(404);
  });
});
