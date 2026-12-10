import { isRealIsoDate, type AuditRange } from "@/features/accountantAudit/utils/auditRange";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";

/**
 * The ROI tab's date range and how it lives in the URL: its own `roifrom` and `roito`, so the KPI
 * tab's `kfrom` and `kto` and the Audit tab's `from` and `to` are neither read nor written. The
 * controls, the presets and the rules for an empty or unreal value are the Audit tab's
 * (accountantAudit/utils/auditRange.ts); only the parameter names and the opening range differ. A
 * copy of accountantKpi/utils/kpiRange.ts for the new names.
 * docs/specs/accountant-roi-05-tab.md §1.1 and §2.1 (D19).
 */
export const ROI_FROM_PARAM = "roifrom";
export const ROI_TO_PARAM = "roito";

/** The tab opens on All time (D19): no limit at either end. */
export const ROI_OPENING_RANGE: AuditRange = { from: null, to: null };

function readEnd(raw: string | null): string | null {
  return raw !== null && isRealIsoDate(raw) ? raw : null;
}

/**
 * `hasRangeParams` is true when at least one of `roifrom` and `roito` is in the URL, even empty. An
 * absent, empty or not-a-date end means "no limit".
 */
export function parseRoiRange(searchParams: { get(key: string): string | null }): {
  range: AuditRange;
  hasRangeParams: boolean;
} {
  const from = searchParams.get(ROI_FROM_PARAM);
  const to = searchParams.get(ROI_TO_PARAM);
  return {
    range: { from: readEnd(from), to: readEnd(to) },
    hasRangeParams: from !== null || to !== null,
  };
}

/** Writes both parameters (an empty string for a null end) and keeps every other parameter. */
export function withRoiRange(current: URLSearchParams, range: AuditRange): string {
  const next = new URLSearchParams(current.toString());
  next.set(ROI_FROM_PARAM, range.from ?? "");
  next.set(ROI_TO_PARAM, range.to ?? "");
  return next.toString();
}

/**
 * The shown currency lives in the URL next to the range, as `roicur`.
 * docs/specs/accountant-roi-09-currency-switch.md §2.1 (D51).
 */
export const ROI_CURRENCY_PARAM = "roicur";

/** CAD for `cad` in any case; USD for anything else, an empty value and no parameter at all. */
export function parseRoiCurrency(searchParams: { get(key: string): string | null }): Currency {
  return searchParams.get(ROI_CURRENCY_PARAM)?.toLowerCase() === "cad" ? "CAD" : "USD";
}

/** Writes `roicur=usd` or `roicur=cad` and keeps every other parameter. */
export function withRoiCurrency(current: URLSearchParams, currency: Currency): string {
  const next = new URLSearchParams(current.toString());
  next.set(ROI_CURRENCY_PARAM, currency.toLowerCase());
  return next.toString();
}
