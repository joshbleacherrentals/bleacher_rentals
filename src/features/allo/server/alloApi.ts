// Server-only access to the Allô API (https://api.withallo.com). The key stays on the server:
// ALLO_API_KEY, sent as `Authorization: Api-Key <key>`.

const ALLO_BASE_URL = "https://api.withallo.com";

/** Calls Allô and returns its JSON body as is. Throws with Allô's own message when it refuses. */
export async function alloRequest(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<unknown> {
  const key = process.env.ALLO_API_KEY;
  if (!key) throw new Error("ALLO_API_KEY is not set");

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
  if (!res.ok) {
    const message = (body as { error?: { message?: string } } | null)?.error?.message;
    throw new Error(`Allô ${res.status}: ${message ?? res.statusText}`);
  }
  return body;
}
