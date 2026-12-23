"use client";

import { useState } from "react";
import { convertedHeicLink, convertHeicLink } from "@/lib/files/heic";

type Attempt = { url: string; src: string | null; failed: boolean };

/**
 * What to give an `<img>` for `url`: the link itself, or, once the browser has failed to show it and
 * it turns out to be an iPhone's HEIC, a JPEG made from it. `converting` while that is being made.
 */
export function useShownImage(url: string | null | undefined): {
  src: string | null;
  converting: boolean;
  failed: boolean;
  onError: () => void;
} {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  if (!url) return { src: null, converting: false, failed: false, onError: () => {} };

  const current = attempt?.url === url ? attempt : null;
  const src = current ? current.src : (convertedHeicLink(url) ?? url);

  const onError = () => {
    // The JPEG itself does not show: nothing more to try.
    if (src !== url) {
      setAttempt({ url, src: null, failed: true });
      return;
    }
    setAttempt({ url, src: null, failed: false });
    const settle = (jpeg: string | null) =>
      setAttempt((a) => (a?.url === url ? { url, src: jpeg, failed: jpeg === null } : a));
    convertHeicLink(url).then(settle, () => settle(null));
  };

  const failed = current?.failed ?? false;
  return { src: failed ? null : src, converting: !failed && src === null, failed, onError };
}
