import { NextResponse, type NextRequest } from "next/server";
import { fetchAlloItem, saveAlloCommunications } from "@/features/allo/server/alloStore";
import { handleAlloWebhook, type AlloWebhookPayload } from "@/features/allo/server/handleWebhook";
import { verifyAlloWebhook } from "@/features/allo/server/webhookSignature";
import { createServiceRoleClient } from "@/utils/supabase/server";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

/**
 * Allô's webhook: a call or a text was made or changed, so we copy it into AlloCommunications.
 * Public (src/proxy.ts) because Allô has no Clerk session; it is trusted only when its signature
 * checks out against ALLO_WEBHOOK_SECRET, which Allô shows once when the webhook is created
 * (Settings → Webhooks). What each topic does is in handleWebhook.ts.
 *
 * Answers 2xx for anything we stored or chose to ignore, and 5xx when Allô or the database
 * failed, so Allô retries it later.
 */
export async function POST(req: NextRequest) {
  const body = await req.text();
  const signed = verifyAlloWebhook({
    secret: process.env.ALLO_WEBHOOK_SECRET ?? "",
    body,
    headers: {
      id: req.headers.get("webhook-id"),
      timestamp: req.headers.get("webhook-timestamp"),
      signature: req.headers.get("webhook-signature"),
    },
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  if (!signed) return json({ error: "Invalid signature" }, 401);

  let payload: AlloWebhookPayload;
  try {
    payload = JSON.parse(body) as AlloWebhookPayload;
  } catch {
    return json({ error: "Body is not JSON" }, 400);
  }

  try {
    const supabase = await createServiceRoleClient();
    const result = await handleAlloWebhook(payload, {
      getItem: fetchAlloItem,
      save: (rows) => saveAlloCommunications(supabase, rows),
      now: () => new Date().toISOString(),
    });
    return json(result);
  } catch (e) {
    console.error("[allo-webhook]", payload.topic, e);
    return json({ error: e instanceof Error ? e.message : "Webhook failed." }, 500);
  }
}
