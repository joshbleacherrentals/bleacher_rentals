import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import {
  createFakePowerSyncDb,
  type FakePowerSyncDb,
} from "@/lib/powersync/testing/fakePowerSyncDb";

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
      writeTransaction: (...args: Parameters<FakePowerSyncDb["writeTransaction"]>) =>
        fake().writeTransaction(...args),
    },
  };
});

import { messageReactionId } from "../ids";
import { toggleMessageReaction } from "./reactions";

let sqlite: DatabaseSync;

const rows = () =>
  sqlite
    .prepare(
      `select id, message_id, user_uuid, emoji, created_at, deleted_at
       from "ConversationMessageReactions" order by user_uuid, emoji`,
    )
    .all() as { id: string; user_uuid: string; emoji: string; deleted_at: string | null }[];

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "ConversationMessageReactions" (id text primary key, message_id text, user_uuid text,
      emoji text, created_at text, deleted_at text);
    create unique index reactions_unique on "ConversationMessageReactions"(message_id, user_uuid, emoji);
  `);
  holder.current = createFakePowerSyncDb(sqlite);
});

describe("toggleMessageReaction", () => {
  it("adds, takes back softly, and adds again on the same row", async () => {
    await toggleMessageReaction("m1", "me", "👍");
    expect(rows()).toMatchObject([
      { message_id: "m1", user_uuid: "me", emoji: "👍", deleted_at: null },
    ]);
    const { id } = rows()[0];
    // Every device derives the same id, so two of them never clash on the unique constraint.
    expect(id).toBe(await messageReactionId("m1", "me", "👍"));

    await toggleMessageReaction("m1", "me", "👍");
    expect(rows()).toHaveLength(1);
    expect(rows()[0].deleted_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await toggleMessageReaction("m1", "me", "👍");
    expect(rows()).toMatchObject([{ id, deleted_at: null }]);
  });

  it("leaves other people's reactions and my other emojis alone", async () => {
    await toggleMessageReaction("m1", "abby", "👍");
    await toggleMessageReaction("m1", "me", "👍");
    await toggleMessageReaction("m1", "me", "😂");
    await toggleMessageReaction("m1", "me", "👍");

    expect(rows().filter((r) => !r.deleted_at)).toMatchObject([
      { user_uuid: "abby", emoji: "👍" },
      { user_uuid: "me", emoji: "😂" },
    ]);
  });
});

describe("messageReactionId", () => {
  it("is a uuid, different for another message, person or emoji", async () => {
    const ids = await Promise.all([
      messageReactionId("m1", "me", "👍"),
      messageReactionId("m2", "me", "👍"),
      messageReactionId("m1", "abby", "👍"),
      messageReactionId("m1", "me", "😂"),
    ]);
    expect(new Set(ids).size).toBe(4);
    expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
