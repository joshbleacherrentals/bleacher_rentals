import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { DateTime } from "luxon";

/**
 * A work tracker in a driver's week that already has a QuickBooks bill, for the lock of
 * docs/specs/work-tracker-billed-week-lock.md. The service role writes it, so the guards do not
 * stop the seeding or the cleanup.
 */
function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY for e2e seeding");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export type SeededBilledWeek = {
  weekStart: string;
  driverUserUuid: string;
  note: string;
  cleanup: () => Promise<void>;
};

export async function seedWorkTrackerInBilledWeek(): Promise<SeededBilledWeek> {
  const supabase = adminClient();
  const note = `e2e-billed-${randomUUID()}`;

  const driverEmail = process.env.E2E_DRIVER_EMAIL;
  if (!driverEmail) throw new Error("Missing E2E_DRIVER_EMAIL for e2e seeding");

  const { data: user, error: userError } = await supabase
    .from("Users")
    .select("id")
    .eq("email", driverEmail)
    .single();
  if (userError || !user)
    throw new Error(`fixture driver user lookup failed: ${userError?.message}`);

  const { data: driver, error: driverError } = await supabase
    .from("Drivers")
    .select("id")
    .eq("user_uuid", user.id)
    .single();
  if (driverError || !driver)
    throw new Error(`fixture driver lookup failed: ${driverError?.message}`);

  // A week of its own: the group is unique per driver and week, so fixtures must not share one.
  const weekStartDt = DateTime.now()
    .startOf("week")
    .plus({ weeks: 600 + Math.floor(Math.random() * 400) });
  const weekStart = weekStartDt.toISODate()!;

  const { data: workTracker, error: wtError } = await supabase
    .from("WorkTrackers")
    .insert({
      driver_uuid: driver.id,
      date: weekStartDt.plus({ days: 2 }).toISODate()!,
      status: "draft",
      notes: note,
    })
    .select("id")
    .single();
  if (wtError || !workTracker)
    throw new Error(`fixture work tracker seed failed: ${wtError?.message}`);

  // The tracker's insert made the week's group; the bill is what locks it.
  const { error: billError } = await supabase
    .from("WorkTrackerGroups")
    .update({ qbo_bill_id: `E2E-${randomUUID().slice(0, 8)}`, status: "qbo_bill_created" })
    .eq("driver_uuid", driver.id)
    .eq("week_start", weekStart);
  if (billError) throw new Error(`fixture bill seed failed: ${billError.message}`);

  return {
    weekStart,
    driverUserUuid: user.id,
    note,
    cleanup: async () => {
      await supabase
        .from("WorkTrackerLockedEdits")
        .delete()
        .eq("work_tracker_uuid", workTracker.id);
      await supabase.from("WorkTrackers").delete().eq("id", workTracker.id);
      await supabase
        .from("WorkTrackerGroups")
        .delete()
        .eq("driver_uuid", driver.id)
        .eq("week_start", weekStart);
    },
  };
}
