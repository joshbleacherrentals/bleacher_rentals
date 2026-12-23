"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Plays an example in a loop: `step` goes through `durations` (milliseconds) and starts again. It waits
 * while the example is off screen. It starts on the LAST step, so that step must show the whole story:
 * it is what someone sees who asked their computer for less motion, and before the page is ready.
 */
export function useDemoLoop(durations: readonly number[]) {
  const ref = useRef<HTMLElement>(null);
  const [step, setStep] = useState(durations.length - 1);
  const [playing, setPlaying] = useState(true);
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
    if (!ref.current) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), {
      threshold: 0.4,
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !onScreen) return;
    const timer = setTimeout(() => setStep((step + 1) % durations.length), durations[step]);
    return () => clearTimeout(timer);
  }, [step, playing, onScreen, durations]);

  return { ref, step, setStep, playing, setPlaying };
}

export type DemoLoop = ReturnType<typeof useDemoLoop>;
