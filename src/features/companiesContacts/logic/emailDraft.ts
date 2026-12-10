// An email being written, saved as a draft so it survives a reload and can be finished later. A
// draft is an EmailMessages row with status 'draft' that belongs to its writer (draft_owner_uuid):
// only they ever see it (the sync rules and the policies see to that). It is saved once something
// is typed or a file is added, and kept up to date as the box changes. Pressing Send turns the
// same row into an email being sent (see pendingEmail.ts), clearing what only a draft has.

import type { ReplyMode } from "./emailReply";
import { buildPendingEmail, type PendingEmail, type PendingEmailInput } from "./pendingEmail";

/** What the box holds: everything a draft keeps, and everything needed to send it. */
export type DraftContent = {
  mode: ReplyMode;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  /** Whether the sender's Gmail signature goes under the text. */
  signature: boolean;
  /** The Message-ID of the email answered, and the conversation's: so the draft sits in its thread. */
  inReplyTo: string | null;
  references: string | null;
};

/** A saved draft, as the box opens it again. */
export type SavedDraft = DraftContent & { id: string };

/** The columns a draft keeps that an email does not. All null once it is sent. */
type DraftColumns = {
  draft_owner_uuid: string | null;
  draft_text: string | null;
  draft_bcc: string | null;
  draft_mode: ReplyMode | null;
  draft_signature: number | null;
};

const CLEARED: DraftColumns = {
  draft_owner_uuid: null,
  draft_text: null,
  draft_bcc: null,
  draft_mode: null,
  draft_signature: null,
};

type Message = PendingEmail["message"];

/** The email's own columns, shared by a draft and an email being sent. */
function messageColumns(
  input: Omit<PendingEmailInput, "ids" | "text"> & { id: string; text: string },
): Message {
  return buildPendingEmail({ ...input, ids: { message: input.id, link: "" } }).message;
}

export type DraftInput = {
  id: string;
  /** When it was saved, as an ISO time: the draft's date, so it lists by when it was last touched. */
  now: string;
  contactUuid: string;
  sender: { address: string; name: string | null };
  /** The writer's Users.id: who owns the draft. */
  ownerUuid: string;
  content: DraftContent;
};

function draftColumns(input: DraftInput): Omit<Message, "status"> & DraftColumns {
  const { content } = input;
  const { status: _sending, ...message } = messageColumns({
    id: input.id,
    now: input.now,
    contactUuid: input.contactUuid,
    sender: input.sender,
    to: content.to,
    cc: content.cc,
    subject: content.subject,
    text: content.text,
    inReplyTo: content.inReplyTo,
    references: content.references,
  });
  return {
    ...message,
    draft_owner_uuid: input.ownerUuid,
    draft_text: content.text,
    draft_bcc: content.bcc.length > 0 ? content.bcc.join(", ") : null,
    draft_mode: content.mode,
    draft_signature: content.signature ? 1 : 0,
  };
}

/** The rows that save a new draft: the email, as a draft, and its link to the contact. */
export function buildNewDraft(input: DraftInput & { linkId: string }): {
  message: Omit<Message, "status"> & DraftColumns & { status: "draft" };
  link: PendingEmail["link"];
} {
  return {
    message: { ...draftColumns(input), status: "draft" },
    link: {
      id: input.linkId,
      created_at: input.now,
      contact_uuid: input.contactUuid,
      email_message_uuid: input.id,
    },
  };
}

/** The columns that bring a saved draft up to date with the box. Its id, owner and creation stay. */
export function draftUpdate(input: DraftInput) {
  const { id: _id, created_at: _created, mailbox: _mailbox, ...columns } = draftColumns(input);
  return columns;
}

/**
 * The columns that turn a draft into an email being sent: what is sent, status 'sending', and the
 * draft's own columns cleared, so it syncs to everyone like any email from then on.
 */
export function draftToSending(input: Omit<DraftInput, "ownerUuid">) {
  const { content } = input;
  const {
    id: _id,
    created_at: _created,
    mailbox: _mailbox,
    ...message
  } = messageColumns({
    id: input.id,
    now: input.now,
    contactUuid: input.contactUuid,
    sender: input.sender,
    to: content.to,
    cc: content.cc,
    subject: content.subject,
    text: content.text,
    inReplyTo: content.inReplyTo,
    references: content.references,
  });
  return { ...message, ...CLEARED };
}

const MODES: readonly ReplyMode[] = ["reply", "replyAll", "forward", "compose"];

/** A list of plain addresses as saved ("a@x.com, b@y.com"). */
const addresses = (value: string | null | undefined) =>
  (value ?? "")
    .split(",")
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);

/** A saved draft's row as the box opens it again; null when the row is not a draft. */
export function draftFromRow(row: {
  id: string;
  status: string | null;
  draft_mode: string | null;
  draft_text: string | null;
  draft_bcc: string | null;
  draft_signature: number | null;
  to_addresses: string | null;
  cc_addresses: string | null;
  subject: string | null;
  google_in_reply_to: string | null;
  google_references: string | null;
}): SavedDraft | null {
  if (row.status !== "draft") return null;
  const mode = MODES.includes(row.draft_mode as ReplyMode) ? (row.draft_mode as ReplyMode) : null;
  return {
    id: row.id,
    // A draft that does not say answers nothing if it has no Message-ID to answer.
    mode: mode ?? (row.google_in_reply_to ? "reply" : "compose"),
    to: addresses(row.to_addresses),
    cc: addresses(row.cc_addresses),
    bcc: addresses(row.draft_bcc),
    subject: row.subject ?? "",
    text: row.draft_text ?? "",
    signature: row.draft_signature !== 0,
    inReplyTo: row.google_in_reply_to,
    references: row.google_references,
  };
}

/** Whether the box holds anything worth saving: a draft starts at the first character or file. */
export function worthSaving(content: Pick<DraftContent, "text">, files: number): boolean {
  return content.text.trim() !== "" || files > 0;
}
