/**
 * Which section is being read, from where each one starts in the scrolled content.
 *
 * It is the last one that starts above a reading line a quarter down the window. Over the last
 * windowful the line slides to the bottom, so that short sections at the end get their turn even
 * though they can never reach the top.
 */
export function currentSection(
  starts: number[],
  {
    scrollTop,
    height,
    contentHeight,
  }: { scrollTop: number; height: number; contentHeight: number },
): number {
  const max = contentHeight - height;
  if (max <= 0) return 0;
  const range = Math.min(height, max);
  const nearEnd = 1 - Math.min(Math.max(max - scrollTop, 0), range) / range;
  const line = scrollTop + height * (0.25 + 0.75 * nearEnd);
  return Math.max(
    0,
    starts.findLastIndex((start) => start <= line),
  );
}
