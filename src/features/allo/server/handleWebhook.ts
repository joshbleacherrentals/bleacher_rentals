import {
  toCommunicationRow,
  type AlloAttachmentRow,
  type AlloCommunicationRow,
  type AlloItem,
} from "../logic/toCommunicationRow";

// What an Allô webhook does to AlloCommunications
// (https://www.withallo.com/docs/webhooks/event-catalog).
//
// The payloads use other field names than the conversation item the Backfill stores (from_number,
// sent_at, transcriptions…), so a webhook is only a signal: we take the item's id from it, fetch
// the item from Allô and store it exactly as the Backfill would. Allô may send an event twice or
// out of order; both are harmless, since each event stores the item as it is now, upserted on
// allo_id.
//
// Allô sends no event when a call or a text is edited or deleted, except an edited call summary
// (summary.updated) and tags (tag.added / tag.removed). Anything else changed in Allô reaches us
// only through the Backfill, and a deleted item stays here.

export type AlloWebhookPayload = { topic?: unknown; data?: unknown };

export type WebhookDeps = {
  /** GET /v2/api/conversations/items/{id}?extend=transcript, the item itself (Allô's `data`). */
  getItem: (id: string) => Promise<AlloItem>;
  /** Upserts the rows on allo_id and the attachments on (communication, file name). */
  save: (rows: { row: AlloCommunicationRow; attachments: AlloAttachmentRow[] }[]) => Promise<void>;
  now: () => string;
};

export type WebhookResult =
  | { outcome: "saved"; alloId: string }
  | { outcome: "skipped"; alloId: string }
  | { outcome: "ignored" };

/** Topics that create or change a call or a text, and the `data` field holding its id. */
const ID_FIELD: Record<string, "id" | "call_id"> = {
  "call.completed": "id",
  "sms.received": "id",
  "sms.sent": "id",
  "summary.updated": "call_id",
  "tag.added": "call_id",
  "tag.removed": "call_id",
};

/**
 * The conversation item id an event is about, or null for a topic we do not store. Allô's examples
 * write some ids as `cll_…` / `msg_…`, but its item API takes only `cll-…` / `msg-…`.
 */
export function alloItemIdFor(payload: AlloWebhookPayload): string | null {
  const field = typeof payload.topic === "string" ? ID_FIELD[payload.topic] : undefined;
  if (!field || typeof payload.data !== "object" || payload.data === null) return null;
  const id = (payload.data as Record<string, unknown>)[field];
  if (typeof id !== "string" || id === "") return null;
  return id.replace(/^(cll|msg)_/, "$1-");
}

export async function handleAlloWebhook(
  payload: AlloWebhookPayload,
  deps: WebhookDeps,
): Promise<WebhookResult> {
  const alloId = alloItemIdFor(payload);
  if (!alloId) return { outcome: "ignored" };

  const row = toCommunicationRow(await deps.getItem(alloId), deps.now());
  if (!row) return { outcome: "skipped", alloId };

  await deps.save([row]);
  return { outcome: "saved", alloId };
}
