import { describe, expect, it } from "vitest";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import {
  DummyDriver,
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from "kysely";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import {
  buildChatConversationsQueries,
  conversationRows,
  unreadConversationIds,
  unreadMentionConversationIds,
} from "./chatConversationsData";
import { asOldRows } from "./oldChatRows.testHelper";

// Spec: docs/specs/slow-local-db-step1-split-watchers.md §7 (D6).
//
// The three old JOIN queries of `useConversationList` and the new five small queries plus
// the JS rules run against the same random data in an in-memory SQLite and must return the same
// rows.

// The old conversations query, verbatim from the hook before this step (compiled by Kysely).
// Parameters: the user's id, 0 (not deleted).
const OLD_CONVERSATIONS_SQL = `select "es"."conversation_uuid" as "eventUuid", "e"."event_name" as "eventName", max(m.created_at) as "latestMessageAt" from "ConversationSubscriptions" as "es" inner join "Events" as "e" on "e"."id" = "es"."conversation_uuid" inner join "ConversationMessages" as "m" on "m"."conversation_uuid" = "es"."conversation_uuid" where "es"."user_uuid" = ? and "e"."deleted" = ? group by "es"."conversation_uuid", "e"."event_name"`;

// The old unread query. Parameters: the user's id, 0, the user's id, 1.
const OLD_UNREAD_SQL = `select "es"."conversation_uuid" as "eventUuid" from "ConversationSubscriptions" as "es" inner join "ConversationMessages" as "m" on "m"."conversation_uuid" = "es"."conversation_uuid" inner join "Events" as "e" on "e"."id" = "es"."conversation_uuid" left join "ConversationMessageReadReceipts" as "rr" on "rr"."message_id" = "m"."id" and "rr"."user_uuid" = "es"."user_uuid" where "es"."user_uuid" = ? and "e"."deleted" = ? and (("m"."user_uuid" != ? and "rr"."id" is null) or "es"."unread" = ?) group by "es"."conversation_uuid"`;

// The old mentions query. Parameters: the user's id, 0, the user's id.
const OLD_MENTION_SQL = `select "m"."conversation_uuid" as "eventUuid" from "ConversationMessageMentions" as "men" inner join "ConversationMessages" as "m" on "m"."id" = "men"."message_id" inner join "Events" as "e" on "e"."id" = "m"."conversation_uuid" inner join "ConversationSubscriptions" as "es" on "es"."conversation_uuid" = "m"."conversation_uuid" and "es"."user_uuid" = "men"."mentioned_user_uuid" left join "ConversationMessageReadReceipts" as "rr" on "rr"."message_id" = "m"."id" and "rr"."user_uuid" = "men"."mentioned_user_uuid" where "men"."mentioned_user_uuid" = ? and "e"."deleted" = ? and "m"."user_uuid" != ? and "rr"."id" is null group by "m"."conversation_uuid"`;

const compileOnlyDb = new Kysely<PowerSyncDB>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new SqliteIntrospector(db),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const USERS = ["u1", "u2", "u3"];
const STAMPS = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-02-01", "a", "B", null];

function seed(db: DatabaseSync, rand: () => number): void {
  const pick = <T>(items: T[]): T => items[Math.floor(rand() * items.length)];
  const orNull = <T>(value: T, p = 0.15): T | null => (rand() < p ? null : value);

  db.exec(`
    create table "ConversationSubscriptions" (id text primary key, conversation_uuid text, user_uuid text,
      unread integer);
    create table "Events" (id text primary key, event_name text, deleted integer);
    create table "RoadmapTasks" (id text primary key, title text, deleted_at text);
    create table "ConversationMessages" (id text primary key, conversation_uuid text, user_uuid text,
      created_at text, deleted_at text);
    create table "ConversationMessageReadReceipts" (id text primary key, message_id text,
      user_uuid text);
    create table "ConversationMessageMentions" (id text primary key, message_id text,
      mentioned_user_uuid text);
  `);
  const insert = (sql: string, values: SQLInputValue[]) => db.prepare(sql).run(...values);

  const eventIds = Array.from({ length: 6 }, (_, i) => `ev${i}`);
  for (const id of eventIds) {
    insert(`insert into "Events" values (?, ?, ?)`, [
      id,
      orNull(`Event ${id}`),
      pick([0, 0, 0, 1, null]),
    ]);
  }

  const messageIds = Array.from({ length: 22 }, (_, i) => `m${i}`);
  messageIds.forEach((id) => {
    insert(
      `insert into "ConversationMessages" (id, conversation_uuid, user_uuid, created_at) values (?, ?, ?, ?)`,
      [id, orNull(pick([...eventIds, "ev-missing"]), 0.1), orNull(pick(USERS), 0.15), pick(STAMPS)],
    );
  });

  for (let i = 0; i < 16; i++) {
    insert(`insert into "ConversationSubscriptions" values (?, ?, ?, ?)`, [
      `s${i}`,
      orNull(pick([...eventIds, "ev-missing"]), 0.08),
      pick(USERS),
      pick([0, 1, null]),
    ]);
  }
  for (let i = 0; i < 14; i++) {
    insert(`insert into "ConversationMessageReadReceipts" values (?, ?, ?)`, [
      `r${i}`,
      pick([...messageIds, "m-missing"]),
      pick(USERS),
    ]);
  }
  for (let i = 0; i < 9; i++) {
    insert(`insert into "ConversationMessageMentions" values (?, ?, ?)`, [
      `n${i}`,
      pick([...messageIds, "m-missing"]),
      pick(USERS),
    ]);
  }
}

type Row = { eventUuid: string; eventName: string | null; latestMessageAt: string | null };

const byEvent = (rows: Row[]) =>
  rows
    .map((r) => [r.eventUuid, r.eventName, r.latestMessageAt])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));

