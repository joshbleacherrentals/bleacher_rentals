import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { alloRequest } from "@/features/allo/server/alloApi";
import { canReadAlloCommunications } from "@/features/userAccess/logic/canReadAlloCommunications";
import { resolveUserAccessForRequest } from "@/features/userAccess/logic/resolveUserAccessForRequest";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

/** Allô ids: cll-… for a call, msg-… for a text. */
const ALLO_ID = /^(cll|msg)-[A-Za-z0-9]+$/;

/**
 * A fresh link to a call's recording (?id=cll-…) or a picture on a text (?id=msg-…&file=name).
 * We keep no copies: Allô's links expire (recordings after 60 minutes, pictures after 30), so the
 * Calls and Texts tabs ask here when someone opens one. Returns { url, expiresAt }.
 */
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return json({ error: "Unauthorized" }, 401);
  const access = await resolveUserAccessForRequest(userId);
  if (access.status !== "active" || !canReadAlloCommunications(access.roles)) {
    return json({ error: "Forbidden" }, 403);
  }

  const id = req.nextUrl.searchParams.get("id") ?? "";
  const file = req.nextUrl.searchParams.get("file");
  if (!ALLO_ID.test(id)) return json({ error: "id must be an Allô call or text id." }, 400);
  if (id.startsWith("msg-") && !file) return json({ error: "file is required for a text." }, 400);

  try {
    if (id.startsWith("cll-")) {
      const res = (await alloRequest(`/v2/api/conversations/items/${id}/recording`)) as {
        data?: { url?: string; expires_at?: string };
      };
      if (!res.data?.url) return json({ error: "This call has no recording." }, 404);
      return json({ url: res.data.url, expiresAt: res.data.expires_at ?? null });
    }

    const res = (await alloRequest(`/v2/api/conversations/items/${id}`)) as {
      data?: {
        attachments?: { file_name?: string; download_url?: string; download_expires_at?: string }[];
      };
    };
    const attachment = res.data?.attachments?.find((a) => a.file_name === file);
    if (!attachment?.download_url) return json({ error: "Allô no longer has this file." }, 404);
    return json({
      url: attachment.download_url,
      expiresAt: attachment.download_expires_at ?? null,
    });
  } catch (e) {
    console.error("[allo-media]", id, e);
    return json({ error: e instanceof Error ? e.message : "Allô request failed." }, 502);
  }
}
