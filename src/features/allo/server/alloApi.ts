// Server-only access to the Allô API (https://api.withallo.com). The key stays on the server:
// ALLO_API_KEY, sent as `Authorization: Api-Key <key>`.

const ALLO_BASE_URL = "https://api.withallo.com";

/**
 * Allô allows 20 requests a second per key, shared by the webhook and the Backfill, and answers
 * 429 past it ("Resets in 1s"). A 429 is waited out and tried again this many times.
 */
export const ALLO_RATE_LIMIT_RETRIES = 3;
/** How long to wait after a 429 when Allô sends no Retry-After. */
const RATE_LIMIT_WAIT_MS = 1000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Calls Allô and returns its JSON body as is. Throws with Allô's own message when it refuses. */
export async function alloRequest(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
  sleep: (ms: number) => Promise<void> = wait,
): Promise<unknown> {
  const key = process.env.ALLO_API_KEY;
  if (!key) throw new Error("ALLO_API_KEY is not set");

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${ALLO_BASE_URL}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Api-Key ${key}`,
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const body: unknown = await res.json().catch(() => null);
    if (res.status === 429 && attempt < ALLO_RATE_LIMIT_RETRIES) {
      await sleep(retryAfterMs(res.headers.get("retry-after")));
      continue;
    }
    if (!res.ok) {
      const message = (body as { error?: { message?: string } } | null)?.error?.message;
      throw new Error(`Allô ${res.status}: ${message ?? res.statusText}`);
    }
    return body;
  }
}

/** Retry-After in whole seconds, capped at 5 so a page stays within Vercel's 10 seconds. */
function retryAfterMs(header: string | null): number {
  const seconds = Number(header);
  if (!header || !Number.isFinite(seconds) || seconds <= 0) return RATE_LIMIT_WAIT_MS;
  return Math.min(seconds, 5) * 1000;
}
