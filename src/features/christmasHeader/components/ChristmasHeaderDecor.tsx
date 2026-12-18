import { buildFlakes } from "../christmasHeader.logic";

// Built once at module load: the numbers are fixed, so nothing here changes between renders.
const FLAKES = buildFlakes();

/**
 * Everything festive that lives on the header itself: a snow drift lying on the bottom edge, falling
 * flakes and the greeting. It is purely
 * decorative: no pointer events, hidden from screen readers. The parent `<header>` must be
 * `relative`.
 */
export function ChristmasHeaderDecor() {
  return (
    <>
      {/* Falling snow, clipped to the header. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {FLAKES.map((flake, i) => (
          <div
            key={i}
            className="animate-christmas-fall absolute"
            style={{
              left: `${flake.leftPercent}%`,
              top: flake.topPx,
              opacity: flake.opacity,
              animationDuration: `${flake.fallSeconds}s`,
              animationDelay: `${flake.delaySeconds}s`,
            }}
          >
            <div
              className="animate-christmas-sway rounded-full bg-white"
              style={{
                width: flake.sizePx,
                height: flake.sizePx,
                filter: flake.blurPx ? `blur(${flake.blurPx}px)` : undefined,
                animationDuration: `${flake.swaySeconds}s`,
                animationDelay: `${flake.delaySeconds}s`,
              }}
            />
          </div>
        ))}
      </div>

      {/* Snow drift lying on the bottom edge (the top-edge shape turned 180°), thicker at the corners. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 18"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 left-0 h-[8px] w-full rotate-180 drop-shadow-[0_1px_1px_rgba(5,20,40,0.35)]"
      >
        <path
          d="M0 0 V15 C40 19 70 10 110 12 S180 17 230 10 S300 6 360 9 S440 4 520 5 S640 3 720 4 S840 3 920 4 S1040 4 1120 5 S1200 8 1260 9 S1340 17 1390 13 S1430 16 1440 14 V0 Z"
          fill="#f2f8ff"
        />
      </svg>

      {/* Greeting, centred. Hidden when the window is too narrow to leave it room. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-3 whitespace-nowrap xl:flex"
      >
        <Sparkle />
        <span className="font-serif text-xl italic text-[#f3d68b]">Merry Christmas</span>
        <Sparkle />
      </div>
    </>
  );
}

function Sparkle() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14">
      <path
        d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z"
        fill="#f3d68b"
      />
    </svg>
  );
}
