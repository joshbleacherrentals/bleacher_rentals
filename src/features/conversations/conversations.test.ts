import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import {
  createFakePowerSyncDb,
  type FakePowerSyncDb,
} from "@/lib/powersync/testing/fakePowerSyncDb";

// Spec: docs/specs/conversations-01-internal-chat.md §5 (O2, D5).

const { holder } = vi.hoisted(() => ({ holder: { current: null as unknown } }));

vi.mock("@/components/providers/SystemProvider", async () => {
  const kysely = await import("kysely");
  const fake = () => holder.current as FakePowerSyncDb;
  return {
    db: new kysely.Kysely({
      dialect: {
        createAdapter: () => new kysely.SqliteAdapter(),
        createDriver: () => new kysely.DummyDriver(),
        createIntrospector: (db) => new kysely.SqliteIntrospector(db),
        createQueryCompiler: () => new kysely.SqliteQueryCompiler(),
      },
    }),
    powerSyncDb: {
      getAll: (...args: Parameters<FakePowerSyncDb["getAll"]>) => fake().getAll(...args),
      execute: (...args: Parameters<FakePowerSyncDb["execute"]>) => fake().execute(...args),
      writeTransaction: (...args: Parameters<FakePowerSyncDb["writeTransaction"]>) =>
        fake().writeTransaction(...args),
    },
  };
});

import { typedWriteTransaction } from "@/lib/powersync/typedQuery";
import { typingIndicatorId } from "./ids";
import { eventConversation, eventConversationId } from "./kinds/event";
import { setTyping } from "./db/typingIndicators";
import { ensureConversation } from "./db/ensureConversation";
import { softDeleteConversationMessage } from "./db/softDeleteConversationMessage";

