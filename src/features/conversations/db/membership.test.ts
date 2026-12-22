import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import {
  createFakePowerSyncDb,
  type FakePowerSyncDb,
} from "@/lib/powersync/testing/fakePowerSyncDb";

// Spec: docs/specs/slow-local-db-step2-fewer-calls.md §3.2, §5, §6 and §7.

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

import { eventConversation } from "../kinds/event";
import {
  addConversationMember,
  addMentionedMembers,
  leaveConversation,
  removeConversationMember,
} from "./membership";

const ACTOR = "actor";
const TARGET = "target";

let sqlite: DatabaseSync;
let fake: FakePowerSyncDb;

const subscribe = (eventUuid: string, userUuid: string, unread = 0) =>
  sqlite
    .prepare(
      `insert into "ConversationSubscriptions" (id, conversation_uuid, user_uuid, created_at, unread)
       values (?, ?, ?, ?, ?)`,
    )
    .run(`sub-${eventUuid}-${userUuid}`, eventUuid, userUuid, "2026-01-01", unread);

const subscriptions = () =>
  sqlite
    .prepare(
      `select id, conversation_uuid, user_uuid, created_at, unread from "ConversationSubscriptions" order by conversation_uuid, user_uuid`,
    )
    .all() as {
    id: string;
    conversation_uuid: string;
    user_uuid: string;
    created_at: string | null;
    unread: number | null;
  }[];

const messages = () =>
  sqlite
    .prepare(
      `select conversation_uuid, user_uuid, body, is_system, reply_to_message_id, created_at from "ConversationMessages"`,
    )
    .all() as {
    conversation_uuid: string;
    user_uuid: string;
    body: string;
    is_system: number;
    reply_to_message_id: string | null;
    created_at: string | null;
  }[];