const eventIdsOf = (rows: unknown[]) =>
  rows.map((r) => (r as { eventUuid: string }).eventUuid).sort();

describe("useConversationList: old JOIN queries against the new small queries", () => {
  it("returns the same conversations, unread events and mention events for 200 random datasets and every user", () => {
    let conversationsCompared = 0;
    let unreadCompared = 0;
    let mentionCompared = 0;

    for (let dataset = 1; dataset <= 200; dataset++) {
      const db = new DatabaseSync(":memory:");
      seed(db, mulberry32(dataset));

      for (const user of USERS) {
        const queries = buildChatConversationsQueries(compileOnlyDb, user);
        const run = (compiled: { sql: string; parameters: readonly unknown[] }) =>
          db.prepare(compiled.sql).all(...(compiled.parameters as SQLInputValue[]));
        const partsOfUser = {
          subscriptions: run(queries.subscriptions),
          subjects: run(queries.subjects),
          messages: run(queries.messages),
          receipts: run(queries.receipts),
          mentions: run(queries.mentions),
        } as never;

        const oldConversations = db
          .prepare(OLD_CONVERSATIONS_SQL)
          .all(user, 0)
          .map((r) => ({ ...(r as object) })) as Row[];
        expect(
          byEvent(asOldRows(conversationRows(partsOfUser, user))),
          `conversations, dataset ${dataset}, ${user}`,
        ).toEqual(byEvent(oldConversations));

        const oldUnread = eventIdsOf(db.prepare(OLD_UNREAD_SQL).all(user, 0, user, 1));
        expect(
          [...unreadConversationIds(partsOfUser, user)].sort(),
          `unread, ${dataset}, ${user}`,
        ).toEqual(oldUnread);

        const oldMentions = eventIdsOf(db.prepare(OLD_MENTION_SQL).all(user, 0, user));
        expect(
          [...unreadMentionConversationIds(partsOfUser, user)].sort(),
          `mentions, ${dataset}, ${user}`,
        ).toEqual(oldMentions);

        conversationsCompared += oldConversations.length;
        unreadCompared += oldUnread.length;
        mentionCompared += oldMentions.length;
      }
      db.close();
    }

    // Guard against a vacuous pass.
    expect(conversationsCompared).toBeGreaterThan(300);
    expect(unreadCompared).toBeGreaterThan(300);
    expect(mentionCompared).toBeGreaterThan(30);
  });
});
