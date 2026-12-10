import { describe, expect, it } from "vitest";
import {
  buildNewDraft,
  draftFromRow,
  draftToSending,
  draftUpdate,
  worthSaving,
  type DraftContent,
} from "./emailDraft";

const content: DraftContent = {
  mode: "replyAll",
  to: ["pat@xyz.com", "mike@co.com"],
  cc: ["sam@xyz.com"],
  bcc: ["boss@co.com"],
  subject: "Re: Quote",
  text: "Sounds good.\nSee you Friday.",
  signature: true,
  inReplyTo: "<b@x>",
  references: "<a@x> <b@x>",
};

const input = {
  id: "draft-1",
  now: "2026-12-10T10:00:00.000Z",
  contactUuid: "contact-1",
  sender: { address: "Josh@BleacherRentals.com", name: "Josh Redgrift" },
  ownerUuid: "user-1",
  content,
};

describe("buildNewDraft", () => {
  it("saves the email as its writer's draft, with what only a draft keeps, and links it", () => {
    const { message, link } = buildNewDraft({ ...input, linkId: "link-1" });

    expect(message).toMatchObject({
      id: "draft-1",
      mailbox: "josh@bleacherrentals.com",
      status: "draft",
      direction: "sent",
      from_address: '"Josh Redgrift" <josh@bleacherrentals.com>',
      to_addresses: "pat@xyz.com, mike@co.com",
      cc_addresses: "sam@xyz.com",
      subject: "Re: Quote",
      date: "2026-12-10T10:00:00.000Z",
      snippet: "Sounds good. See you Friday.",
      google_in_reply_to: "<b@x>",
      google_references: "<a@x> <b@x>",
      google_id: null,
      draft_owner_uuid: "user-1",
      draft_text: "Sounds good.\nSee you Friday.",
      draft_bcc: "boss@co.com",
      draft_mode: "replyAll",
      draft_signature: 1,
    });
    expect(link).toEqual({
      id: "link-1",
      created_at: "2026-12-10T10:00:00.000Z",
      contact_uuid: "contact-1",
      email_message_uuid: "draft-1",
    });
  });
});

describe("draftUpdate", () => {
  it("brings the draft up to date, leaving its id, mailbox and creation alone", () => {
    const columns = draftUpdate({ ...input, content: { ...content, bcc: [], signature: false } });

    expect(columns).not.toHaveProperty("id");
    expect(columns).not.toHaveProperty("created_at");
    expect(columns).not.toHaveProperty("mailbox");
    expect(columns).not.toHaveProperty("status");
    expect(columns).toMatchObject({
      draft_bcc: null,
      draft_signature: 0,
      draft_owner_uuid: "user-1",
    });
  });
});

describe("draftToSending", () => {
  it("turns the draft into an email being sent, clearing everything only a draft has", () => {
    const columns = draftToSending(input);

    expect(columns).toMatchObject({
      status: "sending",
      to_addresses: "pat@xyz.com, mike@co.com",
      snippet: "Sounds good. See you Friday.",
      draft_owner_uuid: null,
      draft_text: null,
      draft_bcc: null,
      draft_mode: null,
      draft_signature: null,
    });
    expect(columns).not.toHaveProperty("id");
    expect(columns).not.toHaveProperty("mailbox");
  });
});

describe("draftFromRow", () => {
  const row = {
    id: "draft-1",
    status: "draft",
    draft_mode: "replyAll",
    draft_text: "Hi",
    draft_bcc: "Boss@co.com",
    draft_signature: 0,
    to_addresses: "pat@xyz.com, mike@co.com",
    cc_addresses: null,
    subject: "Re: Quote",
    google_in_reply_to: "<b@x>",
    google_references: "<a@x> <b@x>",
  };

  it("opens a saved draft as the box held it", () => {
    expect(draftFromRow(row)).toEqual({
      id: "draft-1",
      mode: "replyAll",
      to: ["pat@xyz.com", "mike@co.com"],
      cc: [],
      bcc: ["boss@co.com"],
      subject: "Re: Quote",
      text: "Hi",
      signature: false,
      inReplyTo: "<b@x>",
      references: "<a@x> <b@x>",
    });
  });

  it("is nothing for an email that is not a draft, and guesses a missing mode", () => {
    expect(draftFromRow({ ...row, status: "success" })).toBeNull();
    expect(draftFromRow({ ...row, draft_mode: null })?.mode).toBe("reply");
    expect(draftFromRow({ ...row, draft_mode: null, google_in_reply_to: null })?.mode).toBe(
      "compose",
    );
    expect(draftFromRow({ ...row, draft_signature: null })?.signature).toBe(true);
  });
});

describe("worthSaving", () => {
  it("starts saving at the first character typed or the first file", () => {
    expect(worthSaving({ text: "" }, 0)).toBe(false);
    expect(worthSaving({ text: "  \n" }, 0)).toBe(false);
    expect(worthSaving({ text: "H" }, 0)).toBe(true);
    expect(worthSaving({ text: "" }, 1)).toBe(true);
  });
});
