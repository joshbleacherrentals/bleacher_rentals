import { db } from "@/components/providers/SystemProvider";
import { typedExecuteBatch } from "@/lib/powersync/typedQuery";
import { rememberPendingBody, type PendingBody } from "../logic/pendingBodies";
import { buildPendingEmail, type PendingEmailInput } from "../logic/pendingEmail";

/**
 * Saves a reply the moment Send is pressed, as an email that is being sent (status 'sending'): its
 * row and its link to the contact, in one local transaction, so it appears in the thread and the
 * contact's emails at once. Its text is kept in this tab so it opens complete meanwhile
 * (pendingBodies.ts). PowerSync uploads the rows; the server sends the email, saves its body and
 * fills in what only Gmail knows (see unsentEmail.ts). Returns the new email's id, which the send
 * request carries so the server knows which row it is. `shown` is the body to show meanwhile, when
 * it is more than the text (the text with the signature: see emailSignature.ts).
 */
export async function createPendingEmail(
  params: Omit<PendingEmailInput, "ids" | "now">,
  shown?: PendingBody,
): Promise<string> {
  const pending = buildPendingEmail({
    ...params,
    ids: {
      message: crypto.randomUUID(),
      link: crypto.randomUUID(),
    },
    now: new Date().toISOString(),
  });

  await typedExecuteBatch([
    db.insertInto("EmailMessages").values(pending.message).compile(),
    db.insertInto("ContactEmailMessages").values(pending.link).compile(),
  ]);
  rememberPendingBody(pending.message.id, shown ?? { text: params.text, html: null });

  return pending.message.id;
}
