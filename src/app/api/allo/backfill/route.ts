import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { alloRequest } from "@/features/allo/server/alloApi";
import { backfillPage, type BackfillDeps } from "@/features/allo/server/backfillPage";
import type { AlloItem } from "@/features/allo/logic/toCommunicationRow";
import { resolveUserAccessForRequest } from "@/features/userAccess/logic/resolveUserAccessForRequest";
import { createServiceRoleClient } from "@/utils/supabase/server";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

/**
 * Dev Tools → Allô Backfill: copies one page of Allô's calls and texts into AlloCommunications
 * and says whether there is another. The page calls it until Allô runs out. Developers only.
 * Runs on deployed builds too: production is filled this way, with ALLO_API_KEY set in Vercel.
 *
 * Body: { page: number } (1 = newest).
 */
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return json({ error: "Unauthorized" }, 401);
  const access = await resolveUserAccessForRequest(userId);
  if (access.status !== "active" || !access.roles.includes("developer")) {
    return json({ error: "Forbidden" }, 403);
  }

  const body = (await req.json().catch(() => null)) as { page?: unknown } | null;
  const page = body?.page;
  if (typeof page !== "number" || !Number.isInteger(page) || page < 1) {
    return json({ error: "page must be a whole number from 1." }, 400);
  }

  try {
    const supabase = await createServiceRoleClient();
    const deps: BackfillDeps = {
      search: (search) =>
        alloRequest("/v2/api/conversations/items/search", {
          method: "POST",
          body: search,
        }) as ReturnType<BackfillDeps["search"]>,
      getItem: async (id) => {
        const res = (await alloRequest(
          `/v2/api/conversations/items/${encodeURIComponent(id)}?extend=transcript`,
        )) as { data: AlloItem };
        return res.data;
      },
      existingIds: async (alloIds) => {
        if (alloIds.length === 0) return new Set();
        const { data, error } = await supabase
          .from("AlloCommunications")
          .select("allo_id")
          .in("allo_id", alloIds);
        if (error) throw new Error(error.message);
        return new Set(data.map((r) => r.allo_id));
      },
      save: async (rows) => {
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
      },
      now: () => new Date().toISOString(),
    };
    return json(await backfillPage(page, deps));
  } catch (e) {
    console.error("[allo-backfill] page", page, e);
    return json({ error: e instanceof Error ? e.message : "Backfill failed." }, 502);
  }
}
