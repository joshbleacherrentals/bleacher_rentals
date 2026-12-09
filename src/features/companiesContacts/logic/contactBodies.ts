// After "Pull from Gmail", the server saves the pulled emails' bodies, a call at a time: each call
// stops before its time limit and says how many are left, and the next picks up from there.

/** What one call to /api/gmail/contact-bodies answers. */
export type ContactBodiesCall = {
  saved: number;
  gone: number;
  failed: { id: string; error: string }[];
  notStarted: number;
  remaining: number;
};

/** Enough calls for thousands of emails; a stuck run ends well before. */
const MAX_CALLS = 30;

/**
 * Calls `call` until no body is left, or a call gets nothing done (only failures, which it skips
 * from then on). Returns how many are still without a body: they get it when opened. `onProgress`
 * hears the count left after each call. A call that throws ends the run and the error is passed on.
 */
export async function saveBodiesUntilDone(input: {
  call: (skip: string[]) => Promise<ContactBodiesCall>;
  onProgress?: (left: number) => void;
}): Promise<{ left: number }> {
  const skip: string[] = [];
  let left = 0;
  for (let i = 0; i < MAX_CALLS; i++) {
    const result = await input.call(skip);
    skip.push(...result.failed.map((f) => f.id));
    left = result.remaining;
    input.onProgress?.(left);
    if (left === 0) break;
    // Nothing saved and nothing cut short: what is left is failing, or not uploaded yet.
    if (result.saved + result.gone === 0 && result.notStarted === 0) break;
  }
  return { left };
}
