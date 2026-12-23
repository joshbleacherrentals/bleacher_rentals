"use client";

import { AlertTriangle, Lock, LockOpen } from "lucide-react";
import { DemoFrame } from "@/features/changelog/components/DemoFrame";
import { useDemoLoop } from "@/features/changelog/hooks/useDemoLoop";
import { cn } from "@/lib/utils";

const STEPS = [2800, 2800, 4500] as const;
const REASON = "The pay on this trip was entered wrong";

/** The lock bar and unlock window of a work tracker, copied as they were in 1.53.0. */
export function BilledLockDemo() {
  const loop = useDemoLoop(STEPS);
  const { step } = loop;
  const asking = step === 1;
  const unlocked = step === 2;
  return (
    <DemoFrame
      loop={loop}
      label="A locked work tracker: an admin unlocks it with a reason, changes the pay, and the week shows Bill needs update"
    >
      <div className="relative mx-auto h-64 max-w-md text-gray-900">
        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold">Work Tracker</span>
            {unlocked && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 motion-safe:animate-in motion-safe:fade-in">
                <AlertTriangle className="size-3.5" />
                Bill needs update
              </span>
            )}
          </div>

          {unlocked ? (
            <div className="mb-2 flex items-start gap-2 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <LockOpen className="mt-0.5 size-4 shrink-0" />
              <span>Unlocked by you for one Save. Reason: {REASON}</span>
            </div>
          ) : (
            <div className="mb-2 flex items-center gap-2 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-sm text-yellow-800">
              <Lock className="size-4 shrink-0" />
              <span className="flex-1">
                This week has a QuickBooks bill, so this work tracker is locked.
              </span>
              <span className="shrink-0 rounded border border-yellow-400 bg-white px-2 py-1 text-xs font-medium">
                Unlock to edit
              </span>
            </div>
          )}

          <div className="mt-3 text-xs font-medium text-gray-600">Pay</div>
          <div
            className={cn(
              "mt-1 rounded-md border border-gray-300 px-2 py-1 text-sm",
              unlocked ? "bg-white" : "bg-gray-100 text-gray-500",
            )}
          >
            {unlocked ? "$400.00" : "$350.00"}
          </div>
        </div>

        {asking && (
          <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40 px-3">
            <div className="w-full rounded-lg bg-white p-4 shadow-lg motion-safe:animate-in motion-safe:fade-in">
              <div className="text-sm font-semibold">Unlock this work tracker</div>
              <p className="mt-1 text-xs text-gray-500">
                Its week already has a QuickBooks bill. Your change will be recorded with your
                reason and emailed to finance@bleacherrentals.com.
              </p>
              <div className="mt-2 text-xs font-medium">Reason</div>
              <div className="mt-1 rounded-md border border-gray-300 px-2 py-1 text-sm">
                {REASON}
              </div>
              <div className="mt-3 flex justify-end">
                <span className="rounded-md bg-darkBlue px-4 py-1.5 text-sm font-medium text-white">
                  Unlock
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </DemoFrame>
  );
}
