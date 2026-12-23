import { describe, it, expect, vi, beforeEach } from "vitest";
import type { QuoteDocumentData } from "@/features/quotesAndBookings/pdf/quoteDocumentData";
import { QUOTE_LOST_CLIENT, QUOTE_SENT_CLIENT, QUOTE_SIGNED_CLIENT } from "../triggers";

const { mockSendEmail } = vi.hoisted(() => ({ mockSendEmail: vi.fn() }));
vi.mock("postmark", () => ({
  ServerClient: class {
    sendEmail = mockSendEmail;
  },
}));
// The development allowlist is not what is tested here: let every address through.
vi.mock("@/features/devEmailAllowlist/server/guardRecipients", () => ({
  guardEmailRecipients: async (_db: unknown, r: { to: string; cc: unknown; bcc: unknown }) => ({
    ...r,
    blocked: [],
  }),
}));

import { orderTemplateOffices } from "./templateOffices";
import { resolveTriggerEmail, sendTriggerEmail } from "./sendTriggerEmail";

type Row = Record<string, any>;

/** An in-memory database that applies the filters, so the wrong office's row is never returned. */
function makeDb(tables: Record<string, Row[]>, failing: string[] = []) {
  const writes: { table: string; op: string; row: Row }[] = [];
  const from = (table: string) => {
    let rows = tables[table] ?? [];
    const result = () =>
      failing.includes(table)
        ? { data: null, error: { message: "down" } }
        : { data: rows, error: null };
    const b: any = {
      select: () => b,
      eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), b),
      is: (c: string, v: unknown) => ((rows = rows.filter((r) => (r[c] ?? null) === v)), b),
      in: (c: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[c]))), b),
      order: () => b,
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      then: (ok: any, no: any) => Promise.resolve(result()).then(ok, no),
      insert: async (row: Row) => (writes.push({ table, op: "insert", row }), { error: null }),
      update: (row: Row) => (writes.push({ table, op: "update", row }), b),
    };
    return b;
  };
  return { supabase: { from } as any, writes };
}

const office = (id: string, name: string, deleted = false) => ({ id, name, deleted });
const binding = (officeId: string, trigger: string) => ({
  id: `${officeId}:${trigger}`,
  sales_office_uuid: officeId,
  trigger,
});
const template = (officeId: string, trigger: string, over: Row = {}) => ({
  id: `t:${officeId}:${trigger}`,
  trigger_uuid: `${officeId}:${trigger}`,
  subject: `${officeId} subject`,
  html_body: `<p>${officeId}</p>`,
  is_active: true,
  deleted_at: null,
  ...over,
});

const OFFICES = ["florida", "main", "alberta"];
const tables = (over: Record<string, Row[]> = {}): Record<string, Row[]> => ({
  Events: [{ id: "e1", sales_office_uuid: null, created_by_user_uuid: "u1" }],
  AccountManagers: [{ user_uuid: "u1", default_sales_office_uuid: null }],
  SalesOffices: [
    office("florida", "Bleacher Rentals Florida LLC"),
    office("main", "Bleacher Rentals"),
    office("alberta", "Alberta"),
  ],
  EmailTriggerBindings: OFFICES.flatMap((o) => [
    binding(o, QUOTE_LOST_CLIENT),
    binding(o, QUOTE_SENT_CLIENT),
    binding(o, QUOTE_SIGNED_CLIENT),
  ]),
  EmailTemplates: OFFICES.flatMap((o) => [
    template(o, QUOTE_LOST_CLIENT),
    template(o, QUOTE_SENT_CLIENT),
    template(o, QUOTE_SIGNED_CLIENT),
  ]),
  ...over,
});

const docData = {
  contact: { name: "Jo", email: "jo@example.com", phone: "" },
  quoteNumber: "Q-1",
  venue: {},
  dates: { eventStart: "2026-10-12", eventEnd: "" },
  totalCents: 0,
  company: { name: "BR" },
  currency: "USD",
} as unknown as QuoteDocumentData;

const resolve = (db: any, over: Row = {}) =>
  resolveTriggerEmail({
    supabaseAdmin: db,
    trigger: QUOTE_LOST_CLIENT,
    eventId: "e1",
    docData,
    ...over,
  });

beforeEach(() => {
  mockSendEmail.mockReset().mockResolvedValue({});
  vi.stubEnv("POSTMARK_API_KEY", "key");
  vi.stubEnv("POSTMARK_FROM_EMAIL", "from@example.com");
});

