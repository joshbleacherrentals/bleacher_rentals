"use client";

import { MousePointer2 } from "lucide-react";
import { DemoFrame } from "@/features/changelog/components/DemoFrame";
import { useDemoLoop } from "@/features/changelog/hooks/useDemoLoop";
import { cn } from "@/lib/utils";

const STEPS = [2000, 4500] as const;

/** An event with an alert badge and its tooltip, copied from the Dashboard as it was in 1.53.0. */
export function AlertTooltipDemo() {
  const loop = useDemoLoop(STEPS);
  const pointing = loop.step === 1;
  return (
    <DemoFrame
      loop={loop}
      label="Pointing at the red exclamation mark on an event lists what is wrong with it"
    >
      <div className="relative mx-auto h-44 max-w-sm">
        <div className="relative h-12 rounded border border-gray-300 bg-emerald-200 px-2 py-1 text-sm font-medium text-gray-900">
          Maple Fair
          <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
            !
          </span>
        </div>
        <MousePointer2
          aria-hidden
          className={cn(
            "absolute z-10 size-5 fill-white text-gray-900 transition-all duration-700",
            pointing ? "top-2 right-0" : "top-28 right-24",
          )}
        />
        {pointing && (
          <div className="absolute top-9 right-3 max-w-xs space-y-1.5 rounded bg-gray-900 px-2 py-1 text-xs text-white shadow-lg motion-safe:animate-in motion-safe:fade-in">
            <div>
              <div className="font-semibold">Scheduling Conflict</div>
              <div className="text-gray-300">Double booked with Lakeside Games.</div>
            </div>
            <div>
              <div className="font-semibold">No Transportation</div>
              <div className="text-gray-300">
                Last known location: 12 Yard Road. Event location: 40 Park Street.
              </div>
            </div>
          </div>
        )}
      </div>
    </DemoFrame>
  );
}
