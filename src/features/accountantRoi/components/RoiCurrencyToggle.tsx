import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";

/**
 * The USD / CAD switch of the ROI tab, in the row of the date controls.
 * docs/specs/accountant-roi-09-currency-switch.md §2.3 (D50).
 *
 * A group of two buttons, the same height as the controls beside it (40px) with one border, the
 * pressed one filled. A click on the other button asks for its currency; a click on the pressed one
 * does nothing. It holds no state of its own: the currency lives in the URL (`useRoiCurrency`).
 */
export type RoiCurrencyToggleProps = {
  value: Currency;
  onChange: (next: Currency) => void;
};

const OPTIONS: { value: Currency; testId: string }[] = [
  { value: "USD", testId: "roi-currency-usd" },
  { value: "CAD", testId: "roi-currency-cad" },
];

const SEGMENT =
  "h-full cursor-pointer px-4 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-darkBlue";

export function RoiCurrencyToggle({ value, onChange }: RoiCurrencyToggleProps) {
  return (
    <div
      role="group"
      aria-label="Currency"
      data-testid="roi-currency-toggle"
      className="inline-flex h-10 overflow-hidden rounded-lg border border-gray-300 bg-white shadow-sm"
    >
      {OPTIONS.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            data-testid={option.testId}
            aria-pressed={pressed}
            onClick={() => {
              if (!pressed) onChange(option.value);
            }}
            className={`${SEGMENT} ${
              pressed ? "bg-darkBlue text-white" : "bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            {option.value}
          </button>
        );
      })}
    </div>
  );
}
