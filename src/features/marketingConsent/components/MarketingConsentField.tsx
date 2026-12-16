"use client";

import { useId } from "react";

/**
 * The optional marketing-email box and, right under it, the sender line. Controlled: the parent
 * holds the state and starts it at false (never ticked in advance). Separate from the contract
 * text and from the Sign button's rules. See docs/specs/marketing-consent-02-checkbox-and-sender-line.md §3.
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
    <div data-testid="marketing-consent" className="max-w-lg border rounded-lg px-4 py-3 space-y-2">
      <div className="flex items-start gap-2">
        <input
          id={id}
          data-testid="marketing-consent-checkbox"
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-1 h-4 w-4 cursor-pointer"
        />
        <label htmlFor={id} className="text-sm text-gray-700 cursor-pointer">
          {label}
        </label>
      </div>
      <p data-testid="marketing-consent-sender" className="text-xs text-gray-500 break-words">
        {senderLine}
      </p>
    </div>
  );
}