let sqlite: DatabaseSync;
let fake: FakePowerSyncDb;
let statements: string[];

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "Conversations" (id text primary key, kind text, created_at text);
    create table "ConversationMessages" (id text primary key, conversation_uuid text, user_uuid text,
      body text, is_system integer, reply_to_message_id text, created_at text, edited_at text,
      deleted_at text);
    create table "Events" (id text primary key, conversation_uuid text);
    create table "ConversationTypingIndicators" (id text primary key, conversation_uuid text,
      user_uuid text, is_typing integer, updated_at text);
  `);
  fake = createFakePowerSyncDb(sqlite);
  statements = [];
  const execute = fake.execute.bind(fake);
  fake.execute = async (sql, params) => {
    statements.push(sql);
    return execute(sql, params);
  };
  const writeTransaction = fake.writeTransaction.bind(fake);
  fake.writeTransaction = (work) =>
    writeTransaction((tx) => {
      const txExecute = tx.execute.bind(tx);
      tx.execute = async (sql, params) => {
        statements.push(sql);
        return txExecute(sql, params);
      };
      return work(tx);
    });
  holder.current = fake;
});

const conversations = () =>
  sqlite.prepare(`select id, kind, created_at from "Conversations"`).all() as {
    id: string;
    kind: string;
    created_at: string | null;
  }[];

describe("eventConversationId", () => {
  it("is the event's own id (O2)", () => {
    expect(eventConversationId("ev-123")).toBe("ev-123");
  });
});

describe("typingIndicatorId", () => {
  const CONV = "b2000000-0000-4000-8000-000000000001";
  const USER = "53faaa50-1c97-46e9-8d28-8b06f9918b19";

  it("is the same for the same conversation and user, on every device", async () => {
    expect(await typingIndicatorId(CONV, USER)).toBe(await typingIndicatorId(CONV, USER));
  });

  it("differs per conversation and per user", async () => {
    const id = await typingIndicatorId(CONV, USER);
    expect(await typingIndicatorId(CONV, "other-user")).not.toBe(id);
    expect(await typingIndicatorId("other-conv", USER)).not.toBe(id);
  });

  it("is a uuid Postgres accepts", async () => {
    expect(await typingIndicatorId(CONV, USER)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe("setTyping", () => {
  const EVENT = "b2000000-0000-4000-8000-000000000001";
  const USER = "53faaa50-1c97-46e9-8d28-8b06f9918b19";
  const rows = () =>
    sqlite
      .prepare(
        `select id, conversation_uuid, user_uuid, is_typing from "ConversationTypingIndicators"`,
      )
      .all();

  it("writes one row with the stable id, so two devices' uploads merge instead of clashing", async () => {
    await setTyping(EVENT, USER, true);
    await setTyping(EVENT, USER, false);
    expect(rows()).toEqual([
      {
        id: await typingIndicatorId(EVENT, USER),
        conversation_uuid: EVENT,
        user_uuid: USER,
        is_typing: 0,
      },
    ]);
  });

  it("updates a row that already synced with another id rather than adding a second", async () => {
    sqlite.exec(
      `insert into "ConversationTypingIndicators" values ('old-id', '${EVENT}', '${USER}', 0, null)`,
    );
    await setTyping(EVENT, USER, true);
    expect(rows()).toEqual([
      { id: "old-id", conversation_uuid: EVENT, user_uuid: USER, is_typing: 1 },
    ]);
  });

  it("looks up and writes in one write transaction", async () => {
    await setTyping(EVENT, USER, true);
    expect(fake.stats.writeTransactions).toBe(1);
  });
});

describe("ensureConversation", () => {
  it("creates the event's conversation when it is missing, with the event's id", async () => {
    const id = await typedWriteTransaction((tx) =>
      ensureConversation(tx as never, eventConversation("ev1")),
    );

    expect(id).toBe("ev1");
    expect(statements).toHaveLength(1); // the insert: capture works inside a transaction
    const rows = conversations();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "ev1", kind: "event" });
    expect(rows[0].created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("is idempotent when called twice in one transaction", async () => {
    await typedWriteTransaction(async (tx) => {
      await ensureConversation(tx as never, eventConversation("ev1"));
      await ensureConversation(tx as never, eventConversation("ev1"));
    });
    expect(conversations()).toHaveLength(1);
  });

  it("is idempotent across two transactions", async () => {
    await typedWriteTransaction((tx) => ensureConversation(tx as never, eventConversation("ev1")));
    await typedWriteTransaction((tx) => ensureConversation(tx as never, eventConversation("ev1")));
    expect(conversations()).toHaveLength(1);
  });

  it("leaves an existing conversation exactly as it is (no write at all)", async () => {
    sqlite
      .prepare(`insert into "Conversations" values (?, ?, ?)`)
      .run("ev1", "event", "2025-01-01T00:00:00.000Z");

    await typedWriteTransaction((tx) => ensureConversation(tx as never, eventConversation("ev1")));

    expect(conversations()).toEqual([
      { id: "ev1", kind: "event", created_at: "2025-01-01T00:00:00.000Z" },
    ]);
    expect(statements).toEqual([]);
  });

  it("never writes Events", async () => {
    await typedWriteTransaction((tx) => ensureConversation(tx as never, eventConversation("ev1")));
    expect(statements.some((sql) => /"Events"/.test(sql))).toBe(false);
  });
});

describe("softDeleteConversationMessage", () => {
  const insertMessage = (id: string, deletedAt: string | null = null) =>
    sqlite
      .prepare(
        `insert into "ConversationMessages" (id, conversation_uuid, user_uuid, body, deleted_at)
         values (?, ?, ?, ?, ?)`,
      )
      .run(id, "ev1", "u1", "hello", deletedAt);
  const message = (id: string) =>
    sqlite.prepare(`select * from "ConversationMessages" where id = ?`).get(id) as
      | { body: string; deleted_at: string | null }
      | undefined;

  it("sets deleted_at and keeps the row (D5)", async () => {
    insertMessage("m1");
    await softDeleteConversationMessage("m1");

    const row = message("m1");
    expect(row?.body).toBe("hello");
    expect(row?.deleted_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("keeps the first deleted_at of a message already deleted", async () => {
    insertMessage("m1", "2025-01-01T00:00:00.000Z");
    await softDeleteConversationMessage("m1");
    expect(message("m1")?.deleted_at).toBe("2025-01-01T00:00:00.000Z");
  });

  it("never issues DELETE", async () => {
    insertMessage("m1");
    await softDeleteConversationMessage("m1");
    expect(statements.some((sql) => /^\s*update\b/i.test(sql))).toBe(true); // capture works
    expect(statements.some((sql) => /^\s*delete\b/i.test(sql))).toBe(false);
    expect(sqlite.prepare(`select count(*) as n from "ConversationMessages"`).get()).toEqual({
      n: 1,
    });
  });
});
