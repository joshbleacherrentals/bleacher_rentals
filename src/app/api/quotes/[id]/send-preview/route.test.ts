import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: "u" }) }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://s/${path}` } }),
      }),
    },
  }),
}));
vi.mock("@/features/automaticEmails/server/senderForClerkUser", () => ({
  senderForClerkUser: async (_supabase: unknown, clerkUserId: string) => ({
    name: `Sender of ${clerkUserId}`,
    email: "pat@bleacherrentals.com",
  }),
}));
const resolveTriggerEmail = vi.fn();
vi.mock("@/features/automaticEmails/server/sendTriggerEmail", () => ({
  resolveTriggerEmail: async (opts: unknown) => (
    resolveTriggerEmail(opts),
    {
      ok: true,
      email: {
        from: "f",
        to: "a@x.com",
        subject: "S",
        htmlBody: "<p/>",
        docData: { quoteNumber: "Q-1" },
        templateOffices: { options: [{ id: "o1", name: "Main" }], selectedId: "o1" },
        storedAttachmentRows: [
          { id: "row-1", file_name: "faq.pdf", storage_path: "t/faq.pdf", file_size_bytes: 500 },
          { id: "row-2", file_name: "coi.pdf", storage_path: "t/coi.pdf" },
        ],
      },
    }
  ),
}));

import { GET } from "./route";

describe("GET /api/quotes/[id]/send-preview", () => {
  it("gives every attachment a stable key: quote_pdf, then the template row ids", async () => {
    const res = await GET(
      new NextRequest("http://localhost:3000/api/quotes/evt-1/send-preview?recipients=a@x.com"),
      { params: Promise.resolve({ id: "evt-1" }) },
    );
    const body = await res.json();
    expect(body.attachments.map((a: any) => a.key)).toEqual(["quote_pdf", "row-1", "row-2"]);
    expect(body.attachments[0]).toMatchObject({ name: "Q-1.pdf", url: "/api/quotes/evt-1/pdf" });
    expect(body.attachments[1]).toMatchObject({ name: "faq.pdf", sizeBytes: 500 });
  });

  it("uses the Quote lost template and offers no quote PDF for a rejection", async () => {
    resolveTriggerEmail.mockClear();
    const res = await GET(
      new NextRequest(
        "http://localhost:3000/api/quotes/evt-1/send-preview?recipients=a@x.com&kind=rejection",
      ),
      { params: Promise.resolve({ id: "evt-1" }) },
    );
    const body = await res.json();
    expect(resolveTriggerEmail.mock.calls[0][0]).toMatchObject({ trigger: "quote_lost_client" });
    expect(body.attachments.map((a: any) => a.key)).toEqual(["row-1", "row-2"]);
  });

  it("previews the email as the signed-in person, not the account manager", async () => {
    resolveTriggerEmail.mockClear();
    await GET(
      new NextRequest("http://localhost:3000/api/quotes/evt-1/send-preview?recipients=a@x.com"),
      { params: Promise.resolve({ id: "evt-1" }) },
    );
    expect(resolveTriggerEmail.mock.calls[0][0]).toMatchObject({
      sender: { name: "Sender of u", email: "pat@bleacherrentals.com" },
    });
  });

  it("passes the picked template office on and returns the choices", async () => {
    resolveTriggerEmail.mockClear();
    const res = await GET(
      new NextRequest(
        "http://localhost:3000/api/quotes/evt-1/send-preview?recipients=a@x.com&kind=rejection&templateOffice=o1",
      ),
      { params: Promise.resolve({ id: "evt-1" }) },
    );
    expect(resolveTriggerEmail.mock.calls[0][0]).toMatchObject({ templateOfficeId: "o1" });
    expect((await res.json()).templateOffices).toEqual({
      options: [{ id: "o1", name: "Main" }],
      selectedId: "o1",
    });
  });

  it("refuses an unknown kind", async () => {
    const res = await GET(
      new NextRequest(
        "http://localhost:3000/api/quotes/evt-1/send-preview?recipients=a@x.com&kind=x",
      ),
      { params: Promise.resolve({ id: "evt-1" }) },
    );
    expect(await res.json()).toEqual({ ok: false, reason: "Unknown email kind" });
  });
});
