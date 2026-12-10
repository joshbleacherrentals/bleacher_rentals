import type { SupabaseClient } from "@supabase/supabase-js";
import { nextBackfillTargets } from "./detailsBackfill";
import {
  fillEmailDetails,
  supabaseDetailsStore,
  type DetailsTarget,
  type FillResult,
} from "./emailDetails";

// The nightly job's second half (see /api/cron/contact-history): saves the bodies still missing,
// newest first, until its time is up. A contact's pull saves only the bodies it has time for, so
// one with many emails leaves some; this catches them, a few thousand a night, without anyone
// running the Email Bodies Backfill page. Opening an email still saves its body at once.

export type MissingBodiesResult = {
  saved: number;
  gone: number;
  failed: number;
  batches: number;
};

/**
 * Takes the next `batch` emails without a body and saves them, again and again, until none are
 * left or `stopAt` (by `clock`) has passed. An email that fails is skipped for the rest of the run,
 * so one Gmail keeps refusing cannot stall the others; it is tried again the next night.
 */
export async function fillMissingBodiesUntil(params: {
  stopAt: number;
  batch: number;
  clock: () => number;
  next: (limit: number, skip: readonly string[]) => Promise<DetailsTarget[]>;
  fill: (targets: DetailsTarget[], stopAt: number) => Promise<FillResult>;
}): Promise<MissingBodiesResult> {
  const result: MissingBodiesResult = { saved: 0, gone: 0, failed: 0, batches: 0 };
  const skip: string[] = [];
  while (params.clock() < params.stopAt) {
    const targets = await params.next(params.batch, skip);
    if (targets.length === 0) break;
    const filled = await params.fill(targets, params.stopAt);
    result.batches++;
    result.saved += filled.saved;
    result.gone += filled.gone;
    result.failed += filled.failed.length;
    skip.push(...filled.failed.map((failure) => failure.id));
    if (filled.notStarted > 0) break; // out of time
  }
  return result;
}

/** The same, against the real database and Gmail. */
export function fillMissingBodies(
  admin: SupabaseClient<any>,
  stopAt: number,
): Promise<MissingBodiesResult> {
  const store = supabaseDetailsStore(admin);
  return fillMissingBodiesUntil({
    stopAt,
    batch: 60,
    clock: Date.now,
    next: async (limit, skip) => (await nextBackfillTargets(admin, limit, skip)).targets,
    fill: (targets, until) => fillEmailDetails({ targets, store, concurrency: 6, stopAt: until }),
  });
}
