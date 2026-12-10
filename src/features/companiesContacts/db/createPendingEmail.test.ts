import { beforeEach, describe, expect, it, vi } from "vitest";
import { pendingBody } from "../logic/pendingBodies";
import {
  DummyDriver,
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
  type CompiledQuery,
} from "kysely";

const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new SqliteIntrospector(db),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return testDb;
  },
}));

const batches: CompiledQuery[][] = [];
vi.mock("@/lib/powersync/typedQuery", () => ({
  typedExecuteBatch: async (statements: CompiledQuery[]) => {
    batches.push(statements);
  },
}));

import { createPendingEmail } from "./createPendingEmail";

const params = {
  contactUuid: "contact-1",
  sender: { address: "josh@bleacherrentals.com", name: "Josh Redgrift" },
  to: ["pat@xyz.com"],
  cc: [],
  subject: "Re: Quote",
  text: "Sounds good.",
  inReplyTo: "<b@x>",
  references: "<a@x> <b@x>",
};

beforeEach(() => {
  batches.length = 0;
});

describe("createPendingEmail", () => {
  it("saves the email and its link in one batch, and no body (the server saves that)", async () => {
    await createPendingEmail(params);

    expect(batches).toHaveLength(1);
    const sql = batches[0].map((statement) => statement.sql);
    expect(sql).toHaveLength(2);
    expect(sql[0]).toMatch(/^insert into "EmailMessages"/);
    expect(sql[1]).toMatch(/^insert into "ContactEmailMessages"/);
  });

  it("saves the email as being sent, with nothing from Gmail yet", async () => {
    await createPendingEmail(params);

    const [insert] = batches[0];
    const columns = (insert.sql.match(/\(([^)]*)\) values/)?.[1] ?? "")
      .split(",")
      .map((c) => c.trim().replace(/"/g, ""));
    const value = (column: string) => insert.parameters[columns.indexOf(column)];

    expect(value("status")).toBe("sending");
    expect(value("direction")).toBe("sent");
    expect(value("mailbox")).toBe("josh@bleacherrentals.com");
    expect(value("google_id")).toBeNull();
    expect(value("google_thread_id")).toBeNull();
    expect(value("subject")).toBe("Re: Quote");
  });

  it("returns the id of the new email, the one every statement refers to", async () => {
    const id = await createPendingEmail(params);

    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const [insert, link] = batches[0];
    expect(insert.parameters).toContain(id);
    expect(link.parameters).toContain(id);
    expect(link.parameters).toContain("contact-1");
  });

  it("keeps the text in this tab, so the email opens to it until the server saves its body", async () => {
    const id = await createPendingEmail(params);
    expect(pendingBody(id)).toEqual({ text: "Sounds good.", html: null });
  });
});
