import type { SupabaseClient } from "@supabase/supabase-js";

// The person an email goes out as, when a human presses the button (not an automatic email).
export type EmailSender = { name: string; email: string | null };

/**
 * The signed-in person as an email sender, read from `Users` by their Clerk id. Server-only
 * (service-role client). Returns `undefined` when they cannot be found or have no name and no
 * email, so the caller keeps the account manager as the sender instead of sending a blank From.
 */
export async function senderForClerkUser(
  supabaseAdmin: SupabaseClient<any>,
  clerkUserId: string,
): Promise<EmailSender | undefined> {
  const { data, error } = await supabaseAdmin
    .from("Users")
    .select("first_name, last_name, email")
    .eq("clerk_user_id", clerkUserId)
    .maybeSingle();
  if (error || !data) return undefined;

  const name = `${data.first_name ?? ""} ${data.last_name ?? ""}`.trim();
  const email = data.email?.trim() || null;
  if (!name && !email) return undefined;
  return { name, email };
}
