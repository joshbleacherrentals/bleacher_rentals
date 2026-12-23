/** What ends a name that is cut short. */
export const ELLIPSIS = "...";

/**
 * How many lines of a name fit in an event's stripe.
 *
 * `innerHeight` is the stripe inside the section's margins (`stripeInnerHeight`); the name starts
 * 3 px above the section and the stripe cuts it 1 px short of its edge, so the lines have 2 px more
 * room than `innerHeight`. At least one line is always kept: the first line of a name is shown
 * (partly cut, in the thinnest stripes) rather than nothing.
 */
export function maxLinesThatFit(innerHeight: number, lineHeight: number): number {
  return Math.max(1, Math.floor((innerHeight + 2) / lineHeight));
}

/**
 * The lines of a name that is too tall for its stripe: the first `maxLines` of them, with the last
 * one ending in three dots so the reader can tell that the name goes on.
 *
 * The dots must fit in `maxWidth` (the width the name may use, so they never run under the deposit
 * coin or past the event's edge); the end of the last line is cut back to make room for them. Lines
 * that all fit are returned as they are. `measure` is the width of a piece of text in pixels.
 */
export function truncateLinesWithEllipsis({
  lines,
  maxLines,
  maxWidth,
  measure,
}: {
  lines: readonly string[];
  maxLines: number;
  /** The width a line may take; undefined when there is no limit. */
  maxWidth: number | undefined;
  measure: (text: string) => number;
}): string[] {
  const keep = Math.max(1, maxLines);
  if (lines.length <= keep) return [...lines];

  const visible = lines.slice(0, keep);
  let last = visible[keep - 1].trimEnd();
  if (maxWidth !== undefined) {
    while (last.length > 0 && measure(last + ELLIPSIS) > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
  }
  visible[keep - 1] = last + ELLIPSIS;
  return visible;
}
