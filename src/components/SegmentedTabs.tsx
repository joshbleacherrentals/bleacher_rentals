"use client";

import type { LucideIcon } from "lucide-react";

/**
 * The app's standard tab select: joined buttons in a grey bordered bar, the chosen one dark blue
 * (the look of the Assets page's tabs). For tabs that switch what a page shows in place; keep the
 * choice in the URL with useQueryChoice when a refresh should stay on it.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
  /** What the tabs choose, for screen readers ("Show"). */
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="inline-flex overflow-hidden rounded-md border border-gray-300 bg-gray-100"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.value)}
            className={`inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-sm font-semibold transition ${
              selected ? "bg-darkBlue text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {option.icon && <option.icon className="size-4 shrink-0" aria-hidden />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
