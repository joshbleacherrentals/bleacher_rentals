import type { CSSProperties } from "react";

/** A small Santa hat. Position and tilt come from the caller's `className` / `style`. */
export function SantaHat({
  width,
  className,
  style,
}: {
  width: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 34"
      width={width}
      height={(width * 34) / 40}
      className={`pointer-events-none absolute ${className ?? ""}`}
      style={style}
    >
      <path
        d="M4 28 C4 14 14 4 26 5 C32 5.5 35 9 35 14 C30 11 24 13 22 20 L21 28 Z"
        fill="#d62839"
      />
      <rect x="1" y="24" width="25" height="7" rx="3.5" fill="#fff" />
      <circle cx="35" cy="14" r="3.8" fill="#fff" />
    </svg>
  );
}
