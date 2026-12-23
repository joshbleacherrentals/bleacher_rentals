"use client";

import { ArrowRight, CheckCircle } from "lucide-react";
import { DemoFrame } from "@/features/changelog/components/DemoFrame";
import { useDemoLoop } from "@/features/changelog/hooks/useDemoLoop";
import { cn } from "@/lib/utils";

const STEPS = [3500, 5000] as const;
const VIEWS = ["Before the deposit", "After the deposit"];

/** The totals of a customer's invoice, copied from QuotePublicView as it was in 1.52.0. */
export function DepositDemo() {
  const loop = useDemoLoop(STEPS);
  const { step, setStep, setPlaying } = loop;
  const paid = step === 1;
  return (
    <DemoFrame
      loop={loop}
      hint="Click to compare before and after"
      label="The totals of a customer's invoice, before and after the deposit is paid"
    >
      <div className="mx-auto max-w-sm">
        <div className="mb-4 flex justify-center">
          <div className="inline-flex overflow-hidden rounded-md border border-gray-300 bg-gray-100">
            {VIEWS.map((view, index) => (
              <button
                key={view}
                type="button"
                aria-pressed={step === index}
                onClick={() => {
                  setPlaying(false);
                  setStep(index);
                }}
                className={cn(
                  "cursor-pointer px-3 py-1.5 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none focus-visible:ring-inset",
                  step === index
                    ? "bg-darkBlue text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200",
                )}
              >
                {view}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-900 shadow-sm">
          <div className="rounded-t bg-darkBlue px-4 py-2 font-semibold text-white">Totals</div>
          <div className="space-y-2 rounded-b border border-t-0 border-gray-200 p-4">
            <Line label="Subtotal" amount="C$4,000.00" />
            <Line label="Tax (13%)" amount="C$520.00" />
            <Line label="Total*" amount="C$4,520.00" total />
          </div>
          <div className="mt-4 space-y-2">
            <div key={step} className="space-y-2 motion-safe:animate-in motion-safe:fade-in">
              {paid ? (
                <Line label="Total Paid" amount="-C$2,260.00" className="text-green-700" />
              ) : (
                <Line label="Due Now" amount="C$2,260.00" />
              )}
              <Line label="Final Due on Feb 18, 2027" amount="C$2,260.00" />
              <Line label="Remaining Balance" amount={paid ? "C$2,260.00" : "C$4,520.00"} total />
            </div>
          </div>
          <div className="mt-4 flex h-12 items-center justify-center">
            {paid ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 py-1 font-medium text-green-800 motion-safe:animate-in motion-safe:fade-in">
                <CheckCircle className="size-4 shrink-0" />
                Nothing due until Feb 18, 2027
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-5 py-2.5 text-base font-bold text-white shadow-md motion-safe:animate-in motion-safe:fade-in">
                Pay Invoice
                <ArrowRight className="size-4 shrink-0" />
              </span>
            )}
          </div>
        </div>
      </div>
    </DemoFrame>
  );
}

function Line({
  label,
  amount,
  total = false,
  className,
}: {
  label: string;
  amount: string;
  total?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex justify-between",
        total && "border-t border-gray-200 pt-2 font-bold",
        className,
      )}
    >
      <span>{label}</span>
      <span className={total ? undefined : "font-medium"}>{amount}</span>
    </div>
  );
}
