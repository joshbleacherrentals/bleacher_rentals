"use client";

import { useLayoutEffect, type RefObject } from "react";

/** The height that takes an element starting at `top` to the bottom of the window, less the gap. */
export function restOfScreenHeight(
  windowHeight: number,
  top: number,
  bottomGapPx: number,
  minPx: number,
): number {
  return Math.max(minPx, Math.floor(windowHeight - top - bottomGapPx));
}

/**
 * Sizes an element to reach from where it starts down to the bottom of the window, less
 * `bottomGapPx` for the padding below it, so a box with its own scroll (a message thread) fills the
 * screen without making the page scroll too. Follows window resizes; never shorter than `minPx`.
 */
export function useFillRestOfScreen(
  ref: RefObject<HTMLElement | null>,
  {
    bottomGapPx,
    minPx = 240,
    enabled = true,
  }: { bottomGapPx: number; minPx?: number; enabled?: boolean },
) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const fit = () => {
      const top = el.getBoundingClientRect().top;
      el.style.height = `${restOfScreenHeight(window.innerHeight, top, bottomGapPx, minPx)}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [ref, bottomGapPx, minPx, enabled]);
}
