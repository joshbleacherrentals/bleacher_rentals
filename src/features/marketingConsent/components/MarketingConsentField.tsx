"use client";

import { useId } from "react";
import { Check } from "lucide-react";

/**
 * The optional marketing-email box and, right under it, the sender line. Controlled: the parent
 * holds the state and starts it at false (never ticked in advance). Separate from the contract
 * text and from the Sign button's rules. See docs/specs/marketing-consent-02-checkbox-and-sender-line.md §3.
 *
 * Look: a real native input (so keyboard, screen readers and Playwright `.check()` behave) drawn
 * in the quote page's brand blue (#405daa). The whole card is the click target; the sender line
 * sits under the label text, not under the box.
 */
export function MarketingConsentField({
  checked,
  onChange,
  label,
  senderLine,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  senderLine: string;
}) {
  const id = useId();
  return (
    <div
      data-testid="marketing-consent"
      className="max-w-lg rounded-lg border border-gray-200 bg-white transition-colors hover:border-gray-300 has-checked:border-[#405daa]/40 has-checked:bg-[#405daa]/5"
    >
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 px-4 pt-4 pb-3">
        <span className="relative flex h-5 w-5 shrink-0">
          <input
            id={id}
            data-testid="marketing-consent-checkbox"
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="peer block h-5 w-5 cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-gray-500 bg-white outline-none transition-colors hover:border-[#405daa] checked:border-[#405daa] checked:bg-[#405daa] focus-visible:border-[#405daa] focus-visible:ring-[3px] focus-visible:ring-[#405daa]/30"
          />
          <Check
            aria-hidden="true"
            strokeWidth={3.5}
            className="pointer-events-none absolute inset-0 m-auto h-3.5 w-3.5 text-white opacity-0 transition-opacity peer-checked:opacity-100"
          />
        </span>
        <span className="text-sm leading-5 text-gray-800">{label}</span>
      </label>
      <p
        data-testid="marketing-consent-sender"
        className="px-4 pb-4 pl-12 text-xs leading-4 text-gray-500 break-words"
      >
        {senderLine}
      </p>
    </div>
  );
}
