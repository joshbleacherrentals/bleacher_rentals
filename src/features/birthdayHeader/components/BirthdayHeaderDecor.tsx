import Image from "next/image";
import { BIRTHDAY_PERSON, buildConfetti } from "../birthdayHeader.logic";

// Built once at module load: the numbers are fixed, so nothing here changes between renders.
const CONFETTI = buildConfetti();

/**
 * The birthday greeting on the header: falling confetti, and in the middle a round photo with
 * "Happy Birthday, Mike!" between two balloons. Purely decorative: no pointer events, hidden
 * from screen readers. The parent `<header>` must be `relative`.
 */
export function BirthdayHeaderDecor() {
  return (
    <>
      {/* Falling confetti, clipped to the header. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {CONFETTI.map((piece, i) => (
          <div
            key={i}
            className="animate-birthday-fall absolute"
            style={{
              left: `${piece.leftPercent}%`,
              top: piece.topPx,
              animationDuration: `${piece.fallSeconds}s`,
              animationDelay: `${piece.delaySeconds}s`,
            }}
          >
            <div
              className="animate-birthday-spin"
              style={{
                width: piece.widthPx,
                height: piece.heightPx,
                background: piece.color,
                borderRadius: piece.round ? "50%" : 1,
                animationDuration: `${piece.spinSeconds}s`,
                animationDelay: `${piece.delaySeconds}s`,
              }}
            />
          </div>
        ))}
      </div>

      {/* Greeting, centred. Hidden when the window is too narrow to leave it room. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-3 whitespace-nowrap xl:flex"
      >
        <Balloon color="#ff4d6d" />
        {/* The ring is the circle of the photo; the photo itself is a little taller, so the party
            hat's tip and bow stick out above the ring. */}
        <div className="relative h-[38px] w-[38px] shrink-0 rounded-full ring-2 ring-[#f3d68b]">
          <Image
            src="/birthday/mike-party-hat.png"
            alt=""
            width={40}
            height={41}
            className="absolute -left-[1px] -top-[3px] max-w-none"
          />
        </div>
        <span className="font-serif text-xl italic text-[#f3d68b]">
          Happy Birthday, {BIRTHDAY_PERSON}!
        </span>
        <Balloon color="#3d9bff" />
      </div>
    </>
  );
}

function Balloon({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 16 26" width="14" height="22" className="animate-birthday-float">
      <ellipse cx="8" cy="8.5" rx="6.5" ry="8" fill={color} />
      <ellipse cx="5.6" cy="5.6" rx="1.6" ry="2.4" fill="#fff" opacity="0.45" />
      <path d="M8 16.5 L6.6 19 H9.4 Z" fill={color} />
      <path d="M8 19 C6 21 10 22.5 8 25" fill="none" stroke="#c9d6e6" strokeWidth="0.8" />
    </svg>
  );
}
