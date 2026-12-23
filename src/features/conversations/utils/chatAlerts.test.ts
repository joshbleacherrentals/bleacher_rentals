import { beforeEach, describe, expect, it } from "vitest";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import {
  DummyDriver,
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from "kysely";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import { alertRowsQuery, newAlerts, popUpsOf, type AlertLevel, type AlertRow } from "./chatAlerts";

const compileOnlyDb = new Kysely<PowerSyncDB>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new SqliteIntrospector(db),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

const row = (id: string, more: Partial<AlertRow> = {}): AlertRow => ({
  id,
  conversation_uuid: "c1",
  body: "hello",
  gif_url: null,
  created_at: "2026-12-22T12:00:00.000Z",
  sender_first_name: "Ann",
  sender_last_name: "Lee",
  notify: "all",
  mentions_me: 0,
  replies_to_me: null,
  ...more,
});

describe("alertRowsQuery", () => {
  let db: DatabaseSync;
  const rows = () => {
    const query = alertRowsQuery(compileOnlyDb, "me", "2026-12-22T12:00:00.000Z");
    return db
      .prepare(query.sql)
      .all(...(query.parameters as SQLInputValue[])) as unknown as AlertRow[];
  };
  const message = (id: string, more: Record<string, SQLInputValue> = {}) => {
    const values = {
      id,
      conversation_uuid: "c1",
      user_uuid: "ann",
      body: "hi",
      created_at: "2026-12-22 12:30:00.000Z",
      ...more,
    };
    const names = Object.keys(values);
    db.prepare(
      `insert into "ConversationMessages" (${names}) values (${names.map(() => "?")})`,
    ).run(...(Object.values(values) as SQLInputValue[]));
  };

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    db.exec(`
      create table "ConversationMessages" (id text, conversation_uuid text, user_uuid text, body text,
        gif_url text, created_at text, deleted_at text, is_system integer, reply_to_message_id text);
      create table "ConversationSubscriptions" (id text, conversation_uuid text, user_uuid text, notify text);
      create table "ConversationMessageMentions" (id text, message_id text, mentioned_user_uuid text);
      create table "ConversationMessageReadReceipts" (id text, message_id text, user_uuid text);
      create table "Users" (id text, first_name text, last_name text);
      insert into "ConversationSubscriptions" values ('s1', 'c1', 'me', null), ('s2', 'c1', 'ann', 'mute'), ('s3', 'c2', 'ann', 'all');
      insert into "Users" values ('ann', 'Ann', 'Lee');
    `);
  });

  it("finds new unread messages by others in my chats, whichever way the time is written", () => {
    message("server");
    message("local", { created_at: "2026-12-22T12:30:00.000Z" });
    message("old", { created_at: "2026-12-22 11:59:00.000Z" });
    message("mine", { user_uuid: "me" });
    message("system", { is_system: 1 });
    message("deleted", { deleted_at: "2026-12-22 12:31:00Z" });
    message("not-my-chat", { conversation_uuid: "c2" });
    message("read");
    db.exec(
      `insert into "ConversationMessageReadReceipts" values ('r1', 'read', 'me'), ('r2', 'server', 'ann')`,
    );
    expect(
      rows()
        .map((r) => r.id)
        .sort(),
    ).toEqual(["local", "server"]);
    expect(rows()[0]).toMatchObject({ sender_first_name: "Ann", notify: null, mentions_me: 0 });
  });

  it("tells a mention of me and a reply to me", () => {
    message("mine", { user_uuid: "me" });
    message("reply", { reply_to_message_id: "mine" });
    message("mention");
    message("other");
    db.exec(
      `insert into "ConversationMessageMentions" values ('x', 'mention', 'me'), ('y', 'other', 'bob')`,
    );
    const found = Object.fromEntries(rows().map((r) => [r.id, r]));
    expect(found.reply.replies_to_me).toBe(1);
    expect(found.mention.mentions_me).toBe(1);
    expect(found.other).toMatchObject({ mentions_me: 0, replies_to_me: null });
  });
});

describe("newAlerts", () => {
  const run = (rows: AlertRow[], handled = new Map<string, AlertLevel>()) => {
    const { sound, popUps } = newAlerts(rows, handled);
    return [sound, popUps.map((r) => r.id)];
  };

  it("has a sound and a pop-up for every message, and another sound for a mention or a reply", () => {
    expect(run([row("a")])).toEqual(["message", ["a"]]);
    expect(run([row("a", { mentions_me: 1 }), row("b")])).toEqual(["direct", ["a", "b"]]);
    expect(run([row("a", { replies_to_me: 1 })])).toEqual(["direct", ["a"]]);
  });

  it("follows the chat's setting", () => {
    expect(run([row("a", { notify: "mentions" })])).toEqual([null, []]);
    expect(run([row("a", { notify: "mentions", mentions_me: 1 })])).toEqual(["direct", ["a"]]);
    expect(run([row("a", { notify: "mute", mentions_me: 1 })])).toEqual([null, []]);
    expect(run([row("a", { notify: null })])).toEqual(["message", ["a"]]);
  });

  it("speaks once, and again when the mention arrives after the message", () => {
    const handled = new Map<string, AlertLevel>();
    run([row("a")], handled);
    expect(run([row("a")], handled)).toEqual([null, []]);
    expect(run([row("a", { mentions_me: 1 })], handled)).toEqual(["direct", ["a"]]);
    expect(run([row("a", { mentions_me: 1 })], handled)).toEqual([null, []]);
    expect(run([row("a")], handled)).toEqual([null, []]);
  });
});

describe("popUpsOf", () => {
  const names = (id: string) => ({ c1: "Event: Spring Fair", c2: "Ticket: Fix the login" })[id];

  it("shows one per chat, about the newest message", () => {
    const popUps = popUpsOf(
      [
        row("new", { mentions_me: 1, body: "can you\ncheck?" }),
        row("old", { mentions_me: 1, created_at: "2026-12-22 11:00:00.000Z" }),
        row("reply", { conversation_uuid: "c2", replies_to_me: 1, body: "", gif_url: "x" }),
      ],
      names,
    );
    expect(popUps).toEqual([
      {
        conversationUuid: "c1",
        tag: "new",
        title: "Ann Lee mentioned you (+1 more)",
        body: "Event: Spring Fair\ncan you check?",
      },
      {
        conversationUuid: "c2",
        tag: "reply",
        title: "Ann Lee replied to you",
        body: "Ticket: Fix the login\nSent a GIF",
      },
    ]);
  });

  it("names only the sender of an ordinary message, and puts a mention before newer ones", () => {
    const old = { created_at: "2026-12-22 11:00:00.000Z" };
    expect(popUpsOf([row("a")], names)[0].title).toBe("Ann Lee");
    expect(popUpsOf([row("a"), row("b", old)], names)[0].title).toBe("Ann Lee (+1 more)");
    expect(popUpsOf([row("a"), row("b", { ...old, mentions_me: 1 })], names)[0]).toMatchObject({
      tag: "b",
      title: "Ann Lee mentioned you (+1 more)",
    });
  });

  it("leaves out a chat whose event or ticket is gone", () => {
    expect(popUpsOf([row("a", { conversation_uuid: "gone" })], names)).toEqual([]);
  });
});
