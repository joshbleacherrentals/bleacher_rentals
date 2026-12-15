import { auth } from "@clerk/nextjs/server";
import { resolveUserAccessForRequest } from "./resolveUserAccessForRequest";

/**
 * Server guard for the internal debugging addresses only a developer may open: signed in, account
 * active, and an active developer role. An administrator without the developer role is refused.
 *
 * Returns the clerk userId on success, or throws a `Response` (401 / 403) that the caller can
 * return directly from an API route.
 */
export async function requireDeveloper(): Promise<string> {
  const { userId } = await auth();

  if (!userId) {
    throw new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const access = await resolveUserAccessForRequest(userId);

  if (access.status !== "active" || !access.roles.includes("developer")) {
    throw new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  return userId;
}
