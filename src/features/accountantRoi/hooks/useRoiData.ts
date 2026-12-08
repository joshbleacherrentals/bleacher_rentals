"use client";

import { useMemo, useState } from "react";
import { DateTime } from "luxon";
import { KPI_TIMEZONE } from "@/features/accountantKpi/utils/collectionDays";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
// D54: the exchange-rate service is not used by this tab for now (see the commented block in
// `useRoiData`). To use it again, uncomment this import, `oldestCadDay` below and that block.
// import { useCadUsdRates } from "@/features/dashboardAnalytics/hooks/useCadUsdRates";
import type { RoiEarningRow } from "../utils/bleacherEarnings";
import type { RoiBleacher, RoiRange } from "../utils/gpsCosts";
import { FIXED_RATES, type RoiRates } from "../utils/roiCurrency";
// import { oldestCadDay } from "../utils/roiCurrency";
import { roiNumbers, type RoiNumbers } from "../utils/roiNumbers";
import type { RoiCost } from "../utils/trackerCosts";
import { useRoiCostData } from "./useRoiCostData";
import { useRoiRevenueData } from "./useRoiRevenueData";

/**
 * What the modal of a number is worked out from (docs/specs/accountant-roi-07-breakdown.md §2.1): the
 * rows, costs, bleachers and rates that the numbers of the table were made of, with the range and the
 * day of today, so a list and the cell it explains cannot disagree.
 */
export type RoiBreakdownInputs = {
  earningRows: readonly RoiEarningRow[];
  costs: readonly RoiCost[];
  bleachers: readonly RoiBleacher[];
  labels: ReadonlyMap<string, string>;
  range: RoiRange;
  today: string;
  rates: Pick<RoiRates, "rateFor">;
  /** The shown currency (docs/specs/accountant-roi-09-currency-switch.md §2.1). */
  currency: Currency;
};

/**
 * Revenue, costs, profit, ROI and margin of every live bleacher for a range, in the shown currency.
 * docs/specs/accountant-roi-04-numbers.md §2.3, changed by
 * docs/specs/accountant-roi-09-currency-switch.md §2.1 and §2.5; D15, D16, D19, D50 and D54 of the plan.
 *
 * It only composes: the two data hooks (specs 02 and 03) read the local database and know no range
 * or currency, and `roiNumbers` does the sums. So choosing another range or another currency runs
 * `roiNumbers` again and nothing else. Every conversion is the fixed rate 1 USD = 1.37 CAD
 * (`FIXED_RATES`, D54): no request is made, so there is nothing to wait for and no note to show.
 *
 * `breakdown` is the data of those numbers for the modal of a cell (spec 07). It is there exactly when
 * `numbers` is, and holds the same rates and currency: the modal asks nothing and reads nothing of
 * its own.
 */
export function useRoiData(
  range: RoiRange,
  currency: Currency,
): {
  numbers: RoiNumbers | undefined; // undefined while loading or after an error
  breakdown: RoiBreakdownInputs | undefined; // undefined whenever `numbers` is
  isLoading: boolean;
  error: Error | undefined;
} {
  const revenue = useRoiRevenueData();
  const cost = useRoiCostData();

  // The Toronto day of now, taken once when the tab mounts: a tab left open past midnight keeps
  // the old day until it is reloaded.
  const [today] = useState(() => DateTime.now().setZone(KPI_TIMEZONE).toISODate() ?? "");

  const { earnings, earningRows, isLoading: revenueLoading, error: revenueError } = revenue;
  const { costs, bleachers, labels, isLoading: costLoading, error: costError } = cost;

  // D54: the exchange-rate service is commented out here, not deleted. To use it again: uncomment
  // this block and the two imports above, pass `rates` in place of FIXED_RATES below, and make
  // `isLoading` wait while `rates.status === "loading"`. In the CAD view the USD amounts need a rate
  // too, so the converter would be asked from the oldest day of any amount, not only the CAD ones.
  //
  // const oldestDay = useMemo(() => oldestCadDay(earnings ?? [], costs ?? []), [earnings, costs]);
  // const rates = useCadUsdRates({ oldestCadDay: oldestDay, today });
  // const { rateFor } = rates;

  const isLoading = revenueLoading || costLoading;
  const error = revenueError ?? costError;

  const numbers = useMemo(() => {
    if (isLoading || error || !earnings || !costs || !bleachers) return undefined;
    return roiNumbers({ bleachers, earnings, costs, range, today, rates: FIXED_RATES, currency });
  }, [isLoading, error, earnings, costs, bleachers, range, today, currency]);

  const breakdown = useMemo((): RoiBreakdownInputs | undefined => {
    if (!numbers || !earningRows || !costs || !bleachers || !labels) return undefined;
    return {
      earningRows,
      costs,
      bleachers,
      labels,
      range,
      today,
      rates: FIXED_RATES,
      currency,
    };
  }, [numbers, earningRows, costs, bleachers, labels, range, today, currency]);

  return { numbers, breakdown, isLoading, error };
}
