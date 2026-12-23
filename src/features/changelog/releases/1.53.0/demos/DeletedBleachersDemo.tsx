"use client";

import { Check } from "lucide-react";
import { DemoFrame } from "@/features/changelog/components/DemoFrame";
import { useDemoLoop } from "@/features/changelog/hooks/useDemoLoop";
import { cn } from "@/lib/utils";

const STEPS = [2500, 4500] as const;

/** The Dashboard option and a deleted bleacher's row, copied as they were in 1.53.0. */
export function DeletedBleachersDemo() {
  const loop = useDemoLoop(STEPS);
  const on = loop.step === 1;
  return (
    <DemoFrame
      loop={loop}
      label="Turning on Show deleted bleachers adds a greyed, read-only row marked Deleted"
    >
      <div className="mx-auto h-52 max-w-sm text-gray-900">
        <div className="ml-auto w-60 rounded-md border border-gray-200 bg-white p-1 text-sm shadow-md">
          <div className="flex items-center gap-2 rounded bg-gray-100 px-2 py-1.5">
            <span className="flex size-4 items-center justify-center">
              {on && <Check className="size-4" />}
            </span>
            Show deleted bleachers
          </div>
        </div>
        <div className="mt-3 overflow-hidden rounded border border-gray-300 text-[11px]">
          <Row number="101" note="East" />
          {on && <Row number="102" note="Deleted" deleted />}
          <Row number="103" note="East" />
        </div>
      </div>
    </DemoFrame>
  );
}

function Row({
  number,
  note,
  deleted = false,
}: {
  number: string;
  note: string;
  deleted?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex h-12 border-b border-gray-200 last:border-b-0 motion-safe:animate-in motion-safe:fade-in",
        deleted ? "bg-gray-200" : "bg-white",
      )}
    >
      <div className="w-24 border-r border-gray-300 px-1 py-0.5 leading-tight">
        <div className="text-sm font-bold">{number}</div>
        <div className="text-gray-500">10row 150seats</div>
        <div className={deleted ? "font-semibold text-red-700" : "text-gray-500"}>{note}</div>
      </div>
      <div className="flex flex-1 items-center px-1">
        <div
          className={cn(
            "h-7 w-2/3 rounded px-2 leading-7",
            deleted ? "bg-emerald-100 text-gray-500" : "bg-emerald-200",
          )}
        >
          {deleted ? "Harbour Run" : "Maple Fair"}
        </div>
      </div>
    </div>
  );
}
