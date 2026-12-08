import type { createServiceRoleClient } from "@/utils/supabase/server";
import { alloRequest } from "./alloApi";
import type {
  AlloAttachmentRow,
  AlloCommunicationRow,
  AlloItem,
} from "../logic/toCommunicationRow";

// Shared by the Allô Backfill and the webhook, so both fetch and store an item the same way.

/** GET /v2/api/conversations/items/{id}?extend=transcript, the item itself (Allô's `data`). */
export async function fetchAlloItem(id: string): Promise<AlloItem> {
  const res = (await alloRequest(
    `/v2/api/conversations/items/${encodeURIComponent(id)}?extend=transcript`,
  )) as { data: AlloItem };
  return res.data;
}

/** Upserts the rows on allo_id and their attachments on (communication, file name). Service role. */
export async function saveAlloCommunications(
  supabase: Awaited<ReturnType<typeof createServiceRoleClient>>,
  rows: { row: AlloCommunicationRow; attachments: AlloAttachmentRow[] }[],
): Promise<void> {
  const { data, error } = await supabase
    .from("AlloCommunications")
    .upsert(
      rows.map((r) => r.row),
      { onConflict: "allo_id" },
    )
    .select("id, allo_id");
  if (error) throw new Error(error.message);
  const idOf = new Map(data.map((r) => [r.allo_id, r.id]));
  const attachments = rows.flatMap((r) =>
    r.attachments.map((a) => ({
      ...a,
      allo_communication_uuid: idOf.get(r.row.allo_id)!,
    })),
  );
  if (attachments.length === 0) return;
  const { error: attachError } = await supabase
    .from("AlloCommunicationAttachments")
    .upsert(attachments, { onConflict: "allo_communication_uuid,file_name" });
  if (attachError) throw new Error(attachError.message);
}
