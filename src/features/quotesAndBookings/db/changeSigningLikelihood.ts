import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";
import { SIGNING_LIKELIHOOD_ERROR, isSigningLikelihood } from "../utils/signingLikelihood";

/**
 * Sets the signing likelihood of a quote from the quote page, or clears it (`to` null). Written
 * through the local database like any other edit, so the page follows by itself and it works
 * offline; the upload sends the one column. Nothing is written to the Log (docs/specs/
 * signing-likelihood.md, D10), and Supabase is not called.
 *
 * Choosing the value the quote already has writes nothing and returns false. A value the database
 * would refuse (anything but null or a whole number 0 to 100) throws before anything is written.
 */
export async function changeSigningLikelihood(params: {
  eventId: string;
  from: number | null;
  to: number | null;
}): Promise<boolean> {
  const { eventId, from, to } = params;
  if (to !== null && !isSigningLikelihood(to)) throw new Error(SIGNING_LIKELIHOOD_ERROR);
  if (from === to) return false;

  await typedExecute(
    db.updateTable("Events").set({ signing_likelihood: to }).where("id", "=", eventId).compile(),
  );
  return true;
}
