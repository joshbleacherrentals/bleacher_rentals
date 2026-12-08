"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import { parseRoiCurrency, withRoiCurrency } from "../utils/roiRange";

/**
 * The currency the ROI tab shows, kept in the URL as `roicur` (`usd` or `cad`). Without the parameter,
 * or with any other value, it is USD. Reads it, and writes every change by `router.replace` (no
 * history step, no scroll), keeping every other parameter: the range, the tab and the other tabs'
 * parameters. Nothing is written on its own, so the tab opens in USD with a clean URL.
 * docs/specs/accountant-roi-09-currency-switch.md §2.1 (D50, D51).
 */
export function useRoiCurrency(): {
  currency: Currency;
  setCurrency: (next: Currency) => void;
} {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currency = parseRoiCurrency(searchParams);

  const setCurrency = useCallback(
    (next: Currency) =>
      router.replace(
        `${pathname}?${withRoiCurrency(new URLSearchParams(searchParams.toString()), next)}`,
        { scroll: false },
      ),
    [router, pathname, searchParams],
  );

  return { currency, setCurrency };
}
