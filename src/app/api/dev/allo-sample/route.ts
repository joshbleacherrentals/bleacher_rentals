import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { alloRequest } from "@/features/allo/server/alloApi";
import { alloSearchBody, parseAlloSampleRequest } from "@/features/allo/logic/sampleRequest";
import { resolveUserAccessForRequest } from "@/features/userAccess/logic/resolveUserAccessForRequest";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

/**
 * Dev Tools → Allô Sample: the newest few calls or texts from Allô, exactly as Allô returns them,
 * to see the data before we store it. Searches every line, then fetches each item on its own with
 * its transcript. Developers only, and 404 on a deployed build (the key is only in .env.local).
 */
export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production") return json({ error: "Not found" }, 404);

  const { userId } = await auth();
  if (!userId) return json({ error: "Unauthorized" }, 401);
  const access = await resolveUserAccessForRequest(userId);
  if (access.status !== "active" || !access.roles.includes("developer")) {
    return json({ error: "Forbidden" }, 403);
  }

  const request = parseAlloSampleRequest(req.nextUrl.searchParams);
  if (typeof request === "string") return json({ error: request }, 400);

  try {
    const search = await alloRequest("/v2/api/conversations/items/search", {
      method: "POST",
      body: alloSearchBody(request),
    });
    const ids = ((search as { data?: { id?: string }[] }).data ?? [])
      .map((item) => item.id)
      .filter((id): id is string => typeof id === "string");
    const items = await Promise.all(
      ids.map((id) =>
        alloRequest(`/v2/api/conversations/items/${encodeURIComponent(id)}?extend=transcript`),
      ),
    );
    return json({ search, items });
  } catch (e) {
    console.error("[allo-sample]", e);
    return json({ error: e instanceof Error ? e.message : "Allô request failed." }, 502);
  }
}
