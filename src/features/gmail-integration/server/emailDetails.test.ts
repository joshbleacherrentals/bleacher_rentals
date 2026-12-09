import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./delegatedAuth", () => ({
  getDelegatedAccessToken: vi.fn(),
  GMAIL_READONLY_SCOPE: "readonly",
}));

import {
  detailsRowsFor,
  fillEmailDetails,
  saveDetailsRows,
  type DetailsContent,
  type DetailsStore,
} from "./emailDetails";

const NOW = "2026-12-08T20:00:00.000Z";

const content: DetailsContent = {
  text: "hi",
  html: "<p>hi</p>",
  attachments: [
    {
      partId: "2",
      filename: "quote.pdf",
      mimeType: "application/pdf",
      size: 1200,
      attachmentId: "ANGjdJ",
      inline: false,
      contentId: null,
    },
    {
      partId: "3",
      filename: "logo.png",
      mimeType: "image/png",
      size: 300,
      attachmentId: "ANGjdK",
      inline: true,
      contentId: "ii_1",
    },
  ],
};

function fakeStore() {
  const calls: string[] = [];
  const store = {
    saveDetails: vi.fn(async (row: { email_message_uuid: string }) => {
      calls.push(`details ${row.email_message_uuid}`);
      return `d-${row.email_message_uuid}`;
    }),
    saveAttachments: vi.fn(async (rows: unknown[]) => {
      calls.push(`attachments ${rows.length}`);
    }),
    pointAt: vi.fn(async (email: string, details: string) => {
      calls.push(`point ${email} -> ${details}`);
    }),
  } satisfies DetailsStore;
  return { store, calls };
}

describe("detailsRowsFor", () => {
  it("saves the body, marks the files listed, and lists them with Postgres booleans", () => {
    let n = 0;
    const rows = detailsRowsFor("e1", content, NOW, () => `a${++n}`);
    expect(rows.details).toEqual({
      email_message_uuid: "e1",
      body_text: "hi",
      body_html: "<p>hi</p>",
      attachments_listed: true,
    });
    expect(rows.attachments.map((a) => [a.id, a.part_id, a.file_name, a.is_inline])).toEqual([
      ["a1", "2", "quote.pdf", false],
      ["a2", "3", "logo.png", true],
    ]);
  });

  it("saves an empty body for an email Gmail no longer has, so it is not asked again", () => {
    const rows = detailsRowsFor("e1", null, NOW);
    expect(rows.details).toEqual({
      email_message_uuid: "e1",
      body_text: null,
      body_html: null,
      attachments_listed: true,
    });
    expect(rows.attachments).toEqual([]);
  });
});

describe("saveDetailsRows", () => {
  it("saves the body, then its files, then points the email at the body", async () => {
    const { store, calls } = fakeStore();
    const id = await saveDetailsRows(store, detailsRowsFor("e1", content, NOW));
    expect(id).toBe("d-e1");
    expect(calls).toEqual(["details e1", "attachments 2", "point e1 -> d-e1"]);
  });

  it("does not write files when there are none", async () => {
    const { store } = fakeStore();
    await saveDetailsRows(store, detailsRowsFor("e1", { ...content, attachments: [] }, NOW));
    expect(store.saveAttachments).not.toHaveBeenCalled();
  });
});

describe("fillEmailDetails", () => {
  const target = (id: string) => ({ id, mailbox: "josh@x.com", googleId: `g-${id}` });

  it("saves each email, counts the ones Gmail no longer has, and reports failures", async () => {
    const { store } = fakeStore();
    const read = vi.fn(async ({ id }: { id: string }) => {
      if (id === "gone") return null;
      if (id === "broken") throw new Error("Gmail API 500: oops");
      return content;
    });

    const result = await fillEmailDetails({
      targets: [target("e1"), target("gone"), target("broken"), target("e2")],
      store,
      read,
      concurrency: 2,
      now: () => NOW,
    });

    expect(result).toEqual({
      saved: 2,
      gone: 1,
      failed: [{ id: "broken", error: "Gmail API 500: oops" }],
      notStarted: 0,
    });
    expect(store.pointAt.mock.calls.map(([email]) => email).sort()).toEqual(["e1", "e2", "gone"]);
  });

  it("never runs more reads at once than asked", async () => {
    const { store } = fakeStore();
    let running = 0;
    let most = 0;
    const read = async () => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
      return content;
    };

    await fillEmailDetails({
      targets: ["a", "b", "c", "d", "e"].map(target),
      store,
      read,
      concurrency: 2,
    });
    expect(most).toBe(2);
  });

  it("starts no email after stopAt, and counts the ones it did not reach", async () => {
    const { store } = fakeStore();
    let time = 0;
    // Each read takes 10ms of the clock.
    const read = async () => {
      time += 10;
      return content;
    };

    const result = await fillEmailDetails({
      targets: ["a", "b", "c", "d", "e"].map(target),
      store,
      read,
      concurrency: 1,
      stopAt: 25,
      clock: () => time,
    });

    expect(result).toEqual({ saved: 3, gone: 0, failed: [], notStarted: 2 });
    expect(store.pointAt).toHaveBeenCalledTimes(3);
  });
});
