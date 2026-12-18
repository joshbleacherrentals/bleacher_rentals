import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import {
  createFakePowerSyncDb,
  type FakePowerSyncDb,
} from "@/lib/powersync/testing/fakePowerSyncDb";

// Spec: docs/specs/conversations-01-internal-chat.md §5 and D5. A soft-deleted message
// (deleted_at set) is kept in the database but takes part in nothing: it is not listed, has no
// mentions, is never "unread", and is never marked read.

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

// The hooks are called outside React: useMemo runs its factory, and useTypedQuery runs the
// compiled query against the test database at once.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useMemo: (factory: () => unknown) => factory(),
}));
vi.mock("@/lib/powersync/typedQuery", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/powersync/typedQuery")>();
  return {
    ...actual,
    useTypedQuery: (compiled: { sql: string; parameters: readonly unknown[] }) => ({
      data: (holder as unknown as { sqlite: DatabaseSync }).sqlite
        .prepare(compiled.sql)
        .all(...(compiled.parameters as SQLInputValue[]))
        .map((row) => ({ ...(row as object) })),
      isLoading: false,
      error: undefined,
    }),
  };
});

import { db } from "@/components/providers/SystemProvider";
import { useConversationMessages } from "./hooks/useConversationMessages";
import { useConversationMentions } from "./hooks/useConversationMentions";
import { markMessagesRead } from "./db/readReceipts";
import {
  buildChatConversationsQueries,
  conversationRows,
  unreadConversationIds,
  unreadMentionConversationIds as conversationMentionIds,
} from "./utils/chatConversationsData";
import {
  buildChatNotificationsQueries,
  unreadChats,
  unreadMentionConversationIds as notificationMentionIds,
} from "./utils/chatNotificationsData";

const ME = "me";
const OTHER = "other";
const DELETED_AT = "2026-12-01T00:00:00.000Z";

