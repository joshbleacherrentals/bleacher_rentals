import type { SupabaseClient } from "@supabase/supabase-js";

/** A sales office whose active template can be used for an email. */
export type TemplateOffice = { id: string; name: string };

/** Listed right after the account manager's default office. */
export const MAIN_OFFICE_NAME = "Bleacher Rentals";

/**
 * The order of the "Template from" list; the first one is preselected: the account manager's
 * default office, then the main office, then by name.
 */
export function orderTemplateOffices(
  offices: readonly TemplateOffice[],
  defaultOfficeId: string | null,
): TemplateOffice[] {
  const rank = (o: TemplateOffice) =>
    o.id === defaultOfficeId ? 0 : o.name.trim() === MAIN_OFFICE_NAME ? 1 : 2;
  return [...offices].sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );
}

/**
 * The offices that have an active template for `trigger`, in the order they are offered. Used when
 * a quote has no sales office of its own to take the template from. `ownerUserUuid` is the quote's
 * account manager. Throws when the offices or templates cannot be read.
 */
export async function fetchTemplateOffices(
  supabaseAdmin: SupabaseClient<any>,
  trigger: string,
  ownerUserUuid: string | null,
): Promise<TemplateOffice[]> {
  const [offices, bindings, owner] = await Promise.all([
    supabaseAdmin.from("SalesOffices").select("id, name").eq("deleted", false),
    supabaseAdmin
      .from("EmailTriggerBindings")
      .select("id, sales_office_uuid")
      .eq("trigger", trigger),
    ownerUserUuid
      ? supabaseAdmin
          .from("AccountManagers")
          .select("default_sales_office_uuid")
          .eq("user_uuid", ownerUserUuid)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (offices.error) throw offices.error;
  if (bindings.error) throw bindings.error;

  const bindingRows = (bindings.data ?? []) as { id: string; sales_office_uuid: string }[];
  const templates = await supabaseAdmin
    .from("EmailTemplates")
    .select("trigger_uuid")
    .in(
      "trigger_uuid",
      bindingRows.map((b) => b.id),
    )
    .eq("is_active", true)
    .is("deleted_at", null);
  if (templates.error) throw templates.error;

  const active = new Set((templates.data ?? []).map((t) => t.trigger_uuid));
  const withTemplate = new Set(
    bindingRows.filter((b) => active.has(b.id)).map((b) => b.sales_office_uuid),
  );
  return orderTemplateOffices(
    ((offices.data ?? []) as TemplateOffice[]).filter((o) => withTemplate.has(o.id)),
    // The default only decides the order, so failing to read it is not worth refusing the email.
    owner.data?.default_sales_office_uuid ?? null,
  );
}
