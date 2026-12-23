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
import { groupReactions, latestActivityAt, reactionsToMineQuery, reactorNames } from "./reactions";

const row = (message_id: string, user_uuid: string, emoji: string, created_at: string) => ({
  message_id,
  user_uuid,
  emoji,
  created_at,
});

describe("groupReactions", () => {
  it("counts people per emoji, emojis in the order they were first used", () => {
    const grouped = groupReactions([
      row("m1", "bobby", "👍", "2026-12-22T10:02:00Z"),
      row("m1", "abby", "😂", "2026-12-22T10:01:00Z"),
      row("m1", "me", "😂", "2026-12-22T10:03:00Z"),
      row("m2", "me", "❤️", "2026-12-22T10:00:00Z"),
    ]);

    expect(grouped.get("m1")).toEqual([
      { emoji: "😂", userUuids: ["abby", "me"] },
      { emoji: "👍", userUuids: ["bobby"] },
    ]);
    expect(grouped.get("m2")).toEqual([{ emoji: "❤️", userUuids: ["me"] }]);
  });

  it("orders a row from the server and one from this device by time, not by text", () => {
    const grouped = groupReactions([
      row("m1", "me", "👍", "2026-12-22T09:00:00.000Z"),
      row("m1", "abby", "😂", "2026-12-22 10:00:00.000Z"),
    ]);
    expect(grouped.get("m1")?.map((r) => r.emoji)).toEqual(["👍", "😂"]);
  });

  it("counts a person once and skips an incomplete row", () => {
    const grouped = groupReactions([
      row("m1", "me", "👍", "2026-12-22T10:00:00Z"),
      row("m1", "me", "👍", "2026-12-22T10:01:00Z"),
      { message_id: "m1", user_uuid: null, emoji: "👍", created_at: null },
    ]);
    expect(grouped.get("m1")).toEqual([{ emoji: "👍", userUuids: ["me"] }]);
  });
});

describe("reactionsToMineQuery", () => {
  it("finds other people's live reactions to my live messages only", () => {
    const sqlite = new DatabaseSync(":memory:");
    sqlite.exec(`
      create table "ConversationMessages" (id text, conversation_uuid text, user_uuid text, deleted_at text);
      create table "ConversationMessageReactions" (message_id text, user_uuid text, created_at text, deleted_at text);
      insert into "ConversationMessages" values
        ('mine', 'c1', 'me', null), ('mine-deleted', 'c1', 'me', 'x'), ('theirs', 'c1', 'abby', null);
      insert into "ConversationMessageReactions" values
        ('mine', 'abby', 'counts', null), ('mine', 'me', 'my own', null), ('mine', 'bobby', 'taken back', 'x'),
        ('mine-deleted', 'abby', 'deleted message', null), ('theirs', 'bobby', 'not my message', null);
    `);
    const db = new Kysely<PowerSyncDB>({
      dialect: {
        createAdapter: () => new SqliteAdapter(),
        createDriver: () => new DummyDriver(),
        createIntrospector: (k) => new SqliteIntrospector(k),
        createQueryCompiler: () => new SqliteQueryCompiler(),
      },
    });
    const { sql, parameters } = reactionsToMineQuery(db, "me");
    const rows = sqlite.prepare(sql).all(...(parameters as SQLInputValue[]));
    expect(rows.map((r) => ({ ...r }))).toEqual([
      { conversation_uuid: "c1", created_at: "counts" },
    ]);
  });
});

describe("latestActivityAt", () => {
  const reactions = [
    { conversation_uuid: "c1", created_at: "2026-12-22T12:00:00Z" },
    { conversation_uuid: "c1", created_at: "2026-12-22T11:00:00Z" },
    { conversation_uuid: "c2", created_at: "2026-12-22T15:00:00Z" },
    { conversation_uuid: "c1", created_at: null },
  ];

  it("is the newest reaction to me in that chat, when newer than its last message", () => {
    expect(latestActivityAt("c1", "2026-12-22T10:00:00Z", reactions)).toBe("2026-12-22T12:00:00Z");
  });

  it("stays the last message when that is newer, or when nobody reacted", () => {
    expect(latestActivityAt("c1", "2026-12-22T13:00:00Z", reactions)).toBe("2026-12-22T13:00:00Z");
    expect(latestActivityAt("c3", "2026-12-22T10:00:00Z", reactions)).toBe("2026-12-22T10:00:00Z");
  });
});

describe("reactorNames", () => {
  const nameOf = (uuid: string) => ({ abby: "Abby Lee", bobby: "Bobby Ray" })[uuid] ?? "?";

  it.each([
    [["abby"], "Abby Lee"],
    [["me"], "You"],
    [["abby", "me"], "You and Abby Lee"],
    [["abby", "bobby", "me"], "You, Abby Lee and Bobby Ray"],
  ])("%j → %s", (uuids, expected) => {
    expect(reactorNames(uuids, "me", nameOf)).toBe(expected);
  });
});
