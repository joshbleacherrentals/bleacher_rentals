/**
 * Pure rules for the birthday greeting in the header: when it shows, and where the confetti sits.
 * The numbers are fixed (no Math.random) so the header looks the same on the server and the client.
 */

export const BIRTHDAY_PERSON = "Mike";

/** Mike's birthday is 19 December; the greeting shows that day and the day before (local time). */
export function isBirthdayGreetingDay(date: Date): boolean {
  const day = date.getDate();
  return date.getMonth() === 11 && (day === 18 || day === 19);
}

const CONFETTI_COLORS = ["#ff4d6d", "#ffc83d", "#3d9bff", "#2fd45f", "#c77dff", "#ffffff"] as const;

export type Confetti = {
  leftPercent: number;
  /** Resting position, used when animation is switched off. */
  topPx: number;
  widthPx: number;
  heightPx: number;
  round: boolean;
  color: string;
  fallSeconds: number;
  spinSeconds: number;
  /** Negative, so the pieces are spread along the fall from the first frame. */
  delaySeconds: number;
};

export const CONFETTI_COUNT = 40;

export function buildConfetti(): Confetti[] {
  return Array.from({ length: CONFETTI_COUNT }, (_, k) => {
    const round = k % 5 === 0;
    return {
      leftPercent: ((k * 29) % 97) + 1,
      topPx: 4 + ((k * 19) % 52),
      widthPx: round ? 4 : 3 + (k % 3),
      heightPx: round ? 4 : 6 + (k % 3) * 2,
      round,
      color: CONFETTI_COLORS[k % CONFETTI_COLORS.length],
      fallSeconds: 6 + (k % 5) * 1.2,
      spinSeconds: 1.6 + (k % 4) * 0.5,
      delaySeconds: -(k * 0.7),
    };
  });
}
