import { auth } from "@clerk/nextjs/server";
import { resolveUserAccessForRequest } from "./resolveUserAccessForRequest";

/**
 * Server-side guard for admin-only API routes: signed in, account active, and an administrator
 * (`is_admin = true` in the Users table). A deactivated administrator is refused.
 *
 * Roles are read with the anon-key client and the Clerk JWT, so the query goes through RLS; users
 * can always read their own row.
 *
 * Returns the clerk userId on success, or throws a `Response` (401 / 403)
 * that the caller can return directly from an API route.
 *
 * Usage in a route handler:
 * ```ts
 * const userId = await requireAdmin();   // throws Response on failure
 * ```
 */
export async function requireAdmin(): Promise<string> {
  const { userId } = await auth();

  if (!userId) {
    throw new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const access = await resolveUserAccessForRequest(userId);

  if (access.status !== "active" || !access.roles.includes("admin")) {
    throw new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  return userId;
}
