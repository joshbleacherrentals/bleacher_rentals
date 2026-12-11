import { Info, TriangleAlert } from "lucide-react";

// docs/specs/dashboard-analytics-05-page.md §2.3 (D9, D10) and the boards Main and NoRate. The grey
// note says how many CAD repairs were converted; it is a small pill under the page subtitle, in the
// header. The amber line says how many have no rate and are left out; it is a banner under the
// header. Both can show; the grey one comes first. Neither shows when the period has no CAD repair.

export function CadConvertedNote({ converted }: { converted: number }) {
  if (converted === 0) return null;
  const text =
    converted === 1
      ? "1 CAD repair was converted to USD at the Frankfurter (ECB) rate of its Repair from day."
      : `${converted} CAD repairs were converted to USD at the Frankfurter (ECB) rate of their Repair from day.`;

  return (
    <div
      data-testid="cad-note"
      className="mt-2 flex w-fit max-w-full items-start gap-1.5 rounded-full border border-[#e5e7eb] bg-white py-1 pr-3 pl-2 text-xs leading-4 text-[#4b5563]"
    >
      <Info aria-hidden="true" className="mt-px size-3.5 flex-none text-[#6b7280]" />
      <span data-testid="cad-note-text">{text}</span>
    </div>
  );
}

export function RateMissingNote({ withoutRate }: { withoutRate: number }) {
  if (withoutRate === 0) return null;
  const text =
    withoutRate === 1
      ? "1 CAD repair has no exchange rate yet and is not counted. Open the page again when you are online."
      : `${withoutRate} CAD repairs have no exchange rate yet and are not counted. Open the page again when you are online.`;

  return (
    <div
      role="status"
      data-testid="rate-missing"
      className="flex items-start gap-2.5 rounded-lg border border-[#fcd34d] bg-[#fffbeb] px-3.5 py-2.5 text-[13px] leading-[18px] text-[#92400e]"
    >
      <TriangleAlert aria-hidden="true" className="mt-px size-4 flex-none text-[#92400e]" />
      <span data-testid="rate-missing-text">{text}</span>
    </div>
  );
}
