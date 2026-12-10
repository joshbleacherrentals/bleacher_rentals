import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Who may open a file is who may open the email (permissionPageData.ts, "Read Emails"). How the
// file is served is tested in attachmentResponse.test.ts.

vi.mock("server-only", () => ({}));

const requireContactEmailReader = vi.fn();
vi.mock("@/features/userAccess/logic/requireContactEmailAccess", () => ({
  requireContactEmailReader: () => requireContactEmailReader(),
}));

vi.mock("@/utils/supabase/server", () => ({
  createServiceRoleClient: async () => ({ fake: "supabase" }),
}));

const isSavedContactEmail = vi.fn();
vi.mock("@/features/gmail-integration/server/savedContactEmail", () => ({
  isSavedContactEmail: (...args: unknown[]) => isSavedContactEmail(...args),
}));

const getEmailAttachment = vi.fn();
vi.mock("@/features/gmail-integration/server/emailContent", () => ({
  getEmailAttachment: (...args: unknown[]) => getEmailAttachment(...args),
}));

import { GmailApiError } from "@/features/gmail-integration/server/gmailMessages";
import { GET } from "./route";

const call = (query: string) =>
  GET(new NextRequest(`http://localhost:3000/api/gmail/attachment?${query}`));

const VALID = "mailbox=Paul@BleacherRentals.com&id=1a15f4ce83c6ef44&part=2.1";

beforeEach(() => {
  vi.clearAllMocks();
  requireContactEmailReader.mockResolvedValue("clerk_1");
  isSavedContactEmail.mockResolvedValue(true);
  getEmailAttachment.mockResolvedValue({
    filename: "logo.png",
    mimeType: "image/png",
    bytes: Buffer.alloc(600 * 1024, 7),
  });
});

describe("GET /api/gmail/attachment", () => {
  it("streams the file of a saved contact email, read as its mailbox", async () => {
    const res = await call(VALID);

    expect(res.status).toBe(200);
    expect(getEmailAttachment).toHaveBeenCalledWith({
      mailbox: "paul@bleacherrentals.com",
      id: "1a15f4ce83c6ef44",
      partId: "2.1",
    });
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("content-disposition")).toMatch(/^inline/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes.length).toBe(600 * 1024);
    expect(bytes.every((b) => b === 7)).toBe(true);
  });

  it("sends it as a download when asked", async () => {
    const res = await call(`${VALID}&download=1`);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment/);
  });

  it("is refused to someone who may not open contact emails, before anything is looked up", async () => {
    requireContactEmailReader.mockRejectedValue(
      new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }),
    );

    expect((await call(VALID)).status).toBe(403);
    expect(isSavedContactEmail).not.toHaveBeenCalled();
    expect(getEmailAttachment).not.toHaveBeenCalled();
  });

  it("does not ask Google about an email that is not saved on a contact", async () => {
    isSavedContactEmail.mockResolvedValue(false);
    expect((await call(VALID)).status).toBe(404);
    expect(getEmailAttachment).not.toHaveBeenCalled();
  });

  it("refuses a mailbox, id or part that is not well formed, before looking anything up", async () => {
    for (const query of [
      "id=1a15f4ce83c6ef44&part=1",
      "mailbox=paul@bleacherrentals.com&id=../x&part=1",
      "mailbox=paul@bleacherrentals.com&id=1a15f4ce83c6ef44",
      "mailbox=paul@bleacherrentals.com&id=1a15f4ce83c6ef44&part=1;drop",
      "mailbox=paul@bleacherrentals.com&id=1a15f4ce83c6ef44&part=.1",
    ]) {
      expect((await call(query)).status).toBe(400);
    }
    expect(isSavedContactEmail).not.toHaveBeenCalled();
  });

  it("answers 404 when the email has no such file", async () => {
    getEmailAttachment.mockResolvedValue(null);
    expect((await call(VALID)).status).toBe(404);
  });

  it("answers 404 when Gmail has no email with that id", async () => {
    getEmailAttachment.mockRejectedValue(new GmailApiError(404, "Not found"));
    expect((await call(VALID)).status).toBe(404);
  });

  it("answers 500 for any other failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getEmailAttachment.mockRejectedValue(new Error("boom"));
    expect((await call(VALID)).status).toBe(500);
  });
});
