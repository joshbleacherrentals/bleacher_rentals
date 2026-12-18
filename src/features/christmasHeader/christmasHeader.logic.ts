/**
 * Pure rules for the Christmas header: when it shows, and where the snowflakes sit.
 * The numbers are fixed (no Math.random) so the header looks the same on the server and the client.
 */

/** The festive header runs from 20 December to 14 January, both days included (local time). */
export function isChristmasSeason(date: Date): boolean {
  const month = date.getMonth(); // 0 = January
  const day = date.getDate();
  return (month === 11 && day >= 20) || (month === 0 && day <= 14);
}

export type Flake = {
  leftPercent: number;
  /** Resting position, used when animation is switched off. */
  topPx: number;
  sizePx: number;
  blurPx: number;
  opacity: number;
  fallSeconds: number;
  swaySeconds: number;
  /** Negative, so the flakes are spread along the fall from the first frame. */
  delaySeconds: number;
};

export const FLAKE_COUNT = 36;

export function buildFlakes(): Flake[] {
  return Array.from({ length: FLAKE_COUNT }, (_, k) => {
    const sizePx = 2 + (k % 4);
    return {
      leftPercent: ((k * 37) % 96) + 2,
      topPx: 4 + ((k * 17) % 56),
      sizePx,
      blurPx: sizePx >= 5 ? 0.6 : 0,
      opacity: sizePx >= 4 ? 0.9 : 0.6,
      fallSeconds: 12 - sizePx * 1.5 + (k % 3),
      swaySeconds: 2.5 + (k % 4) * 0.6,
      delaySeconds: -(k * 0.9),
    };
  });
}