const system = (body: string, userUuid = ACTOR) => ({ userUuid, body });

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "Conversations" (id text primary key, kind text, created_at text);
    create table "ConversationSubscriptions" (id text primary key, conversation_uuid text, user_uuid text,
      created_at text, unread integer);
    create unique index subscriptions_unique on "ConversationSubscriptions"(conversation_uuid, user_uuid);
    create table "ConversationMessages" (id text primary key, conversation_uuid text, user_uuid text,
      body text, is_system integer, reply_to_message_id text, created_at text, edited_at text, deleted_at text);
  `);
  fake = createFakePowerSyncDb(sqlite);
  holder.current = fake;
});

describe("addConversationMember", () => {
  it("subscribes the user and posts the system message in one write transaction", async () => {
    const id = await addConversationMember(
      eventConversation("ev1"),
      TARGET,
      system("Actor added Target."),
    );

    const [row] = subscriptions();
    expect(id).toBe(row.id);
    expect(row).toMatchObject({ conversation_uuid: "ev1", user_uuid: TARGET, unread: 0 });
    expect(row.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(messages()).toMatchObject([
      {
        conversation_uuid: "ev1",
        user_uuid: ACTOR,
        body: "Actor added Target.",
        is_system: 1,
        reply_to_message_id: null,
      },
    ]);
    expect(fake.stats.writeTransactions).toBe(1);
  });

  it("keeps the existing subscription and returns its id, and still posts the message", async () => {
    subscribe("ev1", TARGET, 1);

    const id = await addConversationMember(
      eventConversation("ev1"),
      TARGET,
      system("Actor added Target."),
    );

    expect(id).toBe("sub-ev1-target");
    expect(subscriptions()).toHaveLength(1);
    expect(subscriptions()[0].unread).toBe(1);
    expect(messages()).toHaveLength(1);
  });

  it("posts no message when there is none to post, and still subscribes", async () => {
    await addConversationMember(eventConversation("ev1"), TARGET, null);

    expect(subscriptions()).toHaveLength(1);
    expect(messages()).toEqual([]);
    expect(fake.stats.writeTransactions).toBe(1);
  });

  it("leaves other subscriptions and other chats alone", async () => {
    subscribe("ev1", "someone-else");
    subscribe("ev2", TARGET);

    await addConversationMember(eventConversation("ev1"), TARGET, null);

    expect(subscriptions().map((s) => `${s.conversation_uuid}:${s.user_uuid}`)).toEqual([
      "ev1:someone-else",
      "ev1:target",
      "ev2:target",
    ]);
  });

  it("writes nothing and rejects when the message cannot be written", async () => {
    sqlite.exec(`
      create trigger no_messages before insert on "ConversationMessages"
      begin select raise(abort, 'boom'); end;
    `);

    await expect(
      addConversationMember(eventConversation("ev1"), TARGET, system("x")),
    ).rejects.toThrow("boom");

    expect(subscriptions()).toEqual([]);
    expect(messages()).toEqual([]);
  });
});

describe("removeConversationMember", () => {
  it("deletes the subscription and posts the system message in one write transaction", async () => {
    subscribe("ev1", TARGET);
    subscribe("ev1", "someone-else");

    await removeConversationMember(
      eventConversation("ev1"),
      TARGET,
      system("Actor removed Target."),
    );

    expect(subscriptions().map((s) => s.user_uuid)).toEqual(["someone-else"]);
    expect(messages()).toMatchObject([
      { conversation_uuid: "ev1", user_uuid: ACTOR, body: "Actor removed Target.", is_system: 1 },
    ]);
    expect(fake.stats.writeTransactions).toBe(1);
  });

  it("posts no message when there is none to post", async () => {
    subscribe("ev1", TARGET);

    await removeConversationMember(eventConversation("ev1"), TARGET, null);

    expect(subscriptions()).toEqual([]);
    expect(messages()).toEqual([]);
  });

  it("deletes nothing for a user who is not a member, and still posts the message", async () => {
    subscribe("ev1", "someone-else");

    await removeConversationMember(
      eventConversation("ev1"),
      TARGET,
      system("Actor removed Target."),
    );

    expect(subscriptions()).toHaveLength(1);
    expect(messages()).toHaveLength(1);
  });

  it("keeps the subscription and rejects when the message cannot be written", async () => {
    subscribe("ev1", TARGET);
    sqlite.exec(`
      create trigger no_messages before insert on "ConversationMessages"
      begin select raise(abort, 'boom'); end;
    `);

    await expect(
      removeConversationMember(eventConversation("ev1"), TARGET, system("x")),
    ).rejects.toThrow("boom");

    expect(subscriptions()).toHaveLength(1);
  });
});

describe("leaveConversation", () => {
  it("unsubscribes the user and posts '<name> left the chat.' as that user, in one transaction", async () => {
    subscribe("ev1", ACTOR);

    await leaveConversation(eventConversation("ev1"), ACTOR, "Alex");

    expect(subscriptions()).toEqual([]);
    expect(messages()).toMatchObject([
      { conversation_uuid: "ev1", user_uuid: ACTOR, body: "Alex left the chat.", is_system: 1 },
    ]);
    expect(fake.stats.writeTransactions).toBe(1);
  });
});

describe("addMentionedMembers", () => {
  const actor = { userUuid: ACTOR, name: "Ann Lee" };
  const bob = { userUuid: "bob", name: "Bob Ray" };
  const cat = { userUuid: "cat", name: "Cat Fox" };

  it("adds who is missing, each in a transaction of their own, and leaves members alone", async () => {
    subscribe("ev1", "bob", 1);

    await addMentionedMembers(eventConversation("ev1"), actor, [
      bob,
      cat,
      { userUuid: "dan", name: "Dan Poe" },
    ]);

    expect(subscriptions().map((s) => [s.user_uuid, s.unread])).toEqual([
      ["bob", 1],
      ["cat", 0],
      ["dan", 0],
    ]);
    expect(messages().map((m) => [m.user_uuid, m.body, m.is_system])).toEqual([
      [ACTOR, "Ann Lee added Cat Fox to the conversation.", 1],
      [ACTOR, "Ann Lee added Dan Poe to the conversation.", 1],
    ]);
    expect(fake.stats.writeTransactions).toBe(2);
  });

  it("writes nothing when nobody is missing", async () => {
    await addMentionedMembers(eventConversation("ev1"), actor, []);
    expect(fake.stats.writeTransactions).toBe(0);
  });
});