let sqlite: DatabaseSync;

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "Events" (id text primary key, event_name text, deleted integer);
    create table "RoadmapTasks" (id text primary key, title text, deleted_at text);
    create table "Conversations" (id text primary key, kind text, created_at text);
    create table "ConversationMessages" (id text primary key, conversation_uuid text, user_uuid text,
      body text, is_system integer, reply_to_message_id text, created_at text, edited_at text,
      deleted_at text);
    create table "ConversationMessageMentions" (id text primary key, message_id text,
      mentioned_user_uuid text, created_at text);
    create table "ConversationMessageReadReceipts" (id text primary key, message_id text,
      user_uuid text, read_at text);
    create table "ConversationSubscriptions" (id text primary key, conversation_uuid text,
      user_uuid text, created_at text, unread integer);
  `);
  const insert = (sql: string, values: SQLInputValue[]) => sqlite.prepare(sql).run(...values);
  insert(`insert into "Events" values (?, ?, ?)`, ["ev1", "Event 1", 0]);
  insert(`insert into "Conversations" values (?, ?, ?)`, ["ev1", "event", "2026-01-01"]);
  insert(`insert into "ConversationSubscriptions" values (?, ?, ?, ?, ?)`, [
    "s1",
    "ev1",
    ME,
    "2026-01-01",
    0,
  ]);
  // One message from someone else, soft-deleted, unread by me and mentioning me.
  insert(
    `insert into "ConversationMessages" (id, conversation_uuid, user_uuid, body, is_system, created_at, deleted_at)
     values (?, ?, ?, ?, ?, ?, ?)`,
    ["gone", "ev1", OTHER, "deleted", 0, "2026-02-01", DELETED_AT],
  );
  insert(`insert into "ConversationMessageMentions" values (?, ?, ?, ?)`, [
    "men1",
    "gone",
    ME,
    "2026-02-01",
  ]);

  const fake = createFakePowerSyncDb(sqlite);
  holder.current = fake;
  (holder as unknown as { sqlite: DatabaseSync }).sqlite = sqlite;
});

const addLiveMessage = () =>
  sqlite
    .prepare(
      `insert into "ConversationMessages" (id, conversation_uuid, user_uuid, body, is_system, created_at)
       values (?, ?, ?, ?, ?, ?)`,
    )
    .run("live", "ev1", OTHER, "still here", 0, "2026-01-15");

function partsFor(build: typeof buildChatConversationsQueries) {
  const queries = build(db as never, ME);
  const run = (compiled: { sql: string; parameters: readonly unknown[] }) =>
    sqlite.prepare(compiled.sql).all(...(compiled.parameters as SQLInputValue[]));
  return {
    subscriptions: run(queries.subscriptions),
    subjects: run(queries.subjects),
    messages: run(queries.messages),
    receipts: run(queries.receipts),
    mentions: run(queries.mentions),
  } as never;
}

describe("soft-deleted messages", () => {
  it("are left out of the message list", () => {
    addLiveMessage();
    expect(useConversationMessages("ev1").messages.map((m) => m.id)).toEqual(["live"]);
  });

  it("keep the message list's shape: conversation_uuid is the conversation id", () => {
    addLiveMessage();
    expect(useConversationMessages("ev1").messages[0]).toMatchObject({
      id: "live",
      conversation_uuid: "ev1",
      user_uuid: OTHER,
      is_system: false,
    });
  });

  it("have no mentions", () => {
    expect(useConversationMentions("ev1").mentionsByMessage.size).toBe(0);
  });

  it("are never marked read", async () => {
    await markMessagesRead("ev1", ME);
    expect(
      sqlite.prepare(`select count(*) as n from "ConversationMessageReadReceipts"`).get(),
    ).toEqual({
      n: 0,
    });
  });

  it("make no chat unread and no mention unread (conversations list)", () => {
    const parts = partsFor(buildChatConversationsQueries);
    expect([...unreadConversationIds(parts, ME)]).toEqual([]);
    expect([...conversationMentionIds(parts, ME)]).toEqual([]);
    expect(conversationRows(parts, ME)).toEqual([]);
  });

  it("make no chat unread and no mention unread (notifications)", () => {
    const parts = partsFor(buildChatNotificationsQueries as never);
    expect(unreadChats(parts, ME)).toEqual([]);
    expect([...notificationMentionIds(parts, ME)]).toEqual([]);
  });

  it("do not hide the live messages next to them", () => {
    addLiveMessage();
    const parts = partsFor(buildChatConversationsQueries);
    expect([...unreadConversationIds(parts, ME)]).toEqual(["ev1"]);
    expect(conversationRows(parts, ME)).toEqual([
      { conversationUuid: "ev1", kind: "event", title: "Event 1", latestMessageAt: "2026-01-15" },
    ]);
  });
});

// docs/specs/conversations-01-internal-chat.md §10: a ticket's chat lists beside the event chats,
// titled by the ticket, and a soft-deleted ticket hides it as a deleted event does.
describe("backlog conversations in the list", () => {
  const addTicketChat = (deletedAt: string | null) => {
    sqlite
      .prepare(`insert into "RoadmapTasks" values (?, ?, ?)`)
      .run("task1", "Fix the login", deletedAt);
    sqlite
      .prepare(`insert into "Conversations" values (?, ?, ?)`)
      .run("task1", "backlog", "2026-01-01");
    sqlite
      .prepare(`insert into "ConversationSubscriptions" values (?, ?, ?, ?, ?)`)
      .run("s2", "task1", ME, "2026-01-01", 0);
    sqlite
      .prepare(
        `insert into "ConversationMessages" (id, conversation_uuid, user_uuid, body, is_system, created_at)
         values (?, ?, ?, ?, ?, ?)`,
      )
      .run("tm1", "task1", OTHER, "on the ticket", 0, "2026-03-01");
  };

  it("lists a ticket's chat with the ticket's title, next to the event chats", () => {
    addLiveMessage();
    addTicketChat(null);
    const parts = partsFor(buildChatConversationsQueries);
    expect(conversationRows(parts, ME)).toEqual(
      expect.arrayContaining([
        { conversationUuid: "ev1", kind: "event", title: "Event 1", latestMessageAt: "2026-01-15" },
        {
          conversationUuid: "task1",
          kind: "backlog",
          title: "Fix the login",
          latestMessageAt: "2026-03-01",
        },
      ]),
    );
    expect([...unreadConversationIds(parts, ME)].sort()).toEqual(["ev1", "task1"]);
  });

  it("hides the chat of a soft-deleted ticket", () => {
    addTicketChat(DELETED_AT);
    const parts = partsFor(buildChatConversationsQueries);
    expect(conversationRows(parts, ME).map((r) => r.conversationUuid)).not.toContain("task1");
  });
});
