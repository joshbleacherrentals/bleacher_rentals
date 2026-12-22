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
vi.mock("./ensureConversation", () => ({
  ensureConversation: async (_tx: unknown, ref: { id: string }) => ref.id,
}));

import { sendMessage } from "./messages";

let sqlite: DatabaseSync;
const conversation = { id: "c1", kind: "event" as const };
const file = (id: string) => ({
  id,
  storagePath: `me/m1/${id}/a.png`,
  fileName: "a.png",
  contentType: "image/png",
  sizeBytes: 12,
  width: 4,
  height: 3,
});
const all = (sql: string) => sqlite.prepare(sql).all();

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    create table "ConversationMessages" (id text primary key, conversation_uuid text, user_uuid text,
      body text not null, is_system integer, reply_to_message_id text, created_at text, gif_url text,
      gif_slug text, gif_title text, gif_width integer, gif_height integer);
    create table "ConversationMessageAttachments" (id text primary key, message_id text, user_uuid text,
      storage_path text unique, file_name text, content_type text, size_bytes integer, width integer,
      height integer, created_at text, deleted_at text);
  `);
  holder.current = createFakePowerSyncDb(sqlite);
});

describe("sendMessage with files", () => {
  it("writes the message under the id its files were stored with, and the files in order", async () => {
    const id = await sendMessage({
      id: "m1",
      conversation,
      userUuid: "me",
      body: "",
      attachments: [file("z"), file("a")],
    });

    expect(id).toBe("m1");
    expect(all(`select id, body from "ConversationMessages"`)).toMatchObject([
      { id: "m1", body: "" },
    ]);
    expect(
      all(
        `select id, message_id, user_uuid, storage_path from "ConversationMessageAttachments" order by created_at`,
      ),
    ).toMatchObject([
      { id: "z", message_id: "m1", user_uuid: "me", storage_path: "me/m1/z/a.png" },
      { id: "a", message_id: "m1", user_uuid: "me", storage_path: "me/m1/a/a.png" },
    ]);
  });

  it("writes nothing when a file cannot be written", async () => {
    await expect(
      sendMessage({
        id: "m1",
        conversation,
        userUuid: "me",
        body: "hi",
        attachments: [file("a"), file("a")],
      }),
    ).rejects.toThrow();
    expect(all(`select * from "ConversationMessages"`)).toHaveLength(0);
    expect(all(`select * from "ConversationMessageAttachments"`)).toHaveLength(0);
  });

  it("still sends text alone, under an id of its own", async () => {
    const id = await sendMessage({ conversation, userUuid: "me", body: "hi" });
    expect(all(`select id, body from "ConversationMessages"`)).toMatchObject([{ id, body: "hi" }]);
  });
});

describe("sendMessage with a GIF", () => {
  it("keeps the link and its size on the message, whose text may be empty", async () => {
    const gif = {
      url: "https://static.klipy.com/a.webp",
      slug: "hi-1",
      title: "Hi",
      width: 498,
      height: 280,
    };
    const id = await sendMessage({ conversation, userUuid: "me", body: "", gif });
    expect(all(`select * from "ConversationMessages"`)).toMatchObject([
      {
        id,
        body: "",
        gif_url: gif.url,
        gif_slug: "hi-1",
        gif_title: "Hi",
        gif_width: 498,
        gif_height: 280,
      },
    ]);
  });
});
