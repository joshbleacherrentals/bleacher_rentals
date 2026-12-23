"use client";

import type { ReactNode } from "react";
import { MousePointerClick, Pause, Play } from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import type { DemoLoop } from "../hooks/useDemoLoop";

/**
 * The gray stage around a release's example. With `hint` the example can be clicked, and the hint says
 * how; without it, it is a picture that moves: nothing in it can be clicked or focused.
 */
export function DemoFrame({
  label,
  loop,
  hint,
  children,
}: {
  /** What it shows, for people who cannot see it. */
  label: string;
  loop?: DemoLoop;
  hint?: string;
  children: ReactNode;
}) {
  const playing = loop?.playing ?? false;
  return (
    <figure
      ref={loop?.ref}
      className="relative overflow-hidden rounded-lg border border-gray-200 bg-gray-50 px-4 pt-4 pb-11 sm:px-8 sm:pt-8"
      aria-label={hint ? label : undefined}
    >
      {hint ? (
        children
      ) : (
        <div role="img" aria-label={label}>
          <div inert className="select-none">
            {children}
          </div>
        </div>
      )}
      <figcaption className="absolute inset-x-3 bottom-2 flex h-7 items-center justify-between text-xs text-gray-500">
        <span className="flex items-center gap-1.5">
          {hint && <MousePointerClick className="size-4 shrink-0" aria-hidden />}
          {hint ?? "Example"}
        </span>
        {loop && (
          <AppTooltip content={playing ? "Pause" : "Play"}>
            <button
              type="button"
              onClick={() => loop.setPlaying(!playing)}
              aria-label={playing ? "Pause the example" : "Play the example"}
              className="flex size-7 cursor-pointer items-center justify-center rounded-full hover:bg-gray-200 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
            >
              {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            </button>
          </AppTooltip>
        )}
      </figcaption>
    </figure>
  );
}
