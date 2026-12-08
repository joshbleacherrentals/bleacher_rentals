import { createHmac, timingSafeEqual } from "node:crypto";

// Checks that a webhook request really comes from Allô
// (https://www.withallo.com/docs/webhooks/verifying-signatures). Allô signs
// `{webhook-id}.{webhook-timestamp}.{raw body}` with HMAC-SHA256, keyed by the base64 part of the
// `whsec_` secret it shows once when the webhook is created (ALLO_WEBHOOK_SECRET), and sends the
// result as space-separated `v1,<base64>` values: more than one while a secret is being rotated.

/** How far the timestamp may be from our clock, in seconds. Older requests could be replays. */
export const ALLO_WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

export function verifyAlloWebhook(input: {
  secret: string;
  /** The body exactly as received, before any JSON parsing. */
  body: string;
  headers: { id: string | null; timestamp: string | null; signature: string | null };
  nowSeconds: number;
}): boolean {
  const { secret, body, headers, nowSeconds } = input;
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;

  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSeconds - ts) > ALLO_WEBHOOK_TOLERANCE_SECONDS) {
    return false;
  }

  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();

  return signature.split(" ").some((part) => {
    const [version, value] = part.split(",", 2);
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