describe("orderTemplateOffices", () => {
  const list = [
    { id: "z", name: "Zeta" },
    { id: "main", name: "Bleacher Rentals" },
    { id: "a", name: "Alberta" },
  ];
  const ids = (d: string | null) => orderTemplateOffices(list, d).map((o) => o.id);

  it("puts the account manager's default first, then the main office, then by name", () => {
    expect(ids("z")).toEqual(["z", "main", "a"]);
    expect(ids(null)).toEqual(["main", "a", "z"]);
    expect(ids("main")).toEqual(["main", "a", "z"]);
  });

  it("ignores a default that is not in the list", () => {
    expect(ids("gone")).toEqual(["main", "a", "z"]);
  });
});

describe("Quote lost email of a quote with no sales office", () => {
  it("offers every office and starts with the main one", async () => {
    const r = await resolve(makeDb(tables()).supabase);
    expect(r).toMatchObject({
      ok: true,
      email: { subject: "main subject", templateOffices: { selectedId: "main" } },
    });
    if (r.ok)
      expect(r.email.templateOffices!.options.map((o) => o.id)).toEqual([
        "main",
        "alberta",
        "florida",
      ]);
  });

  it("starts with the account manager's default office", async () => {
    const db = makeDb(
      tables({ AccountManagers: [{ user_uuid: "u1", default_sales_office_uuid: "florida" }] }),
    );
    expect(await resolve(db.supabase)).toMatchObject({
      email: { subject: "florida subject", templateOffices: { selectedId: "florida" } },
    });
  });

  it("works for a quote nobody owns", async () => {
    const db = makeDb(
      tables({ Events: [{ id: "e1", sales_office_uuid: null, created_by_user_uuid: null }] }),
    );
    expect(await resolve(db.supabase)).toMatchObject({ email: { subject: "main subject" } });
  });

  it("leaves out deleted offices and those without an active template", async () => {
    const db = makeDb(
      tables({
        SalesOffices: [
          office("main", "Bleacher Rentals"),
          office("florida", "Florida"),
          office("alberta", "Alberta", true),
        ],
        EmailTemplates: [
          template("main", QUOTE_LOST_CLIENT, { is_active: false }),
          template("florida", QUOTE_LOST_CLIENT),
          template("alberta", QUOTE_LOST_CLIENT),
        ],
      }),
    );
    expect(await resolve(db.supabase)).toMatchObject({
      email: {
        templateOffices: { options: [{ id: "florida", name: "Florida" }], selectedId: "florida" },
      },
    });
  });

  it("sends the picked office's template, the one the preview showed, and leaves the quote alone", async () => {
    const { supabase, writes } = makeDb(tables());
    const preview = await resolve(supabase, { templateOfficeId: "florida" });
    expect(preview).toMatchObject({ ok: true, email: { htmlBody: "<p>florida</p>" } });
    const sent = await sendTriggerEmail({
      supabaseAdmin: supabase,
      trigger: QUOTE_LOST_CLIENT,
      eventId: "e1",
      docData,
      templateOfficeId: "florida",
    });
    expect(sent).toMatchObject({ sent: true });
    expect(mockSendEmail.mock.calls[0][0]).toMatchObject({
      Subject: "florida subject",
      HtmlBody: "<p>florida</p>",
    });
    expect(writes.map((w) => w.table)).toEqual(["EventEmailLog"]);
  });

  it("refuses an office that is not one of the choices", async () => {
    expect(await resolve(makeDb(tables()).supabase, { templateOfficeId: "nope" })).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/chosen sales office/),
    });
  });

  it("says so when no office has an active template", async () => {
    expect(await resolve(makeDb(tables({ EmailTemplates: [] })).supabase)).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/No sales office has an active Quote lost template/),
    });
  });

  it("does not report a failed read as a missing template", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await resolve(makeDb(tables(), ["SalesOffices"]).supabase)).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/Could not load/),
    });
  });
});

describe("a quote with its own sales office, and every other email", () => {
  const withOffice = tables({
    Events: [{ id: "e1", sales_office_uuid: "alberta", created_by_user_uuid: "u1" }],
  });

  it("uses the quote's office and offers no choice", async () => {
    expect(await resolve(makeDb(withOffice).supabase)).toMatchObject({
      ok: true,
      email: { subject: "alberta subject", templateOffices: null },
    });
  });

  it("refuses a picked office once the quote has a different one", async () => {
    expect(await resolve(makeDb(withOffice).supabase, { templateOfficeId: "main" })).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/has changed/),
    });
  });

  it.each([QUOTE_SENT_CLIENT, QUOTE_SIGNED_CLIENT])(
    "%s still needs an office on the quote, even when one is passed",
    async (trigger) => {
      expect(
        await resolve(makeDb(tables()).supabase, { trigger, templateOfficeId: "main" }),
      ).toEqual({
        ok: false,
        reason: "This event has no sales office assigned",
        templateId: null,
      });
    },
  );
});
