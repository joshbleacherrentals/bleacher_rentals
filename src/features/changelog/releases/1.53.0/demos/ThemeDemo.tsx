"use client";

import { Contrast, Moon, Sun } from "lucide-react";
import { DemoFrame } from "@/features/changelog/components/DemoFrame";
import { useDemoLoop } from "@/features/changelog/hooks/useDemoLoop";
import { cn } from "@/lib/utils";

const STEPS = [2000, 2000, 3500] as const;
const OPTIONS = [
  { label: "System", icon: Contrast },
  { label: "Light", icon: Sun },
  { label: "Dark", icon: Moon },
];
const ROWS = ["Maple Fair", "Lakeside Games", "Harbour Run"];

/** The Appearance switch, copied from the sidebar as it was in 1.53.0, over a small page. */
export function ThemeDemo() {
  const loop = useDemoLoop(STEPS);
  const { step, setStep, setPlaying } = loop;
  const dark = step === 2;
  return (
    <DemoFrame
      loop={loop}
      hint="Click System, Light or Dark"
      label="The Appearance switch changing a page between light and dark"
    >
      {/* data-theme-keep: the example shows both themes, whichever one the reader uses. */}
      <div data-theme-keep className="mx-auto max-w-sm">
        <div
          className={cn(
            "rounded-lg border p-3 text-sm shadow-sm transition-colors",
            dark
              ? "border-neutral-700 bg-neutral-900 text-neutral-100"
              : "border-gray-200 bg-white text-gray-900",
          )}
        >
          <div className="mb-2 font-semibold">Quotes & Bookings</div>
          {ROWS.map((row) => (
            <div
              key={row}
              className={cn("border-t py-2", dark ? "border-neutral-700" : "border-gray-200")}
            >
              {row}
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-col items-center gap-2">
          <span className="text-xs font-semibold tracking-wider text-gray-400 uppercase">
            Appearance
          </span>
          <div className="relative flex rounded-full border border-gray-300 bg-gray-200 p-1">
            <span
              aria-hidden
              className="absolute top-1 left-1 h-8 w-12 rounded-full bg-white shadow-sm transition-transform"
              style={{ transform: `translateX(${step * 100}%)` }}
            />
            {OPTIONS.map(({ label, icon: Icon }, index) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                aria-pressed={step === index}
                onClick={() => {
                  setPlaying(false);
                  setStep(index);
                }}
                className={cn(
                  "relative flex h-8 w-12 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none",
                  step === index ? "text-darkBlue" : "text-gray-500 hover:text-gray-700",
                )}
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </DemoFrame>
  );
}
