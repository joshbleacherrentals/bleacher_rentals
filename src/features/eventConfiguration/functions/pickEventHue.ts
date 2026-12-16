import { db } from "@/components/providers/SystemProvider";
import { expect, typedGetAll } from "@/lib/powersync/typedQuery";
import {
  calculateBestHue,
  FORBIDDEN_HUE_MAX,
  FORBIDDEN_HUE_MIN,
} from "@/features/dashboard/functions";

/**
 * The dashboard colour every event is given when it is created.
 *
 * An event with no `hsl_hue` is drawn solid grey once it is booked (EventBody falls back to
 * 0x808080), and nothing else ever set one: the event form picked a hue on open but only showed
 * it. So a hue is saved with the row, and an event with no dates yet still gets one.
 */
export async function pickHueForNewEvent(input: {
  eventStart: string;
  eventEnd: string;
}): Promise<number> {
  if (!input.eventStart || !input.eventEnd) return fallbackHue();

  const events = await typedGetAll(
    db.selectFrom("Events").select(["event_start", "event_end", "hsl_hue"]).compile(),
    expect<{ event_start: string | null; event_end: string | null; hsl_hue: number | null }>(),
  );
  return calculateBestHue(input, events) ?? fallbackHue();
}

/** True when the dashboard may use this hue (40–70 clashes with the yellow setup blocks). */
export function isAllowedHue(hue: number): boolean {
  return hue < FORBIDDEN_HUE_MIN || hue > FORBIDDEN_HUE_MAX;
}

/** A random allowed hue, for an event with no dates to compare against its neighbours'. */
export function fallbackHue(random: () => number = Math.random): number {
  const forbiddenCount = FORBIDDEN_HUE_MAX - FORBIDDEN_HUE_MIN + 1;
  const n = Math.floor(random() * (360 - forbiddenCount));
  return n < FORBIDDEN_HUE_MIN ? n : n + forbiddenCount;
}
